// ============================================================================
// WizardCard (巫师牌) - Realtime Room Transports
// 1) SupabaseRealtimeTransport: Zero-backend HTTPS/WSS Broadcast + Presence
// 2) LocalBroadcastTransport: Zero-config same-browser multi-tab loopback
// 3) MemoryRoomHub / MemoryRoomTransport: Deterministic in-memory test transport
// ============================================================================

import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from './config';
import type {
  PresencePeer,
  RealtimeServiceConfig,
  RoomConnectionStatus,
  RoomTransport,
  RoomWireMessage,
} from './types';

// Cache Supabase clients per (url, key) pair to avoid creating redundant WebSocket sockets
const supabaseClientCache = new Map<string, SupabaseClient>();

function getOrCreateSupabaseClient(cfg: RealtimeServiceConfig): SupabaseClient {
  const normalizedUrl = normalizeSupabaseUrl(cfg.supabaseUrl);
  const cacheKey = `${normalizedUrl}::${cfg.supabaseAnonKey}`;
  const cached = supabaseClientCache.get(cacheKey);
  if (cached) return cached;

  const client = createClient(normalizedUrl, cfg.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      timeout: 15000,
      params: {
        eventsPerSecond: 20,
      },
    },
  });
  supabaseClientCache.set(cacheKey, client);
  return client;
}

export class SupabaseRealtimeTransport implements RoomTransport {
  readonly mode = 'supabase' as const;
  private readonly cfg: RealtimeServiceConfig;
  private client: SupabaseClient | null = null;
  private channel: RealtimeChannel | null = null;
  private statusCb?: (status: RoomConnectionStatus, error?: string) => void;
  private closed = false;

  constructor(cfg: RealtimeServiceConfig) {
    this.cfg = {
      ...cfg,
      supabaseUrl: normalizeSupabaseUrl(cfg.supabaseUrl),
    };
  }

  async connect(
    roomCode: string,
    presenceMeta: PresencePeer,
    callbacks: {
      onMessage: (msg: RoomWireMessage) => void;
      onPresenceChange?: (peers: PresencePeer[]) => void;
      onStatusChange?: (status: RoomConnectionStatus, error?: string) => void;
    },
  ): Promise<void> {
    if (!this.cfg.supabaseUrl || !this.cfg.supabaseAnonKey) {
      throw new Error('尚未配置 Supabase Realtime 连接参数（URL 与 Anon Key）。');
    }

    this.closed = false;
    this.statusCb = callbacks.onStatusChange;
    this.statusCb?.('connecting');

    const client = getOrCreateSupabaseClient(this.cfg);
    this.client = client;

    const channelName = `wizardcard:room:${roomCode.toUpperCase()}`;
    const channel = client.channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: presenceMeta.clientId },
      },
    });
    this.channel = channel;

    channel.on('broadcast', { event: 'msg' }, (payload) => {
      if (this.closed) return;
      const msg = (payload as { payload?: RoomWireMessage }).payload;
      if (msg && typeof msg === 'object' && typeof msg.type === 'string') {
        callbacks.onMessage(msg);
      }
    });

    channel.on('presence', { event: 'sync' }, () => {
      if (this.closed || !callbacks.onPresenceChange) return;
      const rawState = channel.presenceState<PresencePeer>();
      const peers: PresencePeer[] = [];
      for (const entries of Object.values(rawState)) {
        if (Array.isArray(entries) && entries.length > 0) {
          const latest = entries[entries.length - 1];
          if (latest && latest.clientId) {
            peers.push({
              clientId: latest.clientId,
              playerId: latest.playerId,
              role: latest.role,
              name: latest.name,
            });
          }
        }
      }
      callbacks.onPresenceChange(peers);
    });

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanupFailedChannel = () => {
        if (this.channel === channel && this.client === client) {
          this.channel = null;
        }
        void client.removeChannel(channel).catch(() => {});
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupFailedChannel();
        const reason = '连接 Supabase Realtime 超时（18s），请检查网络或核对项目 URL / Key。';
        this.statusCb?.('error', reason);
        reject(new Error(reason));
      }, 18000);

      channel.subscribe((status, err) => {
        if (this.closed) return;
        if (status === 'SUBSCRIBED') {
          void channel.track(presenceMeta).catch(() => {
            // Presence track is best-effort
          });
          this.statusCb?.('connected');
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve();
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          const reason =
            err?.message ||
            (status === 'TIMED_OUT'
              ? '实时通道握手超时，请检查网络状态或项目 Realtime 开关。'
              : '实时通道连接异常，请核对 Supabase URL（不含 /rest/v1）与 Publishable/Anon Key。');
          this.statusCb?.(settled ? 'reconnecting' : 'error', reason);
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            cleanupFailedChannel();
            reject(new Error(reason));
          }
        } else if (status === 'CLOSED') {
          if (!this.closed) {
            this.statusCb?.('disconnected');
          }
        }
      });
    });
  }

  async send(msg: RoomWireMessage): Promise<void> {
    if (!this.channel || this.closed) return;
    await this.channel.send({
      type: 'broadcast',
      event: 'msg',
      payload: msg,
    });
  }

  async disconnect(): Promise<void> {
    this.closed = true;
    const ch = this.channel;
    const cl = this.client;
    this.channel = null;
    this.client = null;
    if (ch && cl) {
      try {
        await ch.untrack();
      } catch {
        // Ignore
      }
      try {
        await cl.removeChannel(ch);
      } catch {
        // Ignore
      }
    }
    this.statusCb?.('disconnected');
  }
}

