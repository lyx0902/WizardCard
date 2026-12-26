// ============================================================================
// WizardCard (巫师牌) - Realtime Channel Config, Invite Links & Room Code Utils
// ============================================================================

import type { RealtimeServiceConfig, RoomTransportMode } from './types';

const REALTIME_CONFIG_STORAGE_KEY = 'wizardcard_realtime_config_v1';
const CLIENT_ID_STORAGE_KEY = 'wizardcard_mp_client_id_v1';
const RECONNECT_TOKENS_STORAGE_KEY = 'wizardcard_mp_reconnect_tokens_v1';

export const DEFAULT_PUBLIC_WEB_URL = 'https://lyx0902.github.io/WizardCard/';

// Unambiguous Crockford-like alphabet (no 0/O/1/I/L confusion when reading aloud)
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

function safeStorageRemove(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

/**
 * Normalizes a Supabase project URL by stripping accidental copied API subpaths
 * (such as `/rest/v1`, `/realtime/v1`, `/auth/v1`, `/storage/v1`, `/functions/v1`).
 */
export function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname
      .replace(/\/(rest|realtime|auth|storage|functions)\/v\d+\/?.*$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return trimmed
      .replace(/\/(rest|realtime|auth|storage|functions)\/v\d+\/?.*$/i, '')
      .replace(/\/+$/, '');
  }
}

export function getEnvRealtimeConfig(): RealtimeServiceConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  return {
    supabaseUrl: normalizeSupabaseUrl(env.VITE_SUPABASE_URL ?? ''),
    supabaseAnonKey: (env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
    publicWebUrl: (env.VITE_PUBLIC_WEB_URL ?? DEFAULT_PUBLIC_WEB_URL).trim(),
  };
}

export function loadSavedRealtimeOverride(): Partial<RealtimeServiceConfig> | null {
  const raw = safeStorageGet(REALTIME_CONFIG_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RealtimeServiceConfig>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      supabaseUrl: typeof parsed.supabaseUrl === 'string' ? normalizeSupabaseUrl(parsed.supabaseUrl) : '',
      supabaseAnonKey: typeof parsed.supabaseAnonKey === 'string' ? parsed.supabaseAnonKey.trim() : '',
      publicWebUrl: typeof parsed.publicWebUrl === 'string' ? parsed.publicWebUrl.trim() : '',
    };
  } catch {
    return null;
  }
}

export function saveRealtimeOverride(config: Partial<RealtimeServiceConfig>): void {
  const cleaned = {
    supabaseUrl: normalizeSupabaseUrl(config.supabaseUrl ?? ''),
    supabaseAnonKey: (config.supabaseAnonKey ?? '').trim(),
    publicWebUrl: (config.publicWebUrl ?? '').trim(),
  };
  if (!cleaned.supabaseUrl && !cleaned.supabaseAnonKey && !cleaned.publicWebUrl) {
    safeStorageRemove(REALTIME_CONFIG_STORAGE_KEY);
    return;
  }
  safeStorageSet(REALTIME_CONFIG_STORAGE_KEY, JSON.stringify(cleaned));
}

export function getEffectiveRealtimeConfig(): RealtimeServiceConfig {
  const envCfg = getEnvRealtimeConfig();
  const override = loadSavedRealtimeOverride();
  return {
    supabaseUrl: normalizeSupabaseUrl(override?.supabaseUrl || envCfg.supabaseUrl),
    supabaseAnonKey: override?.supabaseAnonKey || envCfg.supabaseAnonKey,
    publicWebUrl: override?.publicWebUrl || envCfg.publicWebUrl || DEFAULT_PUBLIC_WEB_URL,
  };
}

export function isSupabaseConfigured(cfg?: RealtimeServiceConfig): boolean {
  const active = cfg ?? getEffectiveRealtimeConfig();
  return Boolean(
    active.supabaseUrl &&
      /^https?:\/\/.+/.test(active.supabaseUrl) &&
      active.supabaseAnonKey &&
      active.supabaseAnonKey.length >= 16,
  );
}

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Extracts a clean 6-char uppercase room code from either a bare code ("k7m9p2", "WIZ-K7M9P2")
 * or a full pasted invite URL ("https://lyx0902.github.io/WizardCard/?room=K7M9P2").
 */
