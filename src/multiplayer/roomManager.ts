// ============================================================================
// WizardCard (巫师牌) - Authoritative Host / Guest Online Room Controller
// Manages room lifecycle, seat roster, reconnect tokens, WebCrypto ECDH state
// encryption, AI backfill/takeover, round-ready sync, and quick chat bubbles.
// ============================================================================

import { AI_PERSONAS, AI_PERSONA_LIST, decideAiAction, pickPersonaCatchphrase } from '../ai';
import {
  applyGameAction,
  createNewGame,
  getClientVisibleState,
  resolveClientAction,
  type AiPersonaId,
  type GameAction,
  type GameConfig,
  type GameState,
  type SeatSpec,
} from '../engine';
import {
  generateRoomCode,
  getOrCreateLocalClientId,
  getOrCreateReconnectToken,
} from './config';
import {
  createEcdhKeyPair,
  decryptJsonPayload,
  deriveSharedAesKey,
  encryptJsonPayload,
  type EphemeralEcdhPair,
} from './crypto';
import {
  HUMAN_SEAT_ACCENTS,
  MULTIPLAYER_PROTOCOL_VERSION,
  type OnlineRoomViewState,
  type PresencePeer,
  type RoomConnectionStatus,
  type RoomRole,
  type RoomSeat,
  type RoomSnapshot,
  type RoomTransport,
  type RoomTransportMode,
  type RoomWireMessage,
  type StateSyncPayload,
} from './types';

export interface OnlineRoomCallbacks {
  onViewStateChange: (view: OnlineRoomViewState) => void;
  onGameStateChange: (state: GameState | null) => void;
  onActionRejected?: (reason: string) => void;
}

interface HostPeerRecord {
  playerId: string;
  clientId: string;
  reconnectToken: string;
  aesKey: CryptoKey | null;
  lastSeenAt: number;
}

const HOST_AI_DELAYS = {
  fast: { trump: 220, bid: 220, hiddenBid: 180, play: 240, trickResolve: 720, cloud: 240, juggler: 180 },
  normal: { trump: 520, bid: 480, hiddenBid: 240, play: 480, trickResolve: 1200, cloud: 520, juggler: 240 },
  thoughtful: { trump: 850, bid: 820, hiddenBid: 380, play: 820, trickResolve: 1650, cloud: 820, juggler: 340 },
} as const;

const ROUND_SUMMARY_AUTO_ADVANCE_MS = 25000;

export class OnlineRoomController {
  private readonly callbacks: OnlineRoomCallbacks;
  private transport: RoomTransport | null = null;
  private role: RoomRole | null = null;
  private transportMode: RoomTransportMode = 'supabase';
  private connectionStatus: RoomConnectionStatus = 'idle';
  private roomCode: string | null = null;
  private clientId: string;
  private localPlayerId: string | null = null;
  private ecdhPair: EphemeralEcdhPair | null = null;

  // Shared room view
  private snapshot: RoomSnapshot | null = null;
  private errorMessage: string | null = null;
  private noticeMessage: string | null = null;

  // Host authoritative fields
  private fullGameState: GameState | null = null;
  private hostPeersByPlayerId = new Map<string, HostPeerRecord>();
  private hostSeq = 0;
  private hostAiTimer: ReturnType<typeof setTimeout> | null = null;
  private hostRoundAutoTimer: ReturnType<typeof setTimeout> | null = null;
  private hostHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private customAiDelayOverrideMs: number | null = null;

  // Guest fields
  private guestHostAesKey: CryptoKey | null = null;
  private guestLastSeq = 0;
  private guestJoinRetryTimer: ReturnType<typeof setInterval> | null = null;
  private guestJoinTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private guestHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private guestLatestGameState: GameState | null = null;
  private hostMsgChain: Promise<void> = Promise.resolve();
  private guestMsgChain: Promise<void> = Promise.resolve();
  private disposed = false;

  constructor(
    callbacks: OnlineRoomCallbacks,
    opts?: { clientId?: string; aiDelayOverrideMs?: number },
  ) {
    this.callbacks = callbacks;
    this.clientId = opts?.clientId ?? getOrCreateLocalClientId();
    this.customAiDelayOverrideMs = opts?.aiDelayOverrideMs ?? null;
  }

  getViewState(): OnlineRoomViewState {
    return {
      active: this.role !== null && this.snapshot !== null,
      role: this.role,
      transportMode: this.transportMode,
      connectionStatus: this.connectionStatus,
      roomCode: this.roomCode,
      localPlayerId: this.localPlayerId,
      snapshot: this.snapshot,
      errorMessage: this.errorMessage,
      noticeMessage: this.noticeMessage,
    };
  }

  getAuthoritativeState(): GameState | null {
    return this.fullGameState;
  }

  private emitViewState(): void {
    this.callbacks.onViewStateChange(this.getViewState());
  }

  private setNotice(text: string | null): void {
    this.noticeMessage = text;
    this.emitViewState();
  }

  // ==========================================================================
  // 1. Create Room (Host)
  // ==========================================================================