/**
 * Same-origin browser multi-tab loopback transport using native `BroadcastChannel`.
 * Enables full multiplayer testing and local multi-window games with zero external config.
 */
interface LocalEnvelope {
  senderClientId: string;
  kind: 'wire' | 'presence_join' | 'presence_leave' | 'presence_ack';
  peer?: PresencePeer;
  msg?: RoomWireMessage;
}

export class LocalBroadcastTransport implements RoomTransport {
  readonly mode = 'local' as const;
  private channel: BroadcastChannel | null = null;
  private localPeer: PresencePeer | null = null;
  private peers = new Map<string, PresencePeer>();
  private presenceCb?: (peers: PresencePeer[]) => void;
  private statusCb?: (status: RoomConnectionStatus, error?: string) => void;
  private unloadHandler?: () => void;

  async connect(
    roomCode: string,
    presenceMeta: PresencePeer,
    callbacks: {
      onMessage: (msg: RoomWireMessage) => void;
      onPresenceChange?: (peers: PresencePeer[]) => void;
      onStatusChange?: (status: RoomConnectionStatus, error?: string) => void;
    },
  ): Promise<void> {
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('当前环境不支持 BroadcastChannel 本机多标签通道。');
    }

    this.localPeer = presenceMeta;
    this.presenceCb = callbacks.onPresenceChange;
    this.statusCb = callbacks.onStatusChange;
    this.statusCb?.('connecting');
    this.peers.clear();
    this.peers.set(presenceMeta.clientId, presenceMeta);

    const ch = new BroadcastChannel(`wizardcard-local-room-${roomCode.toUpperCase()}`);
    this.channel = ch;

    ch.onmessage = (event: MessageEvent<LocalEnvelope>) => {
      const data = event.data;
      if (!data || data.senderClientId === this.localPeer?.clientId) return;

      if (data.kind === 'wire' && data.msg) {
        callbacks.onMessage(data.msg);
      } else if (data.kind === 'presence_join' && data.peer) {
        this.peers.set(data.peer.clientId, data.peer);
        this.emitPresence();
        if (this.localPeer) {
          ch.postMessage({
            senderClientId: this.localPeer.clientId,
            kind: 'presence_ack',
            peer: this.localPeer,
          } satisfies LocalEnvelope);
        }
      } else if (data.kind === 'presence_ack' && data.peer) {
        this.peers.set(data.peer.clientId, data.peer);
        this.emitPresence();
      } else if (data.kind === 'presence_leave') {
        if (this.peers.delete(data.senderClientId)) {
          this.emitPresence();
        }
      }
    };

    this.unloadHandler = () => {
      if (this.channel && this.localPeer) {
        try {
          this.channel.postMessage({
            senderClientId: this.localPeer.clientId,
            kind: 'presence_leave',
          } satisfies LocalEnvelope);
        } catch {
          // Ignore unload errors
        }
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.unloadHandler);
    }

    this.statusCb?.('connected');
    ch.postMessage({
      senderClientId: presenceMeta.clientId,
      kind: 'presence_join',
      peer: presenceMeta,
    } satisfies LocalEnvelope);
    this.emitPresence();
  }

  private emitPresence(): void {
    this.presenceCb?.(Array.from(this.peers.values()));
  }

  async send(msg: RoomWireMessage): Promise<void> {
    if (!this.channel || !this.localPeer) return;
    this.channel.postMessage({
      senderClientId: this.localPeer.clientId,
      kind: 'wire',
      msg,
    } satisfies LocalEnvelope);
  }

  async disconnect(): Promise<void> {
    if (typeof window !== 'undefined' && this.unloadHandler) {
      window.removeEventListener('beforeunload', this.unloadHandler);
      this.unloadHandler = undefined;
    }
    if (this.channel && this.localPeer) {
      try {
        this.channel.postMessage({
          senderClientId: this.localPeer.clientId,
          kind: 'presence_leave',
        } satisfies LocalEnvelope);
      } catch {
        // Ignore
      }
      this.channel.close();
    }
    this.channel = null;
    this.peers.clear();
    this.statusCb?.('disconnected');
  }
}