export function normalizeRoomCodeInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Try parsing as invite URL first
  if (trimmed.includes('://') || trimmed.includes('room=')) {
    try {
      const urlObj = new URL(
        trimmed.includes('://') ? trimmed : `https://example.com/?${trimmed.replace(/^\?/, '')}`,
      );
      const fromQuery = urlObj.searchParams.get('room');
      if (fromQuery) {
        return fromQuery.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
      }
    } catch {
      // Fallback to raw strip
    }
  }

  return trimmed
    .toUpperCase()
    .replace(/^WIZ[-_\s]*/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 10);
}

export function parseInviteFromCurrentUrl(): {
  roomCode: string | null;
  transportMode: RoomTransportMode | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
} {
  if (typeof window === 'undefined') {
    return { roomCode: null, transportMode: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const rawRoom = params.get('room');
    const rawMode = params.get('mode');
    const roomCode = rawRoom ? normalizeRoomCodeInput(rawRoom) : null;
    const transportMode: RoomTransportMode | null =
      rawMode === 'local' ? 'local' : rawMode === 'supabase' ? 'supabase' : null;
    return {
      roomCode: roomCode && roomCode.length >= 4 ? roomCode : null,
      transportMode,
    };
  } catch {
    return { roomCode: null, transportMode: null };
  }
}

export function clearInviteQueryFromUrl(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('room') && !url.searchParams.has('mode')) return;
    url.searchParams.delete('room');
    url.searchParams.delete('mode');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore file:// origin quirks
  }
}

/**
 * Builds a shareable invite link.
 * - On GitHub Pages / HTTPS web: uses current origin + path
 * - On Electron `file://` or `localhost`: uses `publicWebUrl` (default: GitHub Pages)
 *   for online Supabase rooms, or current localhost URL for `local` multi-tab rooms.
 */
export function buildInviteUrl(
  roomCode: string,
  transportMode: RoomTransportMode,
  cfg?: RealtimeServiceConfig,
): string {
  const effective = cfg ?? getEffectiveRealtimeConfig();
  let baseUrl = effective.publicWebUrl || DEFAULT_PUBLIC_WEB_URL;

  if (typeof window !== 'undefined') {
    const proto = window.location.protocol;
    const host = window.location.hostname;
    const isHttpWeb = proto === 'https:' || proto === 'http:';
    const isLocalhost = host === 'localhost' || host === '127.0.0.1';

    if (transportMode === 'local' && isHttpWeb) {
      baseUrl = `${window.location.origin}${window.location.pathname}`;
    } else if (isHttpWeb && !isLocalhost) {
      baseUrl = `${window.location.origin}${window.location.pathname}`;
    }
  }

  try {
    const url = new URL(baseUrl);
    url.searchParams.set('room', roomCode);
    if (transportMode === 'local') {
      url.searchParams.set('mode', 'local');
    }
    return url.toString();
  } catch {
    return `${DEFAULT_PUBLIC_WEB_URL}?room=${encodeURIComponent(roomCode)}`;
  }
}

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore
  }
}

export function getOrCreateLocalClientId(): string {
  // Use sessionStorage so multiple tabs in the same browser get distinct clientIds while surviving tab reloads
  const existing = safeSessionGet(CLIENT_ID_STORAGE_KEY);
  if (existing && existing.length >= 8) return existing;
  const created = `c-${Date.now().toString(36)}-${generateRoomCode(8).toLowerCase()}`;
  safeSessionSet(CLIENT_ID_STORAGE_KEY, created);
  return created;
}

export function getOrCreateReconnectToken(
  roomCode: string,
  mode: RoomTransportMode = 'supabase',
): string {
  const normalized = roomCode.toUpperCase();
  const readFn = mode === 'local' ? safeSessionGet : safeStorageGet;
  const writeFn = mode === 'local' ? safeSessionSet : safeStorageSet;
  let map: Record<string, string> = {};
  const raw = readFn(RECONNECT_TOKENS_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') {
        map = parsed;
      }
    } catch {
      map = {};
    }
  }
  if (map[normalized]) return map[normalized];
  const token = `rt-${Date.now().toString(36)}-${generateRoomCode(10).toLowerCase()}`;
  map[normalized] = token;
  // Keep only the 20 most recent room tokens
  const keys = Object.keys(map);
  if (keys.length > 20) {
    for (const stale of keys.slice(0, keys.length - 20)) {
      delete map[stale];
    }
  }
  writeFn(RECONNECT_TOKENS_STORAGE_KEY, JSON.stringify(map));
  return token;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback (needed in some Electron/non-focus contexts)
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}
