// ============================================================================
// WizardCard (巫师牌) - Online Multiplayer Room Salon & Supabase Channel Modal
// Supports: Create/Join Room, Invite Link Copy, Live 3-6 Seat & AI Backfill,
// Live BGA Rule Tuning, Supabase Realtime Configurator & Local Multi-Tab Mode.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Link2,
  LogOut,
  Monitor,
  Play,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AI_PERSONAS } from '../ai';
import {
  ALL_SPECIAL_CARDS,
  type BiddingVisibility,
  type EvenBidRestriction,
  type GameConfig,
  type GameLengthMode,
} from '../engine/types';
import { buildRoundSchedule, getDeckSize } from '../engine/variants';
import {
  getPersonaLocalized,
  localizeMultiplayerText,
  localizeSeatName,
  useLanguage,
} from '../i18n';
import {
  buildInviteUrl,
  copyTextToClipboard,
  DEFAULT_PUBLIC_WEB_URL,
  isSupabaseConfigured,
  normalizeRoomCodeInput,
  type OnlineRoomViewState,
  type RealtimeServiceConfig,
  type RoomTransportMode,
} from '../multiplayer';
import { CharacterAvatar } from './CharacterAvatar';

export interface MultiplayerLobbyModalProps {
  isOpen: boolean;
  playerName: string;
  config: GameConfig;
  onlineRoom: OnlineRoomViewState;
  realtimeConfig: RealtimeServiceConfig;
  initialInviteCode?: string | null;
  initialTransportHint?: RoomTransportMode | null;
  onClose: () => void;
  onUpdatePlayerName: (name: string) => void;
  onSaveRealtimeConfig: (cfg: RealtimeServiceConfig) => void;
  onCreateRoom: (mode: RoomTransportMode) => Promise<void>;
  onJoinRoom: (roomCode: string, mode: RoomTransportMode) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onUpdateRoomConfig: (cfg: GameConfig) => void;
  onSetSeatMode: (seatIndex: number, mode: 'empty' | 'ai') => void;
  onCycleSeatAi: (seatIndex: number) => void;
  onKickSeat: (seatIndex: number) => void;
  onSetGuestReady: (ready: boolean) => void;
  onStartOnlineMatch: () => void;
}

const LENGTH_LABELS: Record<GameLengthMode, { zh: string; en: string }> = {
  standard: { zh: '标准完整', en: 'Standard' },
  amigoTournament: { zh: 'AMIGO 10轮', en: 'AMIGO 10R' },
  special6: { zh: '精选 6 轮', en: 'Special 6' },
  first5: { zh: '前 5 轮', en: 'First 5' },
  first7: { zh: '前 7 轮', en: 'First 7' },
  custom: { zh: '自定义', en: 'Custom' },
};

const BID_VISIBILITY_LABELS: Record<BiddingVisibility, { zh: string; en: string }> = {
  open: { zh: '公开叫分', en: 'Open' },
  hidden: { zh: '隐藏同步', en: 'Hidden' },
  secret: { zh: '绝密轮末', en: 'Secret' },
};