/**
 * Deterministic in-memory room hub for Vitest multi-client simulation & protocol verification.
 */
interface MemoryEndpoint {
  clientId: string;
  roomCode: string;
  peer: PresencePeer;
  onMessage: (msg: RoomWireMessage) => void;
  onPresenceChange?: (peers: PresencePeer[]) => void;
  onStatusChange?: (status: RoomConnectionStatus, error?: string) => void;
}

export class MemoryRoomHub {
  private rooms = new Map<string, Map<string, MemoryEndpoint>>();
  /**
   * Optional spy array capturing every wire message broadcast through the hub
   * (useful for testing end-to-end encryption & anti-cheat isolation).
   */
  public readonly capturedMessages: Array<{ roomCode: string; senderClientId: string; msg: RoomWireMessage }> = [];

  createTransport(): RoomTransport {
    return new MemoryRoomTransport(this);
  }

  register(endpoint: MemoryEndpoint): void {
    const code = endpoint.roomCode.toUpperCase();
    let members = this.rooms.get(code);
    if (!members) {
      members = new Map();
      this.rooms.set(code, members);
    }
    members.set(endpoint.clientId, endpoint);
    this.broadcastPresence(code);
  }

  unregister(roomCode: string, clientId: string): void {
    const code = roomCode.toUpperCase();
    const members = this.rooms.get(code);
    if (!members) return;
    members.delete(clientId);
    if (members.size === 0) {
      this.rooms.delete(code);
    } else {
      this.broadcastPresence(code);
    }
  }

  dispatch(roomCode: string, senderClientId: string, msg: RoomWireMessage): void {
    const code = roomCode.toUpperCase();
    const clone = JSON.parse(JSON.stringify(msg)) as RoomWireMessage;
    this.capturedMessages.push({ roomCode: code, senderClientId, msg: clone });
    const members = this.rooms.get(code);
    if (!members) return;
    for (const [cid, ep] of members.entries()) {
      if (cid === senderClientId) continue;
      ep.onMessage(JSON.parse(JSON.stringify(clone)) as RoomWireMessage);
    }
  }

  private broadcastPresence(roomCode: string): void {
    const members = this.rooms.get(roomCode);
    if (!members) return;
    const peers = Array.from(members.values()).map((ep) => ({ ...ep.peer }));
    for (const ep of members.values()) {
      ep.onPresenceChange?.(peers);
    }
  }
}

class MemoryRoomTransport implements RoomTransport {
  readonly mode = 'local' as const;
  private readonly hub: MemoryRoomHub;
  private roomCode: string | null = null;
  private clientId: string | null = null;
  private statusCb?: (status: RoomConnectionStatus, error?: string) => void;

  constructor(hub: MemoryRoomHub) {
    this.hub = hub;
  }

  async connect(
    roomCode: string,
    presenceMeta: PresencePeer,
    callbacks: {
      onMessage: (msg: RoomWireMessage) => void;
      onPresenceChange?: (peers: PresencePeer[]) => void;
      onStatusChange?: (status: RoomConnectionStatus, error?: string) => void;
    },
  ): Promise<void> {
    this.roomCode = roomCode.toUpperCase();
    this.clientId = presenceMeta.clientId;
    this.statusCb = callbacks.onStatusChange;
    this.statusCb?.('connecting');
    this.hub.register({
      clientId: presenceMeta.clientId,
      roomCode: this.roomCode,
      peer: presenceMeta,
      onMessage: callbacks.onMessage,
      onPresenceChange: callbacks.onPresenceChange,
      onStatusChange: callbacks.onStatusChange,
    });
    this.statusCb?.('connected');
  }

  async send(msg: RoomWireMessage): Promise<void> {
    if (!this.roomCode || !this.clientId) return;
    this.hub.dispatch(this.roomCode, this.clientId, msg);
  }

  async disconnect(): Promise<void> {
    if (this.roomCode && this.clientId) {
      this.hub.unregister(this.roomCode, this.clientId);
    }
    this.roomCode = null;
    this.clientId = null;
    this.statusCb?.('disconnected');
  }
}