  async createRoom(params: {
    hostName: string;
    config: GameConfig;
    selectedPersonas?: AiPersonaId[];
    transport: RoomTransport;
    roomCode?: string;
  }): Promise<string> {
    await this.leaveRoom(false);
    this.disposed = false;

    const code = (params.roomCode ?? generateRoomCode(6)).toUpperCase();
    const hostPlayerId = 'host-seat-0';
    const trimmedName = params.hostName.trim() || '房主';
    this.role = 'host';
    this.transport = params.transport;
    this.transportMode = params.transport.mode;
    this.roomCode = code;
    this.localPlayerId = hostPlayerId;
    this.errorMessage = null;
    this.noticeMessage = null;
    this.hostSeq = 0;
    this.fullGameState = null;
    this.hostPeersByPlayerId.clear();

    this.ecdhPair = await createEcdhKeyPair();

    const normalizedConfig: GameConfig = {
      ...params.config,
      enabledSpecialCards: [...params.config.enabledSpecialCards],
      customRounds: params.config.customRounds ? [...params.config.customRounds] : undefined,
      showAiThoughts: false,
    };

    const seats = this.buildInitialSeats(
      normalizedConfig.playerCount,
      hostPlayerId,
      trimmedName,
      params.selectedPersonas ?? ['viktor', 'camilla', 'elene'],
    );

    const now = Date.now();
    this.snapshot = {
      roomCode: code,
      protocolVersion: MULTIPLAYER_PROTOCOL_VERSION,
      transportMode: params.transport.mode,
      hostPlayerId,
      status: 'waiting',
      config: normalizedConfig,
      seats,
      roundReadyPlayerIds: [],
      nextRoundAutoAt: null,
      createdAt: now,
      updatedAt: now,
    };

    this.emitViewState();

    try {
      await params.transport.connect(
        code,
        {
          clientId: this.clientId,
          playerId: hostPlayerId,
          role: 'host',
          name: trimmedName,
        },
        {
          onMessage: (msg) => {
            this.hostMsgChain = this.hostMsgChain
              .then(() => this.handleHostMessage(msg))
              .catch(() => {});
          },
          onPresenceChange: (peers) => {
            this.handleHostPresenceChange(peers);
          },
          onStatusChange: (status, err) => {
            this.connectionStatus = status;
            if (err) this.errorMessage = err;
            this.emitViewState();
          },
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '创建联机房间失败';
      this.connectionStatus = 'error';
      this.errorMessage = msg;
      this.role = null;
      this.snapshot = null;
      this.roomCode = null;
      this.emitViewState();
      throw err;
    }

    this.hostHeartbeatTimer = setInterval(() => {
      if (this.disposed || !this.transport) return;
      void this.transport.send({
        type: 'HEARTBEAT',
        senderId: hostPlayerId,
        role: 'host',
        sentAt: Date.now(),
      });
    }, 8000);

    this.emitViewState();
    return code;
  }

  private buildInitialSeats(
    playerCount: 3 | 4 | 5 | 6,
    hostPlayerId: string,
    hostName: string,
    preferredPersonas: AiPersonaId[],
  ): RoomSeat[] {
    const seats: RoomSeat[] = [
      {
        seatIndex: 0,
        kind: 'human',
        playerId: hostPlayerId,
        name: hostName,
        avatarPath: 'player',
        accentColor: HUMAN_SEAT_ACCENTS[0],
        isHost: true,
        ready: true,
        connected: true,
      },
    ];

    // Leave remaining seats open for friends by default; host can toggle any seat to AI or auto-fill on start
    for (let i = 1; i < playerCount; i += 1) {
      const fallbackPersona = preferredPersonas[i - 1] ?? AI_PERSONA_LIST[(i - 1) % AI_PERSONA_LIST.length].id;
      seats.push({
        seatIndex: i,
        kind: 'empty',
        playerId: `seat-${i}`,
        name: `等待好友加入…`,
        avatarPath: AI_PERSONAS[fallbackPersona]?.avatarPath ?? 'player',
        accentColor: HUMAN_SEAT_ACCENTS[i % HUMAN_SEAT_ACCENTS.length],
        personaId: fallbackPersona,
        ready: false,
        connected: false,
      });
    }
    return seats;
  }

  // ==========================================================================
  // 2. Join Room (Guest)
  // ==========================================================================

  async joinRoom(params: {
    roomCode: string;
    playerName: string;
    transport: RoomTransport;
    reconnectToken?: string;
  }): Promise<void> {
    await this.leaveRoom(false);
    this.disposed = false;

    const code = params.roomCode.trim().toUpperCase();
    const trimmedName = params.playerName.trim() || '联机牌友';
    const reconnectToken =
      params.reconnectToken ?? getOrCreateReconnectToken(code, params.transport.mode);

    this.role = 'guest';
    this.transport = params.transport;
    this.transportMode = params.transport.mode;
    this.roomCode = code;
    this.localPlayerId = null;
    this.snapshot = null;
    this.guestHostAesKey = null;
    this.guestLastSeq = 0;
    this.guestLatestGameState = null;
    this.errorMessage = null;
    this.noticeMessage = '正在连接房主牌桌…';

    this.ecdhPair = await createEcdhKeyPair();
    this.emitViewState();

    let resolveJoin!: () => void;
    let rejectJoin!: (err: Error) => void;
    const joinPromise = new Promise<void>((resolve, reject) => {
      resolveJoin = resolve;
      rejectJoin = reject;
    });

    let joinSettled = false;
    const finishJoinOk = () => {
      if (joinSettled) return;
      joinSettled = true;
      this.clearGuestJoinTimers();
      resolveJoin();
    };
    const finishJoinErr = (message: string) => {
      if (joinSettled) return;
      joinSettled = true;
      this.clearGuestJoinTimers();
      this.connectionStatus = 'error';
      this.errorMessage = message;
      this.noticeMessage = null;
      this.emitViewState();
      rejectJoin(new Error(message));
    };

    try {
      await params.transport.connect(
        code,
        {
          clientId: this.clientId,
          role: 'guest',
          name: trimmedName,
        },
        {
          onMessage: (msg) => {
            this.guestMsgChain = this.guestMsgChain
              .then(() => this.handleGuestMessage(msg, finishJoinOk, finishJoinErr))
              .catch(() => {});
          },
          onStatusChange: (status, err) => {
            this.connectionStatus = status;
            if (err) this.errorMessage = err;
            this.emitViewState();
          },
        },
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : '连接房间通道失败';
      this.role = null;
      this.roomCode = null;
      finishJoinErr(message);
      throw err;
    }

    const sendJoinRequest = () => {
      if (this.disposed || !this.transport) return;
      void this.transport.send({
        type: 'JOIN_REQUEST',
        protocolVersion: MULTIPLAYER_PROTOCOL_VERSION,
        clientId: this.clientId,
        reconnectToken,
        name: trimmedName,
        publicKeyJwk: this.ecdhPair?.publicKeyJwk,
      });
    };

    sendJoinRequest();
    this.guestJoinRetryTimer = setInterval(() => {
      if (joinSettled) {
        this.clearGuestJoinTimers();
        return;
      }
      sendJoinRequest();
    }, 1500);

    this.guestJoinTimeoutTimer = setTimeout(() => {
      if (!joinSettled) {
        void this.leaveRoom(false);
        finishJoinErr('未找到该房间或房主已离线，请核对 6 位房间码与联机通道。');
      }
    }, 9000);

    await joinPromise;

    this.guestHeartbeatTimer = setInterval(() => {
      if (this.disposed || !this.transport || !this.localPlayerId) return;
      void this.transport.send({
        type: 'HEARTBEAT',
        senderId: this.localPlayerId,
        role: 'guest',
        sentAt: Date.now(),
      });
    }, 8000);
  }

  private clearGuestJoinTimers(): void {
    if (this.guestJoinRetryTimer) {
      clearInterval(this.guestJoinRetryTimer);
      this.guestJoinRetryTimer = null;
    }
    if (this.guestJoinTimeoutTimer) {
      clearTimeout(this.guestJoinTimeoutTimer);
      this.guestJoinTimeoutTimer = null;
    }
  }

  // ==========================================================================
  // 3. Host Lobby Management APIs
  // ==========================================================================

  updateHostName(newName: string): void {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (this.role === 'host' && this.snapshot && this.localPlayerId) {
      const seats = this.snapshot.seats.map((s) =>
        s.playerId === this.localPlayerId ? { ...s, name: trimmed } : s,
      );
      this.commitSnapshot({ ...this.snapshot, seats });
    } else if (this.role === 'guest' && this.localPlayerId && this.transport) {
      void this.transport.send({
        type: 'UPDATE_NAME',
        playerId: this.localPlayerId,
        name: trimmed,
      });
    }
  }

  updateRoomConfig(nextConfig: GameConfig): void {
    if (this.role !== 'host' || !this.snapshot || this.snapshot.status !== 'waiting') return;

    const normalized: GameConfig = {
      ...nextConfig,
      enabledSpecialCards: [...nextConfig.enabledSpecialCards],
      customRounds: nextConfig.customRounds ? [...nextConfig.customRounds] : undefined,
      showAiThoughts: false,
    };

    const currentSeats = [...this.snapshot.seats];
    const targetCount = normalized.playerCount;

    if (currentSeats.length < targetCount) {
      for (let idx = currentSeats.length; idx < targetCount; idx += 1) {
        const persona = AI_PERSONA_LIST[(idx - 1) % AI_PERSONA_LIST.length];
        currentSeats.push({
          seatIndex: idx,
          kind: 'empty',
          playerId: `seat-${idx}`,
          name: '等待好友加入…',
          avatarPath: persona.avatarPath,
          accentColor: HUMAN_SEAT_ACCENTS[idx % HUMAN_SEAT_ACCENTS.length],
          personaId: persona.id,
          ready: false,
          connected: false,
        });
      }
    } else if (currentSeats.length > targetCount) {
      // Kick any human sitting beyond targetCount before shrinking
      const removed = currentSeats.slice(targetCount);
      for (const seat of removed) {
        if (seat.kind === 'human' && !seat.isHost) {
          this.hostPeersByPlayerId.delete(seat.playerId);
          void this.transport?.send({
            type: 'KICKED',
            targetPlayerId: seat.playerId,
            reason: `房主已将对局人数调整为 ${targetCount} 人。`,
          });
        }
      }
      currentSeats.length = targetCount;
    }

    this.commitSnapshot({
      ...this.snapshot,
      config: normalized,
      seats: currentSeats,
    });
  }

  setSeatKindOrPersona(
    seatIndex: number,
    mode: 'empty' | 'ai',
    personaId?: AiPersonaId,
  ): void {
    if (this.role !== 'host' || !this.snapshot || this.snapshot.status !== 'waiting') return;
    if (seatIndex <= 0 || seatIndex >= this.snapshot.seats.length) return;
    const seat = this.snapshot.seats[seatIndex];
    if (!seat || seat.kind === 'human') return;

    const usedPersonas = new Set(
      this.snapshot.seats
        .filter((s, i) => i !== seatIndex && s.kind === 'ai' && s.personaId)
        .map((s) => s.personaId!),
    );

    let chosenId = personaId ?? seat.personaId;
    if (!chosenId || !AI_PERSONAS[chosenId]) {
      chosenId =
        AI_PERSONA_LIST.find((p) => !usedPersonas.has(p.id))?.id ??
        AI_PERSONA_LIST[seatIndex % AI_PERSONA_LIST.length].id;
    }

    const persona = AI_PERSONAS[chosenId];
    const nextSeats = this.snapshot.seats.map((s, i) => {
      if (i !== seatIndex) return s;
      if (mode === 'empty') {
        return {
          ...s,
          kind: 'empty' as const,
          playerId: `seat-${seatIndex}`,
          name: '等待好友加入…',
          ready: false,
          connected: false,
        };
      }
      return {
        ...s,
        kind: 'ai' as const,
        playerId: `ai-${seatIndex}-${persona.id}`,
        name: persona.nameZh,
        personaId: persona.id,
        avatarPath: persona.avatarPath,
        accentColor: persona.accentColor,
        ready: true,
        connected: true,
      };
    });

    this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
  }

  cycleSeatAiPersona(seatIndex: number): void {
    if (this.role !== 'host' || !this.snapshot || this.snapshot.status !== 'waiting') return;
    const seat = this.snapshot.seats[seatIndex];
    if (!seat || seat.kind !== 'ai') return;
    const currentIdx = AI_PERSONA_LIST.findIndex((p) => p.id === seat.personaId);
    const nextPersona = AI_PERSONA_LIST[(currentIdx + 1) % AI_PERSONA_LIST.length];
    this.setSeatKindOrPersona(seatIndex, 'ai', nextPersona.id);
  }

  kickSeat(seatIndex: number): void {
    if (this.role !== 'host' || !this.snapshot || seatIndex <= 0) return;
    const seat = this.snapshot.seats[seatIndex];
    if (!seat || seat.kind !== 'human' || seat.isHost) return;

    this.hostPeersByPlayerId.delete(seat.playerId);
    void this.transport?.send({
      type: 'KICKED',
      targetPlayerId: seat.playerId,
      reason: '你已被房主请离房间。',
    });

    const nextSeats = this.snapshot.seats.map((s, i) =>
      i === seatIndex
        ? {
            ...s,
            kind: 'empty' as const,
            playerId: `seat-${seatIndex}`,
            name: '等待好友加入…',
            ready: false,
            connected: false,
            aiTakeover: false,
          }
        : s,
    );
    this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
  }

  toggleAiTakeover(playerId: string): void {
    if (this.role !== 'host' || !this.snapshot || this.snapshot.status !== 'playing') return;
    if (playerId === this.snapshot.hostPlayerId) return;

    const nextSeats = this.snapshot.seats.map((s) =>
      s.playerId === playerId && s.kind === 'human'
        ? { ...s, aiTakeover: !s.aiTakeover }
        : s,
    );
    this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
    this.scheduleHostAutomation();
  }

  setGuestReady(ready: boolean): void {
    if (this.role !== 'guest' || !this.localPlayerId || !this.transport) return;
    void this.transport.send({
      type: 'SET_READY',
      playerId: this.localPlayerId,
      ready,
    });
  }

  // ==========================================================================
  // 4. Match Lifecycle (Start, Actions, Round Ready, Rematch, Leave)
  // ==========================================================================

  startOnlineMatch(seed?: number): void {
    if (this.role !== 'host' || !this.snapshot) return;

    // Auto-fill any empty seats with distinct AI personas so the match can launch immediately
    const usedPersonas = new Set(
      this.snapshot.seats
        .filter((s) => s.kind === 'ai' && s.personaId)
        .map((s) => s.personaId!),
    );

    const finalizedSeats: RoomSeat[] = this.snapshot.seats.map((seat, idx) => {
      if (seat.kind !== 'empty') {
        return { ...seat, aiTakeover: false };
      }
      const nextPersona =
        (seat.personaId && !usedPersonas.has(seat.personaId)
          ? AI_PERSONAS[seat.personaId]
          : undefined) ??
        AI_PERSONA_LIST.find((p) => !usedPersonas.has(p.id)) ??
        AI_PERSONA_LIST[idx % AI_PERSONA_LIST.length];
      usedPersonas.add(nextPersona.id);
      return {
        ...seat,
        kind: 'ai',
        playerId: `ai-${idx}-${nextPersona.id}`,
        name: nextPersona.nameZh,
        personaId: nextPersona.id,
        avatarPath: nextPersona.avatarPath,
        accentColor: nextPersona.accentColor,
        ready: true,
        connected: true,
      };
    });

    const seatSpecs: SeatSpec[] = finalizedSeats.map((seat) => ({
      id: seat.playerId,
      name: seat.name,
      isHuman: seat.kind === 'human',
      personaId: seat.kind === 'ai' ? seat.personaId : undefined,
      avatarPath: seat.avatarPath,
      accentColor: seat.accentColor,
    }));

    const nextConfig: GameConfig = {
      ...this.snapshot.config,
      playerCount: finalizedSeats.length as 3 | 4 | 5 | 6,
      showAiThoughts: false,
    };

    const initialGame = createNewGame({
      config: nextConfig,
      seats: seatSpecs,
      seed: seed ?? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)),
    });

    this.fullGameState = initialGame;
    this.commitSnapshot({
      ...this.snapshot,
      config: nextConfig,
      seats: finalizedSeats,
      status: 'playing',
      roundReadyPlayerIds: [],
      nextRoundAutoAt: null,
    });

    void this.broadcastGameStateToAll();
    this.scheduleHostAutomation();
  }

  returnToWaitingRoom(): void {
    if (this.role !== 'host' || !this.snapshot) return;
    this.clearHostTimers();
    this.fullGameState = null;

    const resetSeats = this.snapshot.seats.map((s) => ({
      ...s,
      ready: s.isHost || s.kind === 'ai' ? true : false,
      aiTakeover: false,
    }));

    this.commitSnapshot({
      ...this.snapshot,
      status: 'waiting',
      seats: resetSeats,
      roundReadyPlayerIds: [],
      nextRoundAutoAt: null,
    });
    this.callbacks.onGameStateChange(null);
  }

  dispatchAction(action: GameAction): void {
    if (!this.role || !this.localPlayerId) return;

    if (this.role === 'host') {
      this.applyAuthoritativeAction(this.localPlayerId, action);
    } else if (this.transport) {
      void this.transport.send({
        type: 'GAME_ACTION',
        playerId: this.localPlayerId,
        clientId: this.clientId,
        action,
      });
    }
  }

  markRoundReady(forceHostAdvance = false): void {
    if (!this.role || !this.localPlayerId || !this.snapshot) return;

    if (this.role === 'host') {
      if (forceHostAdvance) {
        this.advanceHostNextRound();
        return;
      }
      this.recordRoundReady(this.localPlayerId);
    } else if (this.transport) {
      void this.transport.send({
        type: 'ROUND_READY',
        playerId: this.localPlayerId,
      });
    }
  }

  sendQuickChat(text: string): void {
    const clean = text.trim().slice(0, 28);
    if (!clean || !this.role || !this.localPlayerId) return;

    if (this.role === 'host') {
      this.broadcastQuickChat(this.localPlayerId, clean);
    } else if (this.transport) {
      void this.transport.send({
        type: 'QUICK_CHAT',
        playerId: this.localPlayerId,
        text: clean,
      });
    }
  }

  /**
   * Called when a mobile browser / Capacitor WebView returns from background
   * (e.g., switching back from WeChat or unlocking screen) to immediately resync room state.
   */
  requestResync(): void {
    if (this.disposed || !this.role || !this.transport) return;

    if (this.role === 'host' && this.snapshot) {
      void this.transport.send({ type: 'ROOM_SNAPSHOT', snapshot: this.snapshot });
      if (this.fullGameState) {
        void this.broadcastGameStateToAll();
      }
      return;
    }

    if (this.role === 'guest' && this.localPlayerId) {
      void this.transport.send({
        type: 'HEARTBEAT',
        senderId: this.localPlayerId,
        role: 'guest',
        sentAt: Date.now(),
      });
      void this.transport.send({
        type: 'SYNC_REQUEST',
        playerId: this.localPlayerId,
        clientId: this.clientId,
        publicKeyJwk: this.ecdhPair?.publicKeyJwk,
      });
    }
  }

  async leaveRoom(notifyRemote = true): Promise<void> {
    this.disposed = true;
    this.clearHostTimers();
    this.clearGuestJoinTimers();
    if (this.hostHeartbeatTimer) {
      clearInterval(this.hostHeartbeatTimer);
      this.hostHeartbeatTimer = null;
    }
    if (this.guestHeartbeatTimer) {
      clearInterval(this.guestHeartbeatTimer);
      this.guestHeartbeatTimer = null;
    }

    if (notifyRemote && this.transport) {
      try {
        if (this.role === 'host') {
          await this.transport.send({
            type: 'ROOM_CLOSED',
            reason: '房主已关闭房间。',
          });
        } else if (this.role === 'guest' && this.localPlayerId) {
          await this.transport.send({
            type: 'LEAVE_ROOM',
            playerId: this.localPlayerId,
            clientId: this.clientId,
          });
        }
      } catch {
        // Best-effort goodbye
      }
    }

    if (this.transport) {
      try {
        await this.transport.disconnect();
      } catch {
        // Ignore disconnect cleanup error
      }
      this.transport = null;
    }

    this.role = null;
    this.connectionStatus = 'idle';
    this.roomCode = null;
    this.localPlayerId = null;
    this.snapshot = null;
    this.fullGameState = null;
    this.guestLatestGameState = null;
    this.hostPeersByPlayerId.clear();
    this.guestHostAesKey = null;
    this.errorMessage = null;
    this.noticeMessage = null;
    this.emitViewState();
  }

  // ==========================================================================
  // 5. Host Internal Message & Game Orchestration
  // ==========================================================================

  private commitSnapshot(next: RoomSnapshot): void {
    this.snapshot = { ...next, updatedAt: Date.now() };
    this.emitViewState();
    void this.transport?.send({
      type: 'ROOM_SNAPSHOT',
      snapshot: this.snapshot,
    });
  }

  private handleHostPresenceChange(peers: PresencePeer[]): void {
    if (this.role !== 'host' || !this.snapshot) return;
    const onlineClientIds = new Set(peers.map((p) => p.clientId));
    let changed = false;

    const nextSeats = this.snapshot.seats.map((seat) => {
      if (seat.kind !== 'human' || seat.isHost) return seat;
      const peer = this.hostPeersByPlayerId.get(seat.playerId);
      if (!peer) return seat;
      const isOnline = onlineClientIds.has(peer.clientId);
      if (seat.connected !== isOnline) {
        changed = true;
        return { ...seat, connected: isOnline };
      }
      return seat;
    });

    if (changed) {
      this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
    }
  }

  private async handleHostMessage(msg: RoomWireMessage): Promise<void> {
    if (this.disposed || this.role !== 'host' || !this.snapshot) return;

    switch (msg.type) {
      case 'JOIN_REQUEST': {
        await this.handleHostJoinRequest(msg);
        return;
      }

      case 'LEAVE_ROOM': {
        const peer = this.hostPeersByPlayerId.get(msg.playerId);
        if (!peer || peer.clientId !== msg.clientId) return;

        if (this.snapshot.status === 'waiting') {
          this.hostPeersByPlayerId.delete(msg.playerId);
          const nextSeats = this.snapshot.seats.map((s) =>
            s.playerId === msg.playerId
              ? {
                  ...s,
                  kind: 'empty' as const,
                  playerId: `seat-${s.seatIndex}`,
                  name: '等待好友加入…',
                  ready: false,
                  connected: false,
                  aiTakeover: false,
                }
              : s,
          );
          this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
        } else {
          // Mid-game leave: mark offline & enable AI takeover automatically so table keeps flowing
          const nextSeats = this.snapshot.seats.map((s) =>
            s.playerId === msg.playerId
              ? { ...s, connected: false, aiTakeover: true }
              : s,
          );
          this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
          this.scheduleHostAutomation();
        }
        return;
      }

      case 'SET_READY': {
        if (this.snapshot.status !== 'waiting') return;
        const nextSeats = this.snapshot.seats.map((s) =>
          s.playerId === msg.playerId && s.kind === 'human' && !s.isHost
            ? { ...s, ready: msg.ready }
            : s,
        );
        this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
        return;
      }

      case 'UPDATE_NAME': {
        const clean = msg.name.trim().slice(0, 16);
        if (!clean) return;
        const nextSeats = this.snapshot.seats.map((s) =>
          s.playerId === msg.playerId && s.kind === 'human'
            ? { ...s, name: clean }
            : s,
        );
        this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
        return;
      }

      case 'GAME_ACTION': {
        const peer = this.hostPeersByPlayerId.get(msg.playerId);
        if (!peer || peer.clientId !== msg.clientId) {
          void this.transport?.send({
            type: 'ACTION_REJECTED',
            targetPlayerId: msg.playerId,
            reason: '身份校验失败，无法代他人执行操作。',
          });
          return;
        }
        peer.lastSeenAt = Date.now();
        this.applyAuthoritativeAction(msg.playerId, msg.action);
        return;
      }

      case 'ROUND_READY': {
        this.recordRoundReady(msg.playerId);
        return;
      }

      case 'QUICK_CHAT': {
        if (this.hostPeersByPlayerId.has(msg.playerId)) {
          this.broadcastQuickChat(msg.playerId, msg.text.trim().slice(0, 28));
        }
        return;
      }

      case 'SYNC_REQUEST': {
        const peer = this.hostPeersByPlayerId.get(msg.playerId);
        if (!peer || peer.clientId !== msg.clientId) return;
        if (msg.publicKeyJwk && this.ecdhPair) {
          peer.aesKey = await deriveSharedAesKey(this.ecdhPair.privateKey, msg.publicKeyJwk);
        }
        void this.transport?.send({ type: 'ROOM_SNAPSHOT', snapshot: this.snapshot });
        if (this.fullGameState) {
          await this.sendStateSyncToPeer(peer, this.fullGameState);
        }
        return;
      }

      case 'HEARTBEAT': {
        const peer = this.hostPeersByPlayerId.get(msg.senderId);
        if (peer) {
          peer.lastSeenAt = Date.now();
          const seat = this.snapshot.seats.find((s) => s.playerId === msg.senderId);
          if (seat && !seat.connected) {
            const nextSeats = this.snapshot.seats.map((s) =>
              s.playerId === msg.senderId ? { ...s, connected: true } : s,
            );
            this.commitSnapshot({ ...this.snapshot, seats: nextSeats });
          }
        }
        return;
      }

      default:
        return;
    }
  }

  private async handleHostJoinRequest(
    msg: Extract<RoomWireMessage, { type: 'JOIN_REQUEST' }>,
  ): Promise<void> {
    if (!this.snapshot || !this.transport) return;

    if (msg.protocolVersion !== MULTIPLAYER_PROTOCOL_VERSION) {
      await this.transport.send({
        type: 'JOIN_REJECTED',
        clientId: msg.clientId,
        reason: '联机协议版本不一致，请双方刷新至最新版本。',
      });
      return;
    }

    const derivedAesKey =
      msg.publicKeyJwk && this.ecdhPair
        ? await deriveSharedAesKey(this.ecdhPair.privateKey, msg.publicKeyJwk)
        : null;

    // 1. Check reconnect by reconnectToken or clientId (works both in lobby and mid-game!)
    let existingPeer: HostPeerRecord | null = null;
    for (const peer of this.hostPeersByPlayerId.values()) {
      if (peer.reconnectToken === msg.reconnectToken || peer.clientId === msg.clientId) {
        existingPeer = peer;
        break;
      }
    }

    if (existingPeer) {
      existingPeer.clientId = msg.clientId;
      existingPeer.aesKey = derivedAesKey;
      existingPeer.lastSeenAt = Date.now();
      const updatedName = msg.name.trim().slice(0, 16);

      const nextSeats = this.snapshot.seats.map((s) =>
        s.playerId === existingPeer!.playerId
          ? {
              ...s,
              name: this.snapshot!.status === 'waiting' && updatedName ? updatedName : s.name,
              connected: true,
              aiTakeover: false,
            }
          : s,
      );
      this.snapshot = { ...this.snapshot, seats: nextSeats, updatedAt: Date.now() };
      this.emitViewState();

      await this.transport.send({
        type: 'JOIN_ACCEPTED',
        clientId: msg.clientId,
        playerId: existingPeer.playerId,
        hostPublicKeyJwk: this.ecdhPair?.publicKeyJwk,
        snapshot: this.snapshot,
      });
      await this.transport.send({ type: 'ROOM_SNAPSHOT', snapshot: this.snapshot });

      if (this.fullGameState) {
        await this.sendStateSyncToPeer(existingPeer, this.fullGameState);
      }
      return;
    }

    // 2. New guest: must be in waiting room
    if (this.snapshot.status !== 'waiting') {
      await this.transport.send({
        type: 'JOIN_REJECTED',
        clientId: msg.clientId,
        reason: '该房间对局已经开始，暂不可中途加入。',
      });
      return;
    }

    // Prefer first empty seat; otherwise displace the last AI seat so friends can join
    let targetIdx = this.snapshot.seats.findIndex((s) => s.kind === 'empty');
    if (targetIdx === -1) {
      for (let i = this.snapshot.seats.length - 1; i >= 1; i -= 1) {
        if (this.snapshot.seats[i].kind === 'ai') {
          targetIdx = i;
          break;
        }
      }
    }

    if (targetIdx === -1) {
      await this.transport.send({
        type: 'JOIN_REJECTED',
        clientId: msg.clientId,
        reason: `房间已满（当前 ${this.snapshot.config.playerCount} 人桌）。`,
      });
      return;
    }

    const playerId = `human-seat-${targetIdx}-${generateRoomCode(4).toLowerCase()}`;
    const displayName = msg.name.trim().slice(0, 16) || `牌友 ${targetIdx + 1}`;
    const peerRecord: HostPeerRecord = {
      playerId,
      clientId: msg.clientId,
      reconnectToken: msg.reconnectToken,
      aesKey: derivedAesKey,
      lastSeenAt: Date.now(),
    };
    this.hostPeersByPlayerId.set(playerId, peerRecord);

    const nextSeats = this.snapshot.seats.map((s, i) =>
      i === targetIdx
        ? {
            ...s,
            kind: 'human' as const,
            playerId,
            name: displayName,
            avatarPath: 'player',
            accentColor: HUMAN_SEAT_ACCENTS[targetIdx % HUMAN_SEAT_ACCENTS.length],
            personaId: undefined,
            isHost: false,
            ready: false,
            connected: true,
            aiTakeover: false,
          }
        : s,
    );

    this.snapshot = { ...this.snapshot, seats: nextSeats, updatedAt: Date.now() };
    this.emitViewState();

    await this.transport.send({
      type: 'JOIN_ACCEPTED',
      clientId: msg.clientId,
      playerId,
      hostPublicKeyJwk: this.ecdhPair?.publicKeyJwk,
      snapshot: this.snapshot,
    });
    await this.transport.send({ type: 'ROOM_SNAPSHOT', snapshot: this.snapshot });
  }

  private applyAuthoritativeAction(senderPlayerId: string, rawAction: GameAction): void {
    if (!this.fullGameState || !this.snapshot) return;

    // Enforce strict player ownership on actions that carry playerId
    if ('playerId' in rawAction && rawAction.playerId !== senderPlayerId) {
      if (senderPlayerId !== this.localPlayerId) {
        void this.transport?.send({
          type: 'ACTION_REJECTED',
          targetPlayerId: senderPlayerId,
          reason: '无权代其他玩家执行操作。',
        });
      }
      return;
    }

    // Only host (or round-ready consensus) triggers NEXT_ROUND / FINISH_TRICK_RESOLVE
    if (
      (rawAction.type === 'NEXT_ROUND' || rawAction.type === 'FINISH_TRICK_RESOLVE') &&
      senderPlayerId !== this.snapshot.hostPlayerId
    ) {
      return;
    }

    const resolvedAction = resolveClientAction(this.fullGameState, rawAction);

    let nextState: GameState;
    try {
      nextState = applyGameAction(this.fullGameState, resolvedAction);
    } catch (err) {
      const reason = err instanceof Error ? err.message : '当前操作不合法';
      if (senderPlayerId === this.localPlayerId) {
        this.callbacks.onActionRejected?.(reason);
      } else {
        void this.transport?.send({
          type: 'ACTION_REJECTED',
          targetPlayerId: senderPlayerId,
          reason,
        });
      }
      return;
    }

    this.setAuthoritativeState(nextState);
  }

  private setAuthoritativeState(nextState: GameState): void {
    const prevPhase = this.fullGameState?.phase ?? null;
    this.fullGameState = nextState;

    if (this.snapshot) {
      if (nextState.phase === 'game_over' && this.snapshot.status !== 'finished') {
        this.clearHostTimers();
        this.commitSnapshot({
          ...this.snapshot,
          status: 'finished',
          roundReadyPlayerIds: [],
          nextRoundAutoAt: null,
        });
      } else if (nextState.phase === 'round_summary' && prevPhase !== 'round_summary') {
        this.setupRoundSummaryConsensus();
      } else if (nextState.phase !== 'round_summary' && this.snapshot.roundReadyPlayerIds.length > 0) {
        this.clearRoundAutoTimer();
        this.commitSnapshot({
          ...this.snapshot,
          roundReadyPlayerIds: [],
          nextRoundAutoAt: null,
        });
      }
    }

    void this.broadcastGameStateToAll();
    this.scheduleHostAutomation();
  }

  private setupRoundSummaryConsensus(): void {
    if (!this.snapshot) return;
    this.clearRoundAutoTimer();
    const autoAt = Date.now() + ROUND_SUMMARY_AUTO_ADVANCE_MS;
    this.commitSnapshot({
      ...this.snapshot,
      roundReadyPlayerIds: [],
      nextRoundAutoAt: autoAt,
    });
    this.hostRoundAutoTimer = setTimeout(() => {
      if (this.disposed || this.fullGameState?.phase !== 'round_summary') return;
      this.advanceHostNextRound();
    }, ROUND_SUMMARY_AUTO_ADVANCE_MS);
  }

  private recordRoundReady(playerId: string): void {
    if (!this.snapshot || !this.fullGameState || this.fullGameState.phase !== 'round_summary') {
      return;
    }
    const existing = new Set(this.snapshot.roundReadyPlayerIds);
    existing.add(playerId);

    const activeHumans = this.snapshot.seats.filter(
      (s) => s.kind === 'human' && s.connected && !s.aiTakeover,
    );
    const allReady = activeHumans.every((h) => existing.has(h.playerId));

    if (allReady) {
      this.advanceHostNextRound();
      return;
    }

    this.commitSnapshot({
      ...this.snapshot,
      roundReadyPlayerIds: Array.from(existing),
    });
  }

  private advanceHostNextRound(): void {
    if (!this.fullGameState || this.fullGameState.phase !== 'round_summary') return;
    this.clearRoundAutoTimer();
    const nextState = applyGameAction(this.fullGameState, { type: 'NEXT_ROUND' });
    this.setAuthoritativeState(nextState);
  }

  private broadcastQuickChat(playerId: string, text: string): void {
    if (!text) return;
    const expiresAt = Date.now() + 3800;

    if (this.fullGameState) {
      this.fullGameState = {
        ...this.fullGameState,
        chatBubble: {
          ...this.fullGameState.chatBubble,
          [playerId]: { text, expiresAt },
        },
      };
      if (this.localPlayerId) {
        this.callbacks.onGameStateChange(
          getClientVisibleState(this.fullGameState, this.localPlayerId, {
            hideAiThoughts: true,
          }),
        );
      }
    }

    void this.transport?.send({
      type: 'CHAT_BROADCAST',
      playerId,
      text,
      expiresAt,
    });
  }

  private async broadcastGameStateToAll(): Promise<void> {
    if (!this.fullGameState || !this.localPlayerId) return;
    const seq = ++this.hostSeq;
    const stateSnapshot = this.fullGameState;

    // Host receives its own masked client view so host never sees friends' hands in UI!
    const hostView = getClientVisibleState(stateSnapshot, this.localPlayerId, {
      hideAiThoughts: true,
    });
    this.callbacks.onGameStateChange(hostView);

    const peers = Array.from(this.hostPeersByPlayerId.values());
    await Promise.all(peers.map((peer) => this.sendStateSyncToPeer(peer, stateSnapshot, seq)));
  }

  private async sendStateSyncToPeer(
    peer: HostPeerRecord,
    authoritativeState: GameState,
    seqOverride?: number,
  ): Promise<void> {
    if (!this.transport || this.disposed) return;
    const visible = getClientVisibleState(authoritativeState, peer.playerId, {
      hideAiThoughts: true,
    });

    let payload: StateSyncPayload;
    if (peer.aesKey) {
      try {
        const envelope = await encryptJsonPayload(peer.aesKey, visible);
        payload = { encrypted: true, envelope };
      } catch {
        payload = { encrypted: false, state: visible };
      }
    } else {
      payload = { encrypted: false, state: visible };
    }

    await this.transport.send({
      type: 'STATE_SYNC',
      targetPlayerId: peer.playerId,
      seq: seqOverride ?? this.hostSeq,
      payload,
    });
  }

  private isSeatAiControlled(playerId: string): boolean {
    const seat = this.snapshot?.seats.find((s) => s.playerId === playerId);
    if (!seat) return false;
    return seat.kind === 'ai' || Boolean(seat.aiTakeover);
  }

  private clearHostTimers(): void {
    if (this.hostAiTimer) {
      clearTimeout(this.hostAiTimer);
      this.hostAiTimer = null;
    }
    this.clearRoundAutoTimer();
  }

  private clearRoundAutoTimer(): void {
    if (this.hostRoundAutoTimer) {
      clearTimeout(this.hostRoundAutoTimer);
      this.hostRoundAutoTimer = null;
    }
  }

  private scheduleHostAutomation(): void {
    if (this.hostAiTimer) {
      clearTimeout(this.hostAiTimer);
      this.hostAiTimer = null;
    }
    if (this.disposed || this.role !== 'host' || !this.fullGameState) return;

    const state = this.fullGameState;
    const speedTable = HOST_AI_DELAYS[state.config.aiSpeed] ?? HOST_AI_DELAYS.normal;
    const delayFor = (key: keyof typeof HOST_AI_DELAYS.normal) =>
      this.customAiDelayOverrideMs !== null ? this.customAiDelayOverrideMs : speedTable[key];

    // 1. Trick resolve sweep
    if (state.phase === 'trick_resolve') {
      this.hostAiTimer = setTimeout(() => {
        if (this.disposed || this.fullGameState?.phase !== 'trick_resolve') return;
        const completed = this.fullGameState.lastCompletedTrick;
        let next = applyGameAction(this.fullGameState, { type: 'FINISH_TRICK_RESOLVE' });
        if (completed?.winnerId && !completed.wasBombed) {
          const winner = next.players.find((p) => p.id === completed.winnerId);
          if (winner && !winner.isHuman && winner.personaId && Math.random() < 0.25) {
            const line = pickPersonaCatchphrase(winner.personaId, 'winTrick');
            if (line) {
              next = {
                ...next,
                chatBubble: {
                  ...next.chatBubble,
                  [winner.id]: { text: line, expiresAt: Date.now() + 3600 },
                },
              };
            }
          }
        }
        this.setAuthoritativeState(next);
      }, delayFor('trickResolve'));
      return;
    }

    // 2. Determine which AI-controlled seat should act next
    let actorId: string | null = null;
    let delayMs = delayFor('play');

    if (state.phase === 'werewolf_trump' && state.werewolfHolderId) {
      if (this.isSeatAiControlled(state.werewolfHolderId)) {
        actorId = state.werewolfHolderId;
        delayMs = delayFor('trump');
      }
    } else if (state.phase === 'dealer_trump') {
      const dealer = state.players[state.dealerIndex];
      if (dealer && this.isSeatAiControlled(dealer.id)) {
        actorId = dealer.id;
        delayMs = delayFor('trump');
      }
    } else if (state.phase === 'bidding') {
      if (state.config.biddingVisibility === 'open') {
        const bidderId = state.biddingOrder[state.currentBidderIndex];
        if (bidderId && this.isSeatAiControlled(bidderId)) {
          actorId = bidderId;
          delayMs = delayFor('bid');
        }
      } else {
        const pendingAi = state.biddingOrder.find(
          (pid) => state.bidsSubmitted[pid] === undefined && this.isSeatAiControlled(pid),
        );
        if (pendingAi) {
          actorId = pendingAi;
          delayMs = delayFor('hiddenBid');
        }
      }
    } else if (state.phase === 'playing') {
      const current = state.players[state.currentTurnIndex];
      if (current && this.isSeatAiControlled(current.id)) {
        actorId = current.id;
        delayMs = delayFor('play');
      }
    } else if (state.phase === 'cloud_adjust' && state.pendingCloudAdjust) {
      if (this.isSeatAiControlled(state.pendingCloudAdjust.winnerId)) {
        actorId = state.pendingCloudAdjust.winnerId;
        delayMs = delayFor('cloud');
      }
    } else if (state.phase === 'juggler_pass' && state.pendingJugglerPass) {
      const pendingAi = state.pendingJugglerPass.pendingPlayerIds.find((pid) =>
        this.isSeatAiControlled(pid),
      );
      if (pendingAi) {
        actorId = pendingAi;
        delayMs = delayFor('juggler');
      }
    }

    if (!actorId) return;
    const chosenActorId = actorId;
    const expectedPhase = state.phase;

    this.hostAiTimer = setTimeout(() => {
      if (this.disposed || !this.fullGameState || this.fullGameState.phase !== expectedPhase) {
        return;
      }
      if (!this.isSeatAiControlled(chosenActorId)) return;

      const decision = decideAiAction(this.fullGameState, chosenActorId);
      let next = applyGameAction(this.fullGameState, decision.action);
      if (decision.chatText) {
        next = {
          ...next,
          chatBubble: {
            ...next.chatBubble,
            [chosenActorId]: {
              text: decision.chatText,
              expiresAt: Date.now() + 3600,
            },
          },
        };
      }
      this.setAuthoritativeState(next);
    }, delayMs);
  }

  // ==========================================================================
  // 6. Guest Internal Message Handler
  // ==========================================================================

  private async handleGuestMessage(
    msg: RoomWireMessage,
    onJoinAccepted: () => void,
    onJoinRejected: (reason: string) => void,
  ): Promise<void> {
    if (this.disposed || this.role !== 'guest') return;

    switch (msg.type) {
      case 'JOIN_ACCEPTED': {
        if (msg.clientId !== this.clientId) return;
        this.localPlayerId = msg.playerId;
        this.snapshot = msg.snapshot;
        this.errorMessage = null;
        this.noticeMessage = null;
        if (msg.hostPublicKeyJwk && this.ecdhPair) {
          this.guestHostAesKey = await deriveSharedAesKey(
            this.ecdhPair.privateKey,
            msg.hostPublicKeyJwk,
          );
        }
        this.emitViewState();
        onJoinAccepted();
        return;
      }

      case 'JOIN_REJECTED': {
        if (msg.clientId !== this.clientId) return;
        onJoinRejected(msg.reason);
        void this.leaveRoom(false);
        return;
      }

      case 'ROOM_SNAPSHOT': {
        if (!this.localPlayerId) return;
        const prevStatus = this.snapshot?.status;
        this.snapshot = msg.snapshot;
        if (prevStatus !== 'waiting' && msg.snapshot.status === 'waiting') {
          this.guestLatestGameState = null;
          this.callbacks.onGameStateChange(null);
        }
        this.emitViewState();
        return;
      }

      case 'STATE_SYNC': {
        if (!this.localPlayerId || msg.targetPlayerId !== this.localPlayerId) return;
        if (msg.seq < this.guestLastSeq) return;

        let decodedState: GameState | null = null;
        if (!msg.payload.encrypted) {
          decodedState = msg.payload.state;
        } else if (this.guestHostAesKey) {
          try {
            decodedState = await decryptJsonPayload<GameState>(
              this.guestHostAesKey,
              msg.payload.envelope,
            );
          } catch {
            // Key desync: request a fresh sync with our public key
            void this.transport?.send({
              type: 'SYNC_REQUEST',
              playerId: this.localPlayerId,
              clientId: this.clientId,
              publicKeyJwk: this.ecdhPair?.publicKeyJwk,
            });
            return;
          }
        }

        if (decodedState) {
          this.guestLastSeq = msg.seq;
          this.guestLatestGameState = decodedState;
          this.callbacks.onGameStateChange(decodedState);
        }
        return;
      }

      case 'CHAT_BROADCAST': {
        if (!this.guestLatestGameState) return;
        const patched: GameState = {
          ...this.guestLatestGameState,
          chatBubble: {
            ...this.guestLatestGameState.chatBubble,
            [msg.playerId]: { text: msg.text, expiresAt: msg.expiresAt },
          },
        };
        this.guestLatestGameState = patched;
        this.callbacks.onGameStateChange(patched);
        return;
      }

      case 'ACTION_REJECTED': {
        if (msg.targetPlayerId === this.localPlayerId) {
          this.callbacks.onActionRejected?.(msg.reason);
        }
        return;
      }

      case 'KICKED': {
        if (msg.targetPlayerId === this.localPlayerId) {
          const reason = msg.reason;
          await this.leaveRoom(false);
          this.errorMessage = reason;
          this.callbacks.onGameStateChange(null);
          this.emitViewState();
        }
        return;
      }

      case 'ROOM_CLOSED': {
        const reason = msg.reason;
        await this.leaveRoom(false);
        this.noticeMessage = reason;
        this.callbacks.onGameStateChange(null);
        this.emitViewState();
        return;
      }

      default:
        return;
    }
  }
}