const EVEN_BID_LABELS: Record<EvenBidRestriction, { zh: string; en: string }> = {
  none: { zh: '无限制', en: 'No Hook' },
  plusMinus1: { zh: '±1 禁平', en: '±1 Hook' },
  canadian: { zh: '加拿大规则', en: 'Canadian' },
};

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  isOpen,
  playerName,
  config,
  onlineRoom,
  realtimeConfig,
  initialInviteCode,
  initialTransportHint,
  onClose,
  onUpdatePlayerName,
  onSaveRealtimeConfig,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateRoomConfig,
  onSetSeatMode,
  onCycleSeatAi,
  onKickSeat,
  onSetGuestReady,
  onStartOnlineMatch,
}) => {
  const { lang, isEn } = useLanguage();
  const supabaseReady = isSupabaseConfigured(realtimeConfig);

  const [transportMode, setTransportMode] = useState<RoomTransportMode>(() =>
    initialTransportHint ?? (supabaseReady ? 'supabase' : 'local'),
  );
  const [joinInput, setJoinInput] = useState<string>(initialInviteCode ?? '');
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);
  const [showConfigDrawer, setShowConfigDrawer] = useState<boolean>(false);

  // Local editable config fields
  const [draftUrl, setDraftUrl] = useState(realtimeConfig.supabaseUrl);
  const [draftKey, setDraftKey] = useState(realtimeConfig.supabaseAnonKey);
  const [draftPublicUrl, setDraftPublicUrl] = useState(
    realtimeConfig.publicWebUrl || DEFAULT_PUBLIC_WEB_URL,
  );
  const [configSavedFlash, setConfigSavedFlash] = useState(false);

  useEffect(() => {
    setDraftUrl(realtimeConfig.supabaseUrl);
    setDraftKey(realtimeConfig.supabaseAnonKey);
    setDraftPublicUrl(realtimeConfig.publicWebUrl || DEFAULT_PUBLIC_WEB_URL);
  }, [realtimeConfig]);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinInput(initialInviteCode);
    }
  }, [initialInviteCode]);

  useEffect(() => {
    if (initialTransportHint) {
      setTransportMode(initialTransportHint);
    } else if (supabaseReady) {
      setTransportMode('supabase');
    }
  }, [initialTransportHint, supabaseReady]);

  const snapshot = onlineRoom.snapshot;
  const isHost = onlineRoom.role === 'host';
  const inviteUrl = useMemo(() => {
    if (!onlineRoom.roomCode) return '';
    return buildInviteUrl(onlineRoom.roomCode, onlineRoom.transportMode, realtimeConfig);
  }, [onlineRoom.roomCode, onlineRoom.transportMode, realtimeConfig]);

  if (!isOpen) return null;

  const activeConfig = snapshot?.config ?? config;
  const roundCount = buildRoundSchedule(activeConfig).length;
  const deckSize = getDeckSize(activeConfig);

  const handleCopy = async (kind: 'link' | 'code', text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey((prev) => (prev === kind ? null : prev)), 2000);
    }
  };

  const handleCreate = async () => {
    setLocalError(null);
    if (transportMode === 'supabase' && !supabaseReady) {
      setShowConfigDrawer(true);
      setLocalError(
        isEn
          ? 'Please enter your Supabase Project URL and Anon Key first, or switch to Local Multi-Tab mode.'
          : '请先填写 Supabase Project URL 与 Anon Key，或先切换到「本机多标签模式」试玩。',
      );
      return;
    }
    setBusyAction('create');
    try {
      await onCreateRoom(transportMode);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? localizeMultiplayerText(err.message, lang)
          : isEn ? 'Failed to create room.' : '创建房间失败',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoin = async () => {
    setLocalError(null);
    const code = normalizeRoomCodeInput(joinInput);
    if (code.length < 4) {
      setLocalError(
        isEn
          ? 'Please enter a valid 6-character room code or paste the full invite link.'
          : '请输入有效的 6 位房间码，或直接粘贴完整的邀请链接。',
      );
      return;
    }
    if (transportMode === 'supabase' && !supabaseReady) {
      setShowConfigDrawer(true);
      setLocalError(
        isEn
          ? 'Supabase Realtime is not configured yet. Expand settings below and save.'
          : '当前尚未配置 Supabase Realtime 连接参数，请先展开下方配置并保存。',
      );
      return;
    }
    setBusyAction('join');
    try {
      await onJoinRoom(code, transportMode);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? localizeMultiplayerText(err.message, lang)
          : isEn ? 'Failed to join room.' : '加入房间失败',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveConfig = () => {
    const nextCfg: RealtimeServiceConfig = {
      supabaseUrl: draftUrl.trim().replace(/\/+$/, ''),
      supabaseAnonKey: draftKey.trim(),
      publicWebUrl: draftPublicUrl.trim() || DEFAULT_PUBLIC_WEB_URL,
    };
    onSaveRealtimeConfig(nextCfg);
    setLocalError(null);
    if (isSupabaseConfigured(nextCfg)) {
      setTransportMode('supabase');
    }
    setConfigSavedFlash(true);
    window.setTimeout(() => setConfigSavedFlash(false), 1800);
  };

  const localSeat = snapshot?.seats.find((s) => s.playerId === onlineRoom.localPlayerId);
  const humanSeats = snapshot?.seats.filter((s) => s.kind === 'human') ?? [];
  const emptySeatCount = snapshot?.seats.filter((s) => s.kind === 'empty').length ?? 0;
  const readyHumanCount = humanSeats.filter((s) => s.ready).length;

  const displayedError =
    localError || localizeMultiplayerText(onlineRoom.errorMessage, lang);
  const displayedNotice = localizeMultiplayerText(onlineRoom.noticeMessage, lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Online Multiplayer Lobby' : '好友联机对战大厅'}
      onClick={() => {
        if (!onlineRoom.active || snapshot?.status === 'playing') {
          onClose();
        }
      }}
    >
      <div
        className="walnut-surface brass-frame flex max-h-[92vh] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl text-[#f4ecd8] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c99c4a]/45 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e2be76]/60 bg-[#17362b] text-[#fde68a]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#f5dfab]">
                {onlineRoom.active && onlineRoom.roomCode
                  ? isEn
                    ? `Online Room · ${onlineRoom.roomCode}`
                    : `联机房间 · ${onlineRoom.roomCode}`
                  : isEn
                    ? 'Online Multiplayer · Play With Friends'
                    : '好友共享对战 · 联机大厅'}
              </h2>
              <p className="text-[11px] text-[#cbb894]">
                {isEn
                  ? 'Web, Android & Desktop Cross-Play · ECDH End-to-End Encrypted Hands · Human + AI Mixed Tables'
                  : 'GitHub Pages 网页版与 Windows 桌面 .exe 互通 · ECDH 端到端加密防偷牌 · 支持真人 + AI 混排'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                onlineRoom.connectionStatus === 'connected'
                  ? 'border-emerald-400/65 bg-emerald-950/80 text-emerald-100'
                  : supabaseReady
                    ? 'border-sky-400/55 bg-sky-950/75 text-sky-100'
                    : 'border-amber-400/55 bg-amber-950/75 text-amber-100'
              }`}
            >
              {onlineRoom.connectionStatus === 'connected' || supabaseReady ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              <span>
                {onlineRoom.connectionStatus === 'connected'
                  ? onlineRoom.transportMode === 'supabase'
                    ? isEn ? 'Cloud Connected' : '云端通道已连接'
                    : isEn ? 'Local Tabs Connected' : '本机多标签已连接'
                  : supabaseReady
                    ? isEn ? 'Supabase Cloud Ready' : 'Supabase 云端就绪'
                    : isEn ? 'No Cloud · Local Ready' : '未配置云端 · 可用本机模式'}
              </span>
            </span>

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close multiplayer modal' : '关闭联机窗口'}
              className="rounded-lg border border-[#c99c4a]/40 bg-[#1a110b] p-1.5 text-[#cbb894] transition-colors hover:border-[#f5dfab] hover:text-[#fff3cf]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Error / Notice Banner */}
          {(displayedError || displayedNotice) && (
            <div
              className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                displayedError
                  ? 'border-rose-400/65 bg-rose-950/65 text-rose-100'
                  : 'border-sky-400/55 bg-sky-950/60 text-sky-100'
              }`}
            >
              <span>{displayedError || displayedNotice}</span>
            </div>
          )}

          {/* ==================== VIEW 1: NOT YET IN A ROOM ==================== */}
          {!onlineRoom.active || !snapshot ? (
            <>
              {/* Nickname + Transport Selector Row */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-[#c99c4a]/35 bg-[#12251f]/75 p-3">
                  <label className="block text-[11px] font-semibold text-[#cbb894]">
                    {isEn ? 'Your Display Name' : '我的联机昵称'}
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => onUpdatePlayerName(e.target.value)}
                    placeholder={isEn ? 'Name shown at the table' : '输入在牌桌显示的名称'}
                    className="mt-1.5 w-full rounded-lg border border-[#c99c4a]/45 bg-[#0c1a16] px-3 py-2 text-sm font-semibold text-[#faf3e2] outline-none focus:border-[#f5dfab]"
                  />
                </div>

                <div className="rounded-xl border border-[#c99c4a]/35 bg-[#12251f]/75 p-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#cbb894]">
                    <span>{isEn ? 'Transport Channel' : '联机传输通道'}</span>
                    <button
                      type="button"
                      onClick={() => setShowConfigDrawer((v) => !v)}
                      className="inline-flex items-center gap-1 text-[#f5dfab] underline-offset-2 hover:underline"
                    >
                      <Settings2 className="h-3 w-3" />
                      <span>
                        {showConfigDrawer
                          ? isEn ? 'Hide Settings' : '收起通道设置'
                          : isEn ? 'Configure Supabase' : '配置 Supabase'}
                      </span>
                    </button>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTransportMode('supabase')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                        transportMode === 'supabase'
                          ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                          : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Cloud Online' : '云端互通'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransportMode('local')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
                        transportMode === 'local'
                          ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                          : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Local Tabs' : '本机多标签'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Create vs Join Two-Column Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Create Room Card */}
                <section className="flex flex-col justify-between rounded-2xl border border-[#c99c4a]/45 bg-[#122620]/80 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Crown className="h-4 w-4 text-[#fde68a]" />
                      <h3 className="font-display text-base font-bold text-[#f5dfab]">
                        {isEn ? 'Create Room (Host)' : '创建好友房间（我是房主）'}
                      </h3>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#cbb894]">
                      {isEn
                        ? 'Uses your current lobby rules to create a 6-character code and instant web invite link — friends join right from any browser.'
                        : '沿用你当前大厅选好的规则开房，生成 6 位房间码与 GitHub Pages 邀请链接，好友无需下载客户端点开即进。'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-0.5 text-[#f5dfab]">
                        {isEn ? `${config.playerCount} Players` : `${config.playerCount} 人桌`}
                      </span>
                      <span className="rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-0.5 text-[#f5dfab]">
                        {LENGTH_LABELS[config.lengthMode][lang]} · {isEn ? `${roundCount}R` : `${roundCount} 轮`}
                      </span>
                      <span className="rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-0.5 text-[#f5dfab]">
                        {BID_VISIBILITY_LABELS[config.biddingVisibility][lang]}
                      </span>
                      <span className="rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-0.5 text-[#f5dfab]">
                        {config.enableAnniversaryCards
                          ? isEn ? `25th (${deckSize} cards)` : `25周年 (${deckSize}张)`
                          : isEn ? 'Classic 60' : '经典 60 张'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-primary-cta="true"
                    disabled={busyAction !== null}
                    onClick={() => void handleCreate()}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#fff0be] px-4 py-2.5 font-display text-sm font-bold text-[#1a1109] shadow-lg transition-transform hover:brightness-105 active:scale-[0.98] disabled:opacity-60"
                    style={{
                      background:
                        'linear-gradient(180deg, #f8e5b4 0%, #dca94c 55%, #b38028 100%)',
                    }}
                  >
                    {busyAction === 'create' ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>
                      {busyAction === 'create'
                        ? isEn ? 'Creating room…' : '正在创建房间…'
                        : isEn ? 'Create Room & Invite Link' : '创建房间并生成邀请链接'}
                    </span>
                  </button>
                </section>

                {/* Join Room Card */}
                <section className="flex flex-col justify-between rounded-2xl border border-[#c99c4a]/45 bg-[#122620]/80 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-[#93c5fd]" />
                      <h3 className="font-display text-base font-bold text-[#f5dfab]">
                        {isEn ? 'Join by Code / Invite Link' : '输入房间码 / 链接加入'}
                      </h3>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#cbb894]">
                      {isEn
                        ? "Enter the host's 6-character code or paste the full invite URL. Accidentally refreshed? Rejoining restores your exact seat and hand."
                        : '输入房主发来的 6 位房间码，或直接粘贴整条邀请链接。若中途手滑刷新，再次加入将自动恢复你的原座位与手牌。'}
                    </p>

                    <div className="mt-3">
                      <input
                        type="text"
                        value={joinInput}
                        onChange={(e) => setJoinInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            void handleJoin();
                          }
                        }}
                        placeholder={
                          isEn
                            ? 'e.g. K7M9P2 or paste invite link'
                            : '如 K7M9P2 或直接粘贴邀请链接'
                        }
                        className="w-full rounded-lg border border-[#c99c4a]/50 bg-[#0c1a16] px-3 py-2.5 font-mono-num text-sm font-bold tracking-widest text-[#faf3e2] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-[#8f8064] outline-none focus:border-[#f5dfab]"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null || !joinInput.trim()}
                    onClick={() => void handleJoin()}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#c99c4a]/75 bg-[#1c3d32] px-4 py-2.5 font-display text-sm font-bold text-[#fff4d4] shadow-md transition-colors hover:border-[#f5dfab] hover:bg-[#245243] disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {busyAction === 'join' ? (
                      <RefreshCw className="h-4 w-4 animate-spin" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                    <span>
                      {busyAction === 'join'
                        ? isEn ? 'Connecting to host…' : '正在连接房主…'
                        : isEn ? "Join Friend's Table" : '加入好友牌桌'}
                    </span>
                  </button>
                </section>
              </div>

              {/* Collapsible Supabase Realtime Configurator */}
              {(showConfigDrawer || (transportMode === 'supabase' && !supabaseReady)) && (
                <section className="rounded-2xl border border-[#c99c4a]/45 bg-[#0f1f1a]/85 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#e2be76]" />
                      <h4 className="font-display text-sm font-bold text-[#f5dfab]">
                        {isEn
                          ? 'Supabase Realtime Zero-Server Config'
                          : 'Supabase Realtime 零后端通道配置'}
                      </h4>
                    </div>
                    <span className="text-[11px] text-[#b9a682]">
                      {isEn
                        ? 'Broadcast + Presence only — no DB tables or backend server required'
                        : '仅使用 Broadcast + Presence 实时广播，无需建表、无需后端 IP'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#cbb894]">
                        Supabase Project URL
                      </label>
                      <input
                        type="url"
                        value={draftUrl}
                        onChange={(e) => setDraftUrl(e.target.value)}
                        placeholder="https://your-project.supabase.co"
                        className="mt-1 w-full rounded-lg border border-[#c99c4a]/40 bg-[#091511] px-2.5 py-1.5 font-mono-num text-xs text-[#faf3e2] outline-none focus:border-[#f5dfab]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#cbb894]">
                        Supabase Anon / Publishable Key
                      </label>
                      <input
                        type="text"
                        value={draftKey}
                        onChange={(e) => setDraftKey(e.target.value)}
                        placeholder={isEn ? 'eyJhbGciOi... or sb_publishable_...' : 'eyJhbGciOi... 或 sb_publishable_...'}
                        className="mt-1 w-full rounded-lg border border-[#c99c4a]/40 bg-[#091511] px-2.5 py-1.5 font-mono-num text-xs text-[#faf3e2] outline-none focus:border-[#f5dfab]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#cbb894]">
                      {isEn
                        ? 'Public Invite Base URL (used when desktop/APK copies invite links)'
                        : '公开邀请链接基准地址（桌面 .exe 复制邀请链接时指向的 GitHub Pages 地址）'}
                    </label>
                    <input
                      type="url"
                      value={draftPublicUrl}
                      onChange={(e) => setDraftPublicUrl(e.target.value)}
                      placeholder={DEFAULT_PUBLIC_WEB_URL}
                      className="mt-1 w-full rounded-lg border border-[#c99c4a]/40 bg-[#091511] px-2.5 py-1.5 font-mono-num text-xs text-[#faf3e2] outline-none focus:border-[#f5dfab]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[#a99878]">
                      {isEn ? (
                        <>
                          Tip: Configure <code>VITE_SUPABASE_URL</code> &amp; <code>VITE_SUPABASE_ANON_KEY</code> in GitHub Actions Variables so friends connect with zero setup.
                        </>
                      ) : (
                        <>
                          提示：也可在 GitHub 仓库 Variables/Secrets 中写入 <code>VITE_SUPABASE_URL</code> 与 <code>VITE_SUPABASE_ANON_KEY</code>，部署后所有好友零配置直连。
                        </>
                      )}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSaveConfig}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2be76]/70 bg-[#2e2010] px-3.5 py-1.5 text-xs font-bold text-[#fff4d4] hover:bg-[#3f2c16]"
                      >
                        {configSavedFlash ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            <span>{isEn ? 'Saved Locally' : '已保存到本机'}</span>
                          </>
                        ) : (
                          <span>{isEn ? 'Save Config' : '保存通道配置'}</span>
                        )}
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* Privacy & Security Footer Callout */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c99c4a]/25 bg-[#10211c]/65 px-3.5 py-2 text-[11px] text-[#cbb894]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  <span>
                    {isEn
                      ? 'Per-peer WebCrypto ECDH + AES-GCM-256 encryption protects every hand state — zero peeking even on shared broadcast channels.'
                      : '每局自动协商 WebCrypto ECDH + AES-GCM 会话密钥，手牌按座位独立加密下发，抓包亦无法偷看他人底牌。'}
                  </span>
                </span>
              </div>
            </>
          ) : (
            /* ==================== VIEW 2: WAITING ROOM SALON ==================== */
            <>
              {/* Room Code & Invite Link Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e2be76]/55 bg-[#122620]/85 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b9a682]">
                      {isEn ? 'Room Code' : '房间邀请码'}
                    </div>
                    <div className="font-mono-num text-2xl font-extrabold tracking-[0.18em] text-[#fde68a]">
                      {snapshot.roomCode}
                    </div>
                  </div>
                  <div className="hidden h-8 w-px bg-[#c99c4a]/35 sm:block" />
                  <div className="max-w-[340px]">
                    <div className="text-[10px] font-semibold text-[#b9a682]">
                      {snapshot.transportMode === 'local'
                        ? isEn
                          ? 'Local Multi-Tab Link (open in another tab of this browser)'
                          : '本机多标签测试链接（同浏览器新开标签粘贴即可加入）'
                        : isEn
                          ? 'Friend Invite Link (share via chat — instant browser join)'
                          : '好友邀请链接（发微信/QQ，浏览器打开免下载直连）'}
                    </div>
                    <div className="truncate font-mono-num text-xs text-[#e8dcbf]" title={inviteUrl}>
                      {inviteUrl}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy('link', inviteUrl)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2be76]/75 bg-[#2c1f10] px-3 py-1.5 text-xs font-bold text-[#fff4d4] transition-colors hover:bg-[#3e2b15]"
                  >
                    {copiedKey === 'link' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                        <span>{isEn ? 'Link Copied' : '已复制链接'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Copy Invite Link' : '复制邀请链接'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopy('code', snapshot.roomCode)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/45 bg-[#1a110b] px-2.5 py-1.5 text-xs font-semibold text-[#e6d7b6] hover:border-[#f5dfab]"
                  >
                    {copiedKey === 'code' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>
                      {copiedKey === 'code'
                        ? isEn ? 'Copied' : '已复制'
                        : isEn ? 'Copy Code' : '仅复制码'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Seats Roster Grid */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-[#f5dfab]">
                      {isEn
                        ? `Table Seats (${humanSeats.length} Human / ${snapshot.seats.length}-Player Table)`
                        : `牌桌席位（${humanSeats.length} 位真人 / ${snapshot.seats.length} 人桌）`}
                    </h3>
                    {emptySeatCount > 0 && (
                      <span className="text-[11px] text-[#cbb894]">
                        {isEn
                          ? `· ${emptySeatCount} open seat(s) auto-filled with AI on start`
                          : `· 开局时剩余 ${emptySeatCount} 个空位将自动由 AI 补齐`}
                      </span>
                    )}
                  </div>

                  {isHost && snapshot.status === 'waiting' && (
                    <div className="flex items-center gap-1 text-xs">
                      <span className="mr-1 text-[11px] text-[#cbb894]">
                        {isEn ? 'Seats:' : '人数：'}
                      </span>
                      {([3, 4, 5, 6] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() =>
                            onUpdateRoomConfig({ ...snapshot.config, playerCount: cnt })
                          }
                          className={`rounded-md border px-2 py-0.5 font-mono-num text-xs font-bold transition-colors ${
                            snapshot.config.playerCount === cnt
                              ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                              : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                          }`}
                        >
                          {isEn ? `${cnt}P` : `${cnt}人`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={
                    snapshot.seats.length === 4
                      ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
                      : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3'
                  }
                >
                  {snapshot.seats.map((seat) => {
                    const isSelf = seat.playerId === onlineRoom.localPlayerId;
                    const persona = seat.personaId ? AI_PERSONAS[seat.personaId] : undefined;
                    const personaLoc = persona ? getPersonaLocalized(persona, lang) : null;
                    const seatLabel =
                      seat.kind === 'ai' && personaLoc
                        ? personaLoc.name
                        : localizeSeatName(seat.name, lang);
                    return (
                      <div
                        key={seat.seatIndex}
                        className={`flex flex-col justify-between rounded-xl border p-3 transition-colors ${
                          seat.kind === 'human'
                            ? isSelf
                              ? 'border-[#f5dfab]/80 bg-[#251b0e]/90'
                              : 'border-emerald-400/50 bg-[#102921]/90'
                            : seat.kind === 'ai'
                              ? 'border-[#c99c4a]/45 bg-[#152420]/85'
                              : 'border-dashed border-[#c99c4a]/35 bg-[#0e1b17]/65'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <CharacterAvatar
                            avatarKey={
                              seat.kind === 'ai' ? (seat.personaId ?? 'luna') : 'player'
                            }
                            name={seatLabel}
                            accentColor={seat.accentColor}
                            size="sm"
                            isActive={seat.kind === 'human' && seat.ready}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-[#faf3e2]">
                                {seatLabel}
                              </span>
                              {seat.isHost && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#4c3210] px-1.5 py-0.5 text-[10px] font-bold text-[#fde68a]">
                                  <Crown className="h-2.5 w-2.5" />
                                  {isEn ? 'Host' : '房主'}
                                </span>
                              )}
                              {isSelf && !seat.isHost && (
                                <span className="rounded bg-[#2a1d14] px-1.5 py-0.5 text-[10px] font-bold text-[#f5dfab]">
                                  {isEn ? 'You' : '你'}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#cbb894]">
                              {seat.kind === 'human' ? (
                                <>
                                  <span
                                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                                      seat.connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                                    }`}
                                  />
                                  <span>
                                    {!seat.connected
                                      ? isEn ? 'Reconnecting' : '离线重连中'
                                      : seat.ready
                                        ? isEn ? 'Ready' : '已准备就绪'
                                        : isEn ? 'Waiting…' : '等待准备…'}
                                  </span>
                                </>
                              ) : seat.kind === 'ai' ? (
                                <>
                                  <Bot className="h-3 w-3 text-[#e2be76]" />
                                  <span className="truncate">
                                    {isEn
                                      ? `AI Seat · ${personaLoc?.difficultyLabel ?? 'Strategy'}`
                                      : `AI 补位 · ${personaLoc?.difficultyLabel ?? '策略'}`}
                                  </span>
                                </>
                              ) : (
                                <span>
                                  {isEn
                                    ? `Seat #${seat.seatIndex + 1} · Open for friend`
                                    : `座位 #${seat.seatIndex + 1} · 空位可加入`}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Host Seat Controls */}
                        {isHost && snapshot.status === 'waiting' && seat.seatIndex > 0 && (
                          <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-[#c99c4a]/20 pt-2">
                            {seat.kind === 'human' ? (
                              <button
                                type="button"
                                onClick={() => onKickSeat(seat.seatIndex)}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-950/60 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-900"
                              >
                                <UserMinus className="h-3 w-3" />
                                <span>{isEn ? 'Remove' : '请离'}</span>
                              </button>
                            ) : seat.kind === 'ai' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onCycleSeatAi(seat.seatIndex)}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/45 bg-[#1e150e] px-2 py-0.5 text-[11px] font-semibold text-[#f5dfab] hover:border-[#f5dfab]"
                                >
                                  <RefreshCw className="h-3 w-3" />
                                  <span>{isEn ? 'Swap AI' : '换 AI'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSetSeatMode(seat.seatIndex, 'empty')}
                                  className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/35 bg-[#122620] px-2 py-0.5 text-[11px] text-[#cbb894] hover:text-[#faf3e2]"
                                >
                                  <span>{isEn ? 'Open Seat' : '留空等好友'}</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSetSeatMode(seat.seatIndex, 'ai')}
                                className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/45 bg-[#1e150e] px-2 py-0.5 text-[11px] font-semibold text-[#f5dfab] hover:border-[#f5dfab]"
                              >
                                <Bot className="h-3 w-3" />
                                <span>{isEn ? 'Assign AI' : '指定 AI 补位'}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Live Rules Strip (Editable by Host, Read-Only for Guests) */}
              <div className="rounded-xl border border-[#c99c4a]/35 bg-[#10221c]/80 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-[#f5dfab]">
                    {isEn
                      ? `Match Rules: ${snapshot.config.playerCount}P · ${LENGTH_LABELS[snapshot.config.lengthMode].en} (${roundCount}R) · ${deckSize} cards`
                      : `本局规则摘要：${snapshot.config.playerCount}人 · ${LENGTH_LABELS[snapshot.config.lengthMode].zh} (${roundCount}轮) · ${deckSize}张牌`}
                  </span>
                  {!isHost && (
                    <span className="text-[11px] text-[#b9a682]">
                      {isEn ? 'Synced live by host' : '由房主实时同步配置'}
                    </span>
                  )}
                </div>

                {isHost && snapshot.status === 'waiting' ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {/* Length mode */}
                    <select
                      aria-label={isEn ? 'Online match length' : '联机局数模式'}
                      value={snapshot.config.lengthMode}
                      onChange={(e) =>
                        onUpdateRoomConfig({
                          ...snapshot.config,
                          lengthMode: e.target.value as GameLengthMode,
                        })
                      }
                      className="rounded-lg border border-[#c99c4a]/45 bg-[#18110b] px-2.5 py-1 text-xs font-semibold text-[#f5dfab] outline-none"
                    >
                      {(['standard', 'amigoTournament', 'special6', 'first5', 'first7'] as const).map(
                        (m) => (
                          <option key={m} value={m}>
                            {LENGTH_LABELS[m][lang]}
                          </option>
                        ),
                      )}
                    </select>

                    {/* Bidding visibility */}
                    <select
                      aria-label={isEn ? 'Online bidding visibility' : '联机叫分模式'}
                      value={snapshot.config.biddingVisibility}
                      onChange={(e) =>
                        onUpdateRoomConfig({
                          ...snapshot.config,
                          biddingVisibility: e.target.value as BiddingVisibility,
                        })
                      }
                      className="rounded-lg border border-[#c99c4a]/45 bg-[#18110b] px-2.5 py-1 text-xs font-semibold text-[#f5dfab] outline-none"
                    >
                      {(['open', 'hidden', 'secret'] as const).map((v) => (
                        <option key={v} value={v}>
                          {BID_VISIBILITY_LABELS[v][lang]}
                        </option>
                      ))}
                    </select>

                    {/* Even-bid restriction */}
                    <select
                      aria-label={isEn ? 'Online bid restriction' : '联机禁平规则'}
                      value={snapshot.config.evenBidRestriction}
                      onChange={(e) =>
                        onUpdateRoomConfig({
                          ...snapshot.config,
                          evenBidRestriction: e.target.value as EvenBidRestriction,
                        })
                      }
                      className="rounded-lg border border-[#c99c4a]/45 bg-[#18110b] px-2.5 py-1 text-xs font-semibold text-[#f5dfab] outline-none"
                    >
                      {(['none', 'plusMinus1', 'canadian'] as const).map((r) => (
                        <option key={r} value={r}>
                          {EVEN_BID_LABELS[r][lang]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoomConfig({
                          ...snapshot.config,
                          foresightRound1: !snapshot.config.foresightRound1,
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        snapshot.config.foresightRound1
                          ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                          : 'border-[#c99c4a]/35 bg-[#18110b] text-[#cbb894]'
                      }`}
                    >
                      {isEn
                        ? `Foresight R1 ${snapshot.config.foresightRound1 ? 'On' : 'Off'}`
                        : `预见首轮 ${snapshot.config.foresightRound1 ? '开' : '关'}`}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoomConfig({
                          ...snapshot.config,
                          enableAnniversaryCards: !snapshot.config.enableAnniversaryCards,
                          enabledSpecialCards: [...ALL_SPECIAL_CARDS],
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        snapshot.config.enableAnniversaryCards
                          ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                          : 'border-[#c99c4a]/35 bg-[#18110b] text-[#cbb894]'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>
                        {isEn
                          ? `25th Specials ${snapshot.config.enableAnniversaryCards ? 'On' : 'Off'}`
                          : `25周年特殊牌 ${snapshot.config.enableAnniversaryCards ? '开' : '关'}`}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md border border-[#c99c4a]/35 bg-[#18110b] px-2 py-0.5 text-[#f5dfab]">
                      {BID_VISIBILITY_LABELS[snapshot.config.biddingVisibility][lang]}
                    </span>
                    <span className="rounded-md border border-[#c99c4a]/35 bg-[#18110b] px-2 py-0.5 text-[#f5dfab]">
                      {EVEN_BID_LABELS[snapshot.config.evenBidRestriction][lang]}
                    </span>
                    {snapshot.config.foresightRound1 && (
                      <span className="rounded-md border border-[#e2be76]/60 bg-[#362611] px-2 py-0.5 text-[#fff4d4]">
                        {isEn ? 'Foresight R1' : '预见首轮'}
                      </span>
                    )}
                    {snapshot.config.enableAnniversaryCards && (
                      <span className="rounded-md border border-[#e2be76]/60 bg-[#362611] px-2 py-0.5 text-[#fff4d4]">
                        {isEn ? '25th 7 Specials' : '25周年 7 特殊牌'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Action Bar (When inside room) */}
        {onlineRoom.active && snapshot && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#c99c4a]/45 px-5 py-3">
            <button
              type="button"
              onClick={() => void onLeaveRoom()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-950/60 px-4 py-2 text-xs font-bold text-rose-100 transition-colors hover:bg-rose-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>
                {isHost
                  ? isEn ? 'Close Room' : '解散房间'
                  : isEn ? 'Leave Room' : '退出房间'}
              </span>
            </button>

            {snapshot.status === 'waiting' && (
              isHost ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs text-[#cbb894]">
                    {isEn
                      ? `Humans ready ${readyHumanCount}/${humanSeats.length}`
                      : `真人已准备 ${readyHumanCount}/${humanSeats.length}`}
                  </span>
                  <button
                    type="button"
                    data-primary-cta="true"
                    onClick={onStartOnlineMatch}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#fff0be] px-6 py-2.5 font-display text-sm font-bold text-[#1a1109] shadow-lg transition-transform hover:brightness-105 active:scale-[0.98]"
                    style={{
                      background:
                        'linear-gradient(180deg, #f8e5b4 0%, #dca94c 55%, #b38028 100%)',
                    }}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>
                      {emptySeatCount > 0
                        ? isEn ? 'Fill AI & Start Match' : '补齐 AI 并立即开局'
                        : isEn ? 'Deal & Start Match' : '全员发牌开局'}
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-primary-cta="true"
                  onClick={() => onSetGuestReady(!localSeat?.ready)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-6 py-2.5 font-display text-sm font-bold shadow-lg transition-all ${
                    localSeat?.ready
                      ? 'border-emerald-400/75 bg-emerald-950/90 text-emerald-100 hover:bg-emerald-900'
                      : 'border-[#fff0be] text-[#1a1109] hover:brightness-105'
                  }`}
                  style={
                    localSeat?.ready
                      ? undefined
                      : {
                          background:
                            'linear-gradient(180deg, #f8e5b4 0%, #dca94c 55%, #b38028 100%)',
                        }
                  }
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {localSeat?.ready
                      ? isEn ? 'Ready (Click to Cancel)' : '已准备（点击取消）'
                      : isEn ? 'Ready Up' : '点击准备就绪'}
                  </span>
                </button>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
};
