// ============================================================================
// WizardCard (巫师牌) - Online Multiplayer Protocol & Room State Types
// ============================================================================

import type { AiPersonaId, GameAction, GameConfig, GameState } from '../engine/types';

export const MULTIPLAYER_PROTOCOL_VERSION = 1;

export type RoomTransportMode = 'supabase' | 'local';

export type RoomConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export type RoomRole = 'host' | 'guest';

export interface RealtimeServiceConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  publicWebUrl: string;
}

export type RoomSeatKind = 'empty' | 'human' | 'ai';

export interface RoomSeat {
  seatIndex: number;
  kind: RoomSeatKind;
  playerId: string;
  name: string;
  avatarPath: string;
  accentColor: string;
  personaId?: AiPersonaId;
  isHost?: boolean;
  ready: boolean;
  connected: boolean;
  /**
   * When true during an active match, the host temporarily lets the built-in AI
   * play turns for this disconnected/away human seat until they return.
   */
  aiTakeover?: boolean;
}

export interface RoomSnapshot {
  roomCode: string;
  protocolVersion: number;
  transportMode: RoomTransportMode;
  hostPlayerId: string;
  status: 'waiting' | 'playing' | 'finished';
  config: GameConfig;
  seats: RoomSeat[];
  /**
   * Human player IDs who clicked "准备下一轮" during `round_summary`.
   */
  roundReadyPlayerIds: string[];
  /**
   * Optional epoch ms deadline when `round_summary` auto-advances if not all humans clicked ready.
   */
  nextRoundAutoAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface EncryptedEnvelope {
  alg: 'AES-GCM';
  iv: string; // base64
  ct: string; // base64
}

export type StateSyncPayload =
  | {
      encrypted: false;
      state: GameState;
    }
  | {
      encrypted: true;
      envelope: EncryptedEnvelope;
    };

export type RoomWireMessage =
  | {
      type: 'JOIN_REQUEST';
      protocolVersion: number;
      clientId: string;
      reconnectToken: string;
      name: string;
      publicKeyJwk?: JsonWebKey;
    }
  | {
      type: 'JOIN_ACCEPTED';
      clientId: string;
      playerId: string;
      hostPublicKeyJwk?: JsonWebKey;
      snapshot: RoomSnapshot;
    }
  | {
      type: 'JOIN_REJECTED';
      clientId: string;
      reason: string;
    }
  | {
      type: 'LEAVE_ROOM';
      playerId: string;
      clientId: string;
    }
  | {
      type: 'SET_READY';
      playerId: string;
      ready: boolean;
    }
  | {
      type: 'UPDATE_NAME';
      playerId: string;
      name: string;
    }
  | {
      type: 'ROOM_SNAPSHOT';
      snapshot: RoomSnapshot;
    }
  | {
      type: 'STATE_SYNC';
      targetPlayerId: string;
      seq: number;
      payload: StateSyncPayload;
    }
  | {
      type: 'GAME_ACTION';
      playerId: string;
      clientId: string;
      action: GameAction;
    }
  | {
      type: 'ROUND_READY';
      playerId: string;
    }
  | {
      type: 'QUICK_CHAT';
      playerId: string;
      text: string;
    }
  | {
      type: 'CHAT_BROADCAST';
      playerId: string;
      text: string;
      expiresAt: number;
    }
  | {
      type: 'SYNC_REQUEST';
      playerId: string;
      clientId: string;
      publicKeyJwk?: JsonWebKey;
    }
  | {
      type: 'HEARTBEAT';
      senderId: string;
      role: RoomRole;
      sentAt: number;
    }
  | {
      type: 'ACTION_REJECTED';
      targetPlayerId: string;
      reason: string;
    }
  | {
      type: 'KICKED';
      targetPlayerId: string;
      reason: string;
    }
  | {
      type: 'ROOM_CLOSED';
      reason: string;
    };

export interface PresencePeer {
  clientId: string;
  playerId?: string;
  role: RoomRole;
  name: string;
}

export interface RoomTransport {
  readonly mode: RoomTransportMode;
  connect(
    roomCode: string,
    presenceMeta: PresencePeer,
    callbacks: {
      onMessage: (msg: RoomWireMessage) => void;
      onPresenceChange?: (peers: PresencePeer[]) => void;
      onStatusChange?: (status: RoomConnectionStatus, error?: string) => void;
    },
  ): Promise<void>;
  send(msg: RoomWireMessage): Promise<void>;
  disconnect(): Promise<void>;
}

export interface OnlineRoomViewState {
  active: boolean;
  role: RoomRole | null;
  transportMode: RoomTransportMode;
  connectionStatus: RoomConnectionStatus;
  roomCode: string | null;
  localPlayerId: string | null;
  snapshot: RoomSnapshot | null;
  errorMessage: string | null;
  noticeMessage: string | null;
}

export const QUICK_CHAT_PRESETS: readonly string[] = [
  '这把稳了！',
  '别抢我墩！',
  '巫师压场！',
  '好牌！漂亮！',
  '等等，容我想想…',
  '差点翻车哈哈',
] as const;

export const HUMAN_SEAT_ACCENTS: readonly string[] = [
  '#eab308',
  '#38bdf8',
  '#f472b6',
  '#34d399',
  '#fb923c',
  '#a78bfa',
] as const;
