import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronDown,
  Copy,
  Crown,
  EyeOff,
  Flame,
  Gauge,
  History,
  Languages,
  Layers,
  LayoutGrid,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { isForesightRoundActive } from '../engine/gameReducer';
import {
  getForbiddenBid,
  getLegalBids,
  getLegalCards,
} from '../engine/rules';
import { getSortedStandings } from '../engine/scoring';
import {
  AI_PERSONAS_EN,
  getIllegalCardReason,
  getPlayerDisplayName,
  getQuickChatPresets,
  getSuitName,
  useLanguage,
} from '../i18n';
import {
  SUIT_META,
  type AiPersonaId,
  type Card,
  type GameConfig,
  type GameState,
  type Player,
  type UiTheme,
} from '../engine/types';
import {
  copyTextToClipboard,
  type RoomConnectionStatus,
  type RoomSeat,
} from '../multiplayer';
import { BiddingOverlay } from './BiddingOverlay';
import { CharacterAvatar } from './CharacterAvatar';
import { PlayerHand } from './PlayerHand';
import { PlayerSeat } from './PlayerSeat';
import { PlayingCard } from './PlayingCard';
import { SidePanel, type SidePanelTab } from './SidePanel';
import { NoTrumpCrest, SpecialCrest, SuitCrest } from './SuitCrest';
import { TrickArea } from './TrickArea';

export interface OnlineTableContext {
  roomCode: string;
  inviteUrl: string;
  connectionStatus: RoomConnectionStatus;
  isHost: boolean;
  seats: readonly RoomSeat[];
  onToggleAiTakeover: (playerId: string) => void;
  onSendQuickChat: (text: string) => void;
  onOpenRoomModal: () => void;
}

export interface GameTableProps {
  state: GameState;
  humanId?: string;
  uiTheme: UiTheme;
  personaLabels?: Partial<Record<AiPersonaId, string>>;
  selectedCardId?: string | null;
  soundEnabled: boolean;
  onlineContext?: OnlineTableContext | null;
  onCardClick: (card: Card) => void;
  onSubmitBid: (bid: number) => void;
  onCardHover?: () => void;
  onBackToLobby: () => void;
  onOpenTruthPad: () => void;
  onOpenCardGallery: () => void;
  onOpenRulesCodex: () => void;
  onToggleUiTheme: () => void;
  onToggleLanguage: () => void;
  onToggleCardStyle: () => void;
  onCycleAiSpeed: () => void;
  onToggleAiThoughts: () => void;
  onToggleSound: () => void;
  children?: React.ReactNode;
}

interface SeatSlot {
  xPct: number;
  yPct: number;
  align: 'left' | 'center' | 'right';
}

const DEFAULT_PERSONA_LABELS: Record<AiPersonaId, string> = {
  viktor: '大宗师 · 算牌大师',
  camilla: '赤焰领主 · 激进主攻',
  elene: '银叶策士 · 零墩专家',
  merlin: '秘仪学者 · 控盘大师',
  felix: '紫羽诡术师 · 混沌奇袭',
  luna: '星辉学徒 · 亲和游侠',
};

const LENGTH_MODE_BADGE: Record<GameConfig['lengthMode'], string> = {
  standard: '标准全轮',
  amigoTournament: 'AMIGO 锦标赛',
  special6: '精选 6 轮',
  first5: '快局 5 轮',
  first7: '进阶 7 轮',
  custom: '自定义局',
};

const LENGTH_MODE_BADGE_EN: Record<GameConfig['lengthMode'], string> = {
  standard: 'Standard',
  amigoTournament: 'AMIGO 10R',
  special6: 'Special 6',
  first5: 'First 5',
  first7: 'First 7',
  custom: 'Custom',
};

const AI_SPEED_LABEL: Record<GameConfig['aiSpeed'], string> = {
  fast: '快',
  normal: '中',
  thoughtful: '慢',
};

const AI_SPEED_LABEL_EN: Record<GameConfig['aiSpeed'], string> = {
  fast: 'Fast',
  normal: 'Mid',
  thoughtful: 'Slow',
};

function getOpponentSlots(playerCount: number): SeatSlot[] {
  switch (playerCount) {
    case 3:
      return [
        { xPct: 22, yPct: 14, align: 'left' },
        { xPct: 78, yPct: 14, align: 'right' },
      ];
    case 4:
      return [
        { xPct: 12, yPct: 51, align: 'left' },
        { xPct: 50, yPct: 10, align: 'center' },
        { xPct: 88, yPct: 51, align: 'right' },
      ];
    case 5:
      return [
        { xPct: 11, yPct: 52, align: 'left' },
        { xPct: 28, yPct: 11, align: 'left' },
        { xPct: 72, yPct: 11, align: 'right' },
        { xPct: 89, yPct: 52, align: 'right' },
      ];
    default:
      // 6 players (5 opponents)
      return [
        { xPct: 10, yPct: 54, align: 'left' },
        { xPct: 20, yPct: 13, align: 'left' },
        { xPct: 50, yPct: 8, align: 'center' },
        { xPct: 80, yPct: 13, align: 'right' },
        { xPct: 90, yPct: 54, align: 'right' },
      ];
  }
}

function getHumanRank(players: readonly Player[], humanId: string): number {
  const standings = getSortedStandings(players);
  const idx = standings.findIndex((p) => p.id === humanId);
  if (idx === -1) return players.length;
  const targetScore = standings[idx].score;
  let rank = 1;
  for (let i = 0; i < idx; i += 1) {
    if (standings[i].score > targetScore) {
      rank = i + 2;
    }
  }
  return rank;
}

export const GameTable: React.FC<GameTableProps> = ({
  state,
  humanId: humanIdProp,
  uiTheme,
  personaLabels,
  selectedCardId = null,
  soundEnabled,
  onlineContext = null,
  onCardClick,
  onSubmitBid,
  onCardHover,
  onBackToLobby,
  onOpenTruthPad,
  onOpenCardGallery,
  onOpenRulesCodex,
  onToggleUiTheme,
  onToggleLanguage,
  onToggleCardStyle,
  onCycleAiSpeed,
  onToggleAiThoughts,
  onToggleSound,
  children,
}) => {
  const { lang, isEn } = useLanguage();
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [copiedRoomInvite, setCopiedRoomInvite] = useState(false);
  const [sidePanelOpen, setSidePanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : false,
  );
  const [viewportCompact, setViewportCompact] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth < 1200 || window.innerHeight < 760
      : false,
  );
  const [phoneLandscape, setPhoneLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerHeight < 560 : false,
  );
  const [isPortraitPhone, setIsPortraitPhone] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth < 680 && window.innerHeight > window.innerWidth
      : false,
  );
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [trumpPreviewOpen, setTrumpPreviewOpen] = useState<boolean>(false);

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewportCompact(w < 1200 || h < 760);
      setPhoneLandscape(h < 560);
      const nextPortrait = w < 680 && h > w;
      setIsPortraitPhone(nextPortrait);
      if (!nextPortrait) {
        setMoreMenuOpen(false);
        setTrumpPreviewOpen(false);
      }
      if (w < 1280) {
        setSidePanelOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!moreMenuOpen && !trumpPreviewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setTrumpPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreMenuOpen, trumpPreviewOpen]);
  const [requestedSideTab, setRequestedSideTab] = useState<{
    tab: SidePanelTab;
    nonce: number;
  } | null>(null);
  const [confirmLobbyOpen, setConfirmLobbyOpen] = useState(false);

  const humanPlayer = useMemo(() => {
    if (humanIdProp) {
      const found = state.players.find((p) => p.id === humanIdProp);
      if (found) return found;
    }
    return state.players.find((p) => p.isHuman) ?? state.players[0];
  }, [state.players, humanIdProp]);

  const humanId = humanPlayer.id;
  const humanIndex = Math.max(
    0,
    state.players.findIndex((p) => p.id === humanId),
  );
  const playerCount = state.players.length;
  const compactSeats = playerCount >= 5 || viewportCompact;

  // Ordered opponents clockwise starting from human's left neighbor
  const orderedOpponents = useMemo(() => {
    const slots = getOpponentSlots(playerCount);
    const list: Array<{ player: Player; slot: SeatSlot }> = [];
    for (let offset = 1; offset < playerCount; offset += 1) {
      const p = state.players[(humanIndex + offset) % playerCount];
      const slot = slots[offset - 1] ?? { xPct: 50, yPct: 12, align: 'center' };
      list.push({ player: p, slot });
    }
    return list;
  }, [state.players, humanIndex, playerCount]);

  // Unified seatPositions map passed to TrickArea for directional card flight
  const seatPositions = useMemo(() => {
    const map: Record<string, { xPct: number; yPct: number }> = {
      [humanId]: { xPct: 50, yPct: 92 },
    };
    for (const { player, slot } of orderedOpponents) {
      map[player.id] = { xPct: slot.xPct, yPct: slot.yPct };
    }
    return map;
  }, [humanId, orderedOpponents]);

  // Determine whose turn it is for active avatar ring & toolbar phase status
  const activePlayerId = useMemo<string | null>(() => {
    switch (state.phase) {
      case 'werewolf_trump':
        return state.werewolfHolderId;
      case 'dealer_trump':
        return state.players[state.dealerIndex]?.id ?? null;
      case 'bidding':
        if (state.config.biddingVisibility === 'open') {
          return state.biddingOrder[state.currentBidderIndex] ?? null;
        }
        return null;
      case 'playing':
        return state.players[state.currentTurnIndex]?.id ?? null;
      case 'cloud_adjust':
        return state.pendingCloudAdjust?.winnerId ?? null;
      default:
        return null;
    }
  }, [state]);

  // Human turn & interactive flags
  const isHumanTurnToBid = useMemo(() => {
    if (state.phase !== 'bidding') return false;
    if (humanId in state.bidsSubmitted) return false;
    if (state.config.biddingVisibility === 'open') {
      return state.biddingOrder[state.currentBidderIndex] === humanId;
    }
    return true;
  }, [state, humanId]);

  const isHumanTurnToPlay =
    state.phase === 'playing' &&
    state.players[state.currentTurnIndex]?.id === humanId;

  const isJugglerPassPending = Boolean(
    state.phase === 'juggler_pass' &&
      state.pendingJugglerPass?.pendingPlayerIds.includes(humanId),
  );

  // Legal bids & forbidden bid for BiddingOverlay
  const legalBids = useMemo(
    () => (isHumanTurnToBid ? getLegalBids(state, humanId) : []),
    [isHumanTurnToBid, state, humanId],
  );
  const forbiddenBid = useMemo(
    () => (isHumanTurnToBid ? getForbiddenBid(state, humanId) : null),
    [isHumanTurnToBid, state, humanId],
  );

  // Legal cards & per-card illegal reasons for PlayerHand
  const { legalCardIds, illegalReasons } = useMemo(() => {
    if (!isHumanTurnToPlay) {
      return {
        legalCardIds: new Set<string>(),
        illegalReasons: {} as Record<string, string | null>,
      };
    }
    const legal = getLegalCards(
      humanPlayer.hand,
      state.currentTrick,
      state.config,
    );
    const idSet = new Set(legal.map((c) => c.id));
    const reasons: Record<string, string | null> = {};
    for (const card of humanPlayer.hand) {
      reasons[card.id] = idSet.has(card.id)
        ? null
        : getIllegalCardReason(
            card,
            humanPlayer.hand,
            state.currentTrick,
            state.config,
            lang,
          );
    }
    return { legalCardIds: idSet, illegalReasons: reasons };
  }, [isHumanTurnToPlay, humanPlayer.hand, state.currentTrick, state.config, lang]);

  const foresightActive = isForesightRoundActive(state);
  const trickWinnerId =
    state.phase === 'trick_resolve' &&
    state.lastCompletedTrick &&
    !state.lastCompletedTrick.wasBombed
      ? state.lastCompletedTrick.winnerId
      : null;

  const humanRank = useMemo(
    () => getHumanRank(state.players, humanId),
    [state.players, humanId],
  );

  // Keyboard shortcuts: Tab -> Truth Pad, L -> Toggle SidePanel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if (isEditable) return;

      if (e.key === 'Tab') {
        e.preventDefault();
        onOpenTruthPad();
        return;
      }
      if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        setSidePanelOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenTruthPad]);

  const handleToggleLastTrick = useCallback(() => {
    setSidePanelOpen(true);
    setRequestedSideTab({ tab: 'lastTrick', nonce: Date.now() });
  }, []);

  const handleBackClick = useCallback(() => {
    if (state.phase === 'game_over' || state.phase === 'lobby') {
      onBackToLobby();
    } else {
      setConfirmLobbyOpen(true);
    }
  }, [state.phase, onBackToLobby]);

  // Match variant badges for top walnut toolbar
  const variantBadges = useMemo(() => {
    const badges: string[] = [];
    if (state.config.lengthMode !== 'standard') {
      badges.push(
        isEn
          ? LENGTH_MODE_BADGE_EN[state.config.lengthMode]
          : LENGTH_MODE_BADGE[state.config.lengthMode],
      );
    }
    if (state.config.evenBidRestriction === 'plusMinus1') {
      badges.push(isEn ? '±1 Hook' : '±1 禁平');
    } else if (state.config.evenBidRestriction === 'canadian') {
      badges.push(isEn ? 'Canadian' : '加拿大规则');
    }
    if (state.config.biddingVisibility === 'hidden') {
      badges.push(isEn ? 'Hidden Bids' : '隐藏叫分');
    } else if (state.config.biddingVisibility === 'secret') {
      badges.push(isEn ? 'Secret Bids' : '绝密叫分');
    }
    if (state.config.foresightRound1) {
      badges.push(isEn ? 'Foresight R1' : '预见首轮');
    }
    if (state.config.enableAnniversaryCards) {
      badges.push(isEn ? '25th Specials' : '25周年扩展');
    }
    if (badges.length === 0) {
      badges.push(isEn ? LENGTH_MODE_BADGE_EN.standard : LENGTH_MODE_BADGE.standard);
    }
    return badges;
  }, [state.config, isEn]);

  // Top toolbar center phase prompt
  const phaseStatus = useMemo<{ text: string; highlight: boolean }>(() => {
    const playerById = (id: string | null) =>
      id ? state.players.find((p) => p.id === id) : undefined;
    const pname = (p: Player | undefined, fallback: string) =>
      p ? getPlayerDisplayName(p, lang) : fallback;

    switch (state.phase) {
      case 'werewolf_trump': {
        const ww = playerById(state.werewolfHolderId);
        return ww?.id === humanId
          ? {
              text: isEn
                ? 'Werewolf drawn · Choose Trump'
                : '你抽到狼人 · 请指定本轮王牌',
              highlight: true,
            }
          : {
              text: isEn
                ? `${pname(ww, 'Player')} choosing trump via Werewolf...`
                : `${pname(ww, '玩家')} 正在以狼人指定王牌...`,
              highlight: false,
            };
      }
      case 'dealer_trump': {
        const dealer = state.players[state.dealerIndex];
        return dealer?.id === humanId
          ? {
              text: isEn
                ? 'Dealer · Choose Trump Suit'
                : '你是发牌者 · 请指定本轮王牌',
              highlight: true,
            }
          : {
              text: isEn
                ? `Dealer ${pname(dealer, '')} choosing trump...`
                : `发牌者 ${pname(dealer, '')} 正在选择王牌...`,
              highlight: false,
            };
      }
      case 'bidding': {
        if (isHumanTurnToBid) {
          return {
            text:
              state.config.biddingVisibility === 'open'
                ? isEn ? 'Your Turn to Bid' : '轮到你预测叫分'
                : isEn ? 'Submit Your Secret Bid' : '请秘密提交本轮预测',
            highlight: true,
          };
        }
        if (state.config.biddingVisibility === 'open') {
          const bidder = playerById(
            state.biddingOrder[state.currentBidderIndex] ?? null,
          );
          return {
            text: isEn
              ? `${pname(bidder, 'Opponent')} is bidding...`
              : `轮到 ${pname(bidder, '对手')} 叫分...`,
            highlight: false,
          };
        }
        return {
          text: isEn ? 'Waiting for secret bids...' : '等待其他玩家提交预测...',
          highlight: false,
        };
      }
      case 'playing': {
        if (isHumanTurnToPlay) {
          return { text: isEn ? 'Your Turn to Play' : '轮到你出牌', highlight: true };
        }
        const cur = state.players[state.currentTurnIndex];
        return {
          text: isEn
            ? `${pname(cur, 'Opponent')}'s turn...`
            : `轮到 ${pname(cur, '对手')} 出牌...`,
          highlight: false,
        };
      }
      case 'trick_resolve':
        return {
          text: isEn
            ? `Resolving Trick ${state.trickNumber}...`
            : `正在结算第 ${state.trickNumber} 墩...`,
          highlight: false,
        };
      case 'cloud_adjust': {
        const winner = playerById(state.pendingCloudAdjust?.winnerId ?? null);
        return winner?.id === humanId
          ? {
              text: isEn
                ? 'Cloud · Adjust Your Bid (±1)'
                : '云朵生效 · 请调整你的预测 (±1)',
              highlight: true,
            }
          : {
              text: isEn
                ? `${pname(winner, 'Winner')} adjusting bid via Cloud...`
                : `${pname(winner, '胜者')} 正在调整云朵预测...`,
              highlight: false,
            };
      }
      case 'juggler_pass':
        return isJugglerPassPending
          ? {
              text: isEn
                ? 'Juggler · Pick 1 Card to Pass Left'
                : '杂耍者生效 · 请选择 1 张牌传给左手边',
              highlight: true,
            }
          : {
              text: isEn ? 'Waiting for Juggler card passes...' : '等待其他玩家选择传牌...',
              highlight: false,
            };
      case 'round_summary':
        return {
          text: isEn
            ? `Round ${state.roundIndex + 1} Scored`
            : `第 ${state.roundIndex + 1} 轮结算完成`,
          highlight: false,
        };
      case 'game_over':
        return { text: isEn ? 'Match Complete' : '对局结束', highlight: true };
      default:
        return { text: isEn ? 'Preparing Match' : '对局准备中', highlight: false };
    }
  }, [state, humanId, isHumanTurnToBid, isHumanTurnToPlay, isJugglerPassPending, isEn, lang]);

  // Human own bid (visible to human even during hidden/secret bidding once submitted)
  const humanKnownBid =
    humanPlayer.bid ??
    (humanId in state.bidsSubmitted ? state.bidsSubmitted[humanId] : null);
  const humanIsSecretBid =
    !state.bidsRevealed &&
    humanKnownBid !== null &&
    state.phase !== 'round_summary' &&
    state.phase !== 'game_over';

  const humanIsDealer = state.players[state.dealerIndex]?.id === humanId;
  const humanIsActive =
    activePlayerId === humanId || isHumanTurnToBid || isJugglerPassPending;

  const humanScoreColor =
    humanPlayer.score > 0
      ? 'text-emerald-300'
      : humanPlayer.score < 0
        ? 'text-rose-400'
        : 'text-[#efe4cb]';

  const humanDisplayName = getPlayerDisplayName(humanPlayer, lang);
  const quickChats = getQuickChatPresets(lang);

  // Portrait Band 2 status metrics (reuses exact TrickArea bid-balance & trump-annotation logic)
  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  const submittedIds = state.hiddenBidSubmittedIds ?? Object.keys(state.bidsSubmitted);
  const submittedCount = submittedIds.length;
  const isSecretUnrevealed =
    state.config.biddingVisibility === 'secret' && !state.bidsRevealed;
  const isHiddenUnrevealed =
    state.config.biddingVisibility === 'hidden' && !state.bidsRevealed;
  const showOpenBidBalance =
    !isSecretUnrevealed &&
    !isHiddenUnrevealed &&
    (state.bidsRevealed ||
      (state.config.biddingVisibility === 'open' && submittedCount > 0));
  const totalBids = useMemo(() => {
    let sum = 0;
    for (const p of state.players) {
      if (p.bid !== null) {
        sum += p.bid;
      } else if (p.id in state.bidsSubmitted) {
        sum += state.bidsSubmitted[p.id];
      }
    }
    return sum;
  }, [state.players, state.bidsSubmitted]);
  const bidDiff = totalBids - cardsDealt;
  const trumpCardIsSuitNumber = Boolean(
    state.trumpCard &&
      state.trumpCard.kind === 'number' &&
      state.trumpSuit === state.trumpCard.suit,
  );
  const werewolfHolder = state.werewolfHolderId
    ? state.players.find((p) => p.id === state.werewolfHolderId)
    : undefined;
  const trumpChooser = state.trumpChosenByPlayerId
    ? state.players.find((p) => p.id === state.trumpChosenByPlayerId)
    : undefined;

  return (
    <div className="app-viewport w-screen overflow-hidden flex flex-col baize-surface relative text-[#f4ecd8]">
      {/* ==================== TOP WALNUT TOOLBAR ==================== */}
      {isPortraitPhone ? (
        <header className="h-11 px-2 shrink-0 walnut-surface border-b border-[#c99c4a]/40 flex items-center justify-between gap-1.5 z-30 safe-area-x relative">
          {/* Left: Back / Leave */}
          <button
            type="button"
            onClick={handleBackClick}
            title={
              onlineContext
                ? isEn ? 'Leave online room' : '退出联机房间'
                : isEn ? 'Return to Lobby' : '返回游戏大厅'
            }
            className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-1 text-[11px] font-semibold text-[#e4d5b5] transition-colors hover:border-[#e2be76] shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>
              {onlineContext ? (isEn ? 'Leave' : '退房') : isEn ? 'Lobby' : '大厅'}
            </span>
          </button>

          {/* Center: Live Phase Status Pill */}
          <div className="flex-1 min-w-0 flex items-center justify-center">
            <div
              className={`truncate max-w-full rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                phaseStatus.highlight
                  ? 'border-[#f5dfab]/85 bg-[#1b4636] text-[#fff4d4] shadow-[0_0_10px_rgba(226,190,118,0.24)]'
                  : 'border-[#c99c4a]/35 bg-[#11231d]/90 text-[#dfd1b2]'
              }`}
            >
              {phaseStatus.text}
            </div>
          </div>

          {/* Right: High-frequency Score + Lang + Collapsible [...] Overflow Menu */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                setTrumpPreviewOpen(false);
                onOpenTruthPad();
              }}
              title={isEn ? 'Scoreboard (Pad of Truth)' : '真理之书记分簿'}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/40 bg-[#172e26] px-2 py-1 text-[11px] font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab]"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{isEn ? 'Score' : '记分'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLanguage}
              title={isEn ? 'Switch to Chinese (中文)' : 'Switch to English (英文)'}
              aria-label={isEn ? 'Switch language to Chinese' : '切换为英文界面'}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-0.5 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-1.5 py-1 text-[11px] font-semibold text-[#e5d7b8] transition-colors hover:border-[#e2be76]"
            >
              <Languages className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
              <span>{isEn ? '中' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((v) => !v);
                setTrumpPreviewOpen(false);
              }}
              aria-label={isEn ? 'More table controls' : '更多牌桌功能'}
              aria-expanded={moreMenuOpen}
              title={isEn ? 'More controls (Theme, Cards, Rules, Sound...)' : '展开更多功能（主题、图鉴、规则、音效等）'}
              className={`inline-flex items-center justify-center rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors shrink-0 ${
                moreMenuOpen
                  ? 'border-[#e2be76]/85 bg-[#264639] text-[#fff4d4]'
                  : 'border-[#c99c4a]/35 bg-[#1b130d] text-[#e5d7b8] hover:border-[#e2be76]'
              }`}
            >
              {moreMenuOpen ? (
                <X className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <MoreHorizontal className="h-3.5 w-3.5 shrink-0" />
              )}
            </button>
          </div>

          {/* Collapsible [...] Overflow Popover Menu */}
          {moreMenuOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setMoreMenuOpen(false)}
                className="fixed inset-0 z-40"
              />
              <div
                role="menu"
                aria-label={isEn ? 'Table Controls Menu' : '牌桌折叠功能菜单'}
                className="fixed right-2 top-12 z-50 w-[252px] max-w-[calc(100vw-16px)] rounded-xl walnut-surface brass-frame p-2.5 shadow-2xl"
              >
                {onlineContext && (
                  <div className="mb-2 pb-2 border-b border-[#c99c4a]/25 space-y-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(onlineContext.inviteUrl);
                        if (ok) {
                          setCopiedRoomInvite(true);
                          window.setTimeout(() => setCopiedRoomInvite(false), 1800);
                        }
                      }}
                      className="w-full flex items-center justify-between rounded-lg border border-emerald-400/55 bg-emerald-950/75 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Wifi className="h-3.5 w-3.5 shrink-0" />
                        <span>{isEn ? 'Room' : '房间'}</span>
                        <span className="font-mono-num">{onlineContext.roomCode}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold">
                        {copiedRoomInvite ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-300" />
                            <span>{isEn ? 'Copied' : '已复制'}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3 opacity-85" />
                            <span>{isEn ? 'Invite' : '复制邀请'}</span>
                          </>
                        )}
                      </span>
                    </button>

                    <div>
                      <div className="mb-1 flex items-center gap-1 px-0.5 text-[10px] font-semibold text-[#c4b494]">
                        <MessageCircle className="h-3 w-3 text-[#e2be76]" />
                        <span>{isEn ? 'Quick Chat' : '快捷牌桌气泡'}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {quickChats.slice(0, 4).map((phrase) => (
                          <button
                            key={phrase}
                            type="button"
                            onClick={() => {
                              onlineContext.onSendQuickChat(phrase);
                              setMoreMenuOpen(false);
                            }}
                            className="truncate rounded-md border border-[#c99c4a]/25 bg-[#122620]/90 px-2 py-1 text-left text-[10px] font-medium text-[#f5ecd7]"
                          >
                            {phrase}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleUiTheme}
                    className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/30 bg-[#1b130d] px-2.5 py-2 text-[11px] font-semibold text-[#e5d7b8]"
                  >
                    {uiTheme === 'azure' ? (
                      <>
                        <Sun className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span className="truncate">{isEn ? 'Theme: Azure' : '主题: 浅蓝'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                        <span className="truncate">{isEn ? 'Theme: Emerald' : '主题: 翡翠'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onToggleCardStyle}
                    className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/30 bg-[#1b130d] px-2.5 py-2 text-[11px] font-semibold text-[#e5d7b8]"
                  >
                    {state.config.cardStyle === 'original' ? (
                      <>
                        <Crown className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                        <span className="truncate">{isEn ? 'Cards: Orig' : '牌面: 原版'}</span>
                      </>
                    ) : state.config.cardStyle === 'illustrated' ? (
                      <>
                        <Palette className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                        <span className="truncate">{isEn ? 'Cards: Art' : '牌面: 典藏'}</span>
                      </>
                    ) : (
                      <>
                        <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                        <span className="truncate">{isEn ? 'Cards: BGA' : '牌面: 极清'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onCycleAiSpeed}
                    className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/30 bg-[#1b130d] px-2.5 py-2 text-[11px] font-semibold text-[#e5d7b8]"
                  >
                    <Gauge className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                    <span className="truncate">
                      {isEn
                        ? `Speed: ${AI_SPEED_LABEL_EN[state.config.aiSpeed]}`
                        : `节奏: ${AI_SPEED_LABEL[state.config.aiSpeed]}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                      soundEnabled
                        ? 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8]'
                        : 'border-rose-500/45 bg-rose-950/60 text-rose-200'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {soundEnabled
                        ? isEn ? 'SFX: On' : '音效: 开'
                        : isEn ? 'SFX: Muted' : '音效: 静音'}
                    </span>
                  </button>

                  {!onlineContext && (
                    <button
                      type="button"
                      onClick={onToggleAiThoughts}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                        state.config.showAiThoughts
                          ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
                          : 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8]'
                      }`}
                    >
                      <BrainCircuit className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {state.config.showAiThoughts
                          ? isEn ? 'AI Mind: On' : 'AI透视: 开'
                          : isEn ? 'AI Mind: Off' : 'AI透视: 关'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setSidePanelOpen((v) => !v);
                    }}
                    className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                      sidePanelOpen
                        ? 'border-[#e2be76]/75 bg-[#264639] text-[#fff2cc]'
                        : 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8]'
                    }`}
                  >
                    {sidePanelOpen ? (
                      <PanelRightClose className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <PanelRightOpen className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                    )}
                    <span className="truncate">{isEn ? 'Match Log' : '实况记录'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenCardGallery();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/30 bg-[#172e26] px-2.5 py-2 text-[11px] font-semibold text-[#f5dfab]"
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                    <span className="truncate">{isEn ? 'Card Gallery' : '卡牌图鉴'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenRulesCodex();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/30 bg-[#172e26] px-2.5 py-2 text-[11px] font-semibold text-[#f5dfab]"
                  >
                    <BookMarked className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                    <span className="truncate">{isEn ? 'Rules Codex' : '规则图鉴'}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </header>
      ) : (
      <header
        className={`${
          phoneLandscape ? 'h-9 px-2' : 'h-12 px-2.5 sm:px-3.5'
        } shrink-0 walnut-surface border-b border-[#c99c4a]/40 flex items-center justify-between gap-1.5 sm:gap-2 z-30 safe-area-x`}
      >
        {/* Left: Brand + Back to Lobby + Variant Badges */}
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <SpecialCrest kind="wizard" size={18} />
            <span className="font-display text-sm font-bold tracking-wider text-[#f5dfab]">
              {isEn ? 'Wizard' : '巫师牌'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleBackClick}
            title={
              onlineContext
                ? isEn ? 'Leave online room and return to lobby' : '退出联机房间并返回大厅'
                : isEn ? 'Return to Lobby' : '返回游戏大厅'
            }
            className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/35 bg-[#1a110b] px-2 py-1 text-[11px] font-medium text-[#e4d5b5] transition-colors hover:border-[#e2be76] hover:bg-[#2a1c12] hover:text-[#fff3d1] shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {onlineContext ? (isEn ? 'Leave' : '退房') : isEn ? 'Lobby' : '大厅'}
            </span>
          </button>

          {onlineContext && (
            <button
              type="button"
              onClick={async () => {
                const ok = await copyTextToClipboard(onlineContext.inviteUrl);
                if (ok) {
                  setCopiedRoomInvite(true);
                  window.setTimeout(() => setCopiedRoomInvite(false), 1800);
                }
              }}
              title={
                isEn
                  ? 'Copy friend invite link (supports reconnect)'
                  : '点击复制好友邀请链接（支持断线重连）'
              }
              className="inline-flex items-center gap-1 rounded-md border border-emerald-400/55 bg-emerald-950/75 px-2 py-1 text-[11px] font-bold text-emerald-100 transition-colors hover:border-emerald-300 shrink-0"
            >
              <Wifi className="h-3 w-3 shrink-0" />
              <span className="font-mono-num">{onlineContext.roomCode}</span>
              {copiedRoomInvite ? (
                <Check className="h-3 w-3 text-emerald-300" />
              ) : (
                <Copy className="h-3 w-3 opacity-80" />
              )}
            </button>
          )}

          <div className="hidden lg:flex items-center gap-1 overflow-hidden">
            {variantBadges.slice(0, 3).map((badge) => (
              <span
                key={badge}
                className="whitespace-nowrap rounded-full border border-[#c99c4a]/30 bg-[#102720]/85 px-2 py-0.5 text-[10px] font-medium text-[#d6c7a5]"
              >
                {badge}
              </span>
            ))}
          </div>
        </div>

        {/* Center: Live Phase Status Pill */}
        <div className="flex items-center justify-center min-w-0 shrink">
          <div
            className={`truncate rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              phaseStatus.highlight
                ? 'border-[#f5dfab]/85 bg-[#1b4636] text-[#fff4d4] shadow-[0_0_14px_rgba(226,190,118,0.28)]'
                : 'border-[#c99c4a]/35 bg-[#11231d]/90 text-[#dfd1b2]'
            }`}
          >
            {phaseStatus.text}
          </div>
        </div>

        {/* Right: Compact Icon-with-Label Controls */}
        <div
          className={`flex items-center gap-1 shrink-0 ${
            phoneLandscape ? 'overflow-x-auto no-scrollbar max-w-[66vw]' : ''
          }`}
        >
          <button
            type="button"
            onClick={onOpenTruthPad}
            title={isEn ? 'Open Pad of Truth Scoreboard (Tab)' : '打开真理之书记分簿 (快捷键 Tab)'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/40 bg-[#172e26] px-2 py-1 text-[11px] font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#204236]"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span>
              {phoneLandscape
                ? isEn ? 'Score' : '记分'
                : isEn ? 'Scoreboard' : '真理之书'}
            </span>
            <span className="hidden xl:inline font-mono-num text-[9px] text-[#c7b38b]">
              (Tab)
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCardGallery}
            title={
              isEn
                ? 'Browse all 60 AMIGO Original cards + 7 25th Anniversary specials'
                : '浏览全部 60 张 AMIGO 原版卡面与 25 周年扩展卡牌'
            }
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-medium text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            <Layers className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
            {!phoneLandscape && (
              <span className="hidden md:inline">{isEn ? 'Gallery' : '卡牌图鉴'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenRulesCodex}
            title={isEn ? 'View Official Rules & Special Cards Codex' : '查阅完整规则与特殊牌图鉴'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-medium text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            <BookMarked className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
            {!phoneLandscape && (
              <span className="hidden md:inline">{isEn ? 'Rules' : '规则图鉴'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            title={isEn ? 'Switch to Chinese (中文)' : 'Switch to English (英文)'}
            aria-label={isEn ? 'Switch language to Chinese' : '切换为英文界面'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-semibold text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            <Languages className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
            <span>{isEn ? '中文' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleUiTheme}
            title={isEn ? 'Switch Theme (Azure Minimal / Emerald Classic)' : '切换页面主题风格（浅蓝极简 / 翡翠典藏）'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-medium text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            {uiTheme === 'azure' ? (
              <>
                <Sun className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span>{isEn ? 'Azure' : '浅蓝'}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                <span>{isEn ? 'Emerald' : '翡翠'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleCardStyle}
            title={isEn ? 'Switch Card Style (AMIGO Original / Grimoire / BGA Pro)' : '切换牌面风格（原版 AMIGO / 典藏重绘 / BGA 极清）'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-medium text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            {state.config.cardStyle === 'original' ? (
              <>
                <Crown className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                <span>{isEn ? 'Orig' : '原版'}</span>
              </>
            ) : state.config.cardStyle === 'illustrated' ? (
              <>
                <Palette className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                <span>{isEn ? 'Art' : '典藏'}</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                <span>{isEn ? 'BGA' : '极清'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onCycleAiSpeed}
            title={isEn ? 'Cycle AI Speed (Fast / Normal / Slow)' : '切换 AI 行动速度（快 / 中 / 慢）'}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#1b130d] px-2 py-1 text-[11px] font-medium text-[#e5d7b8] transition-colors hover:border-[#e2be76] hover:bg-[#291d14]"
          >
            <Gauge className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
            <span>
              {isEn
                ? AI_SPEED_LABEL_EN[state.config.aiSpeed]
                : AI_SPEED_LABEL[state.config.aiSpeed]}
            </span>
          </button>

          {onlineContext ? (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setChatMenuOpen((v) => !v)}
                title={isEn ? 'Send quick table chat bubble' : '发送快捷牌桌气泡给好友'}
                className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                  chatMenuOpen
                    ? 'border-[#e2be76]/80 bg-[#2b2011] text-[#fff4d4]'
                    : 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8] hover:border-[#e2be76] hover:bg-[#291d14]'
                }`}
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                {!phoneLandscape && (
                  <span className="hidden sm:inline">{isEn ? 'Chat' : '气泡'}</span>
                )}
              </button>

              {chatMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 z-50 w-44 rounded-xl walnut-surface brass-frame p-1.5 shadow-2xl">
                  <div className="px-2 py-1 text-[10px] font-semibold text-[#b9a682]">
                    {isEn ? 'Quick Table Chat' : '发送牌桌互动气泡'}
                  </div>
                  <div className="flex flex-col gap-1">
                    {quickChats.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => {
                          onlineContext.onSendQuickChat(phrase);
                          setChatMenuOpen(false);
                        }}
                        className="rounded-lg border border-[#c99c4a]/25 bg-[#142922]/90 px-2.5 py-1.5 text-left text-xs font-medium text-[#f5ecd7] transition-colors hover:border-[#f5dfab] hover:bg-[#1e3d33]"
                      >
                        {phrase}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onToggleAiThoughts}
              title={isEn ? 'Toggle AI Thought Inspector' : '切换 AI 决策思考透视'}
              className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                state.config.showAiThoughts
                  ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
                  : 'border-[#c99c4a]/30 bg-[#1b130d] text-[#cbbba0] hover:border-[#e2be76] hover:bg-[#291d14]'
              }`}
            >
              <BrainCircuit className="h-3.5 w-3.5 shrink-0" />
              {!phoneLandscape && (
                <span className="hidden sm:inline">{isEn ? 'AI Mind' : 'AI透视'}</span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            title={
              soundEnabled
                ? isEn ? 'Mute' : '静音'
                : isEn ? 'Unmute' : '开启音效'
            }
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              soundEnabled
                ? 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8] hover:border-[#e2be76] hover:bg-[#291d14]'
                : 'border-rose-500/45 bg-rose-950/60 text-rose-200 hover:border-rose-400'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 shrink-0" />
            )}
            {!phoneLandscape && (
              <span className="hidden md:inline">{isEn ? 'SFX' : '音效'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSidePanelOpen((v) => !v)}
            title={isEn ? 'Toggle Live Side Panel (L)' : '开关右侧实况面板 (快捷键 L)'}
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              sidePanelOpen
                ? 'border-[#e2be76]/75 bg-[#264639] text-[#fff2cc]'
                : 'border-[#c99c4a]/30 bg-[#1b130d] text-[#e5d7b8] hover:border-[#e2be76] hover:bg-[#291d14]'
            }`}
          >
            {sidePanelOpen ? (
              <PanelRightClose className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <PanelRightOpen className="h-3.5 w-3.5 shrink-0" />
            )}
            {!phoneLandscape && (
              <span className="hidden sm:inline">{isEn ? 'Log' : '实况'}</span>
            )}
          </button>
        </div>
      </header>
      )}

      {/* ==================== MAIN WORKSPACE ==================== */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Left/Center Emerald Baize Arena */}
        <main className="flex-1 relative flex flex-col min-h-0 min-w-0">
          {/* ==================== PORTRAIT BAND 2: COMPACT TRUMP + ROUND + BID-BALANCE STRIP ==================== */}
          {isPortraitPhone && (
            <div className="relative z-25 shrink-0 walnut-surface border-b border-[#c99c4a]/25 px-2 py-1 flex items-center justify-between gap-1.5 safe-area-x">
              {/* Clickable Trump Badge (tap to inspect full card artwork) */}
              <button
                type="button"
                onClick={() => {
                  setTrumpPreviewOpen((v) => !v);
                  setMoreMenuOpen(false);
                }}
                aria-expanded={trumpPreviewOpen}
                title={isEn ? 'Tap to preview round trump card' : '点击查看本轮完整王牌卡面'}
                className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/35 bg-[#122620]/90 pl-1.5 pr-1 py-0.5 text-[10px] font-semibold text-[#f5dfab] shrink-0 transition-colors hover:border-[#e2be76]"
              >
                <span className="text-[#d9c396]">{isEn ? 'Trump' : '王牌'}</span>
                {state.trumpSuit ? (
                  <span
                    data-suit-pill="true"
                    className="inline-flex items-center gap-0.5 rounded-full border px-1.5 py-[1px] font-bold text-[#faf3e2] whitespace-nowrap"
                    style={{
                      borderColor: `${SUIT_META[state.trumpSuit].colorHex}99`,
                      backgroundColor: `${SUIT_META[state.trumpSuit].darkHex}cc`,
                    }}
                  >
                    <SuitCrest
                      suit={state.trumpSuit}
                      size={10}
                      className="text-white shrink-0"
                    />
                    <span>{getSuitName(state.trumpSuit, lang)}</span>
                    {state.trumpCard?.kind === 'number' && (
                      <span className="font-mono-num opacity-90">
                        {state.trumpCard.rank}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#c99c4a]/35 bg-[#0d221c] px-1.5 py-[1px] font-semibold text-[#d6c7a7] whitespace-nowrap">
                    <NoTrumpCrest size={10} />
                    <span>{isEn ? 'None' : '无王'}</span>
                  </span>
                )}
                <ChevronDown
                  className={`h-3 w-3 shrink-0 text-[#c99c4a] transition-transform ${
                    trumpPreviewOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Right: Round/Trick + Bid-Balance + Last-Trick shortcut */}
              <div className="flex items-center gap-1 min-w-0 shrink-0 text-[10px]">
                <span className="font-mono-num font-bold text-[#f5dfab] whitespace-nowrap">
                  {isEn
                    ? `R${state.roundIndex + 1}/${state.roundSchedule.length}·T${state.trickNumber}`
                    : `R${state.roundIndex + 1}/${state.roundSchedule.length}·墩${state.trickNumber}`}
                </span>

                <span
                  aria-hidden="true"
                  className="h-3 w-px shrink-0 bg-[#c99c4a]/35"
                />

                {isSecretUnrevealed ? (
                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-violet-200">
                    <EyeOff className="h-2.5 w-2.5 text-violet-300" />
                    <span>{isEn ? 'Secret' : '绝密'}</span>
                  </span>
                ) : isHiddenUnrevealed ? (
                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-mono-num font-semibold text-[#f5dfab]">
                    <Lock className="h-2.5 w-2.5 text-[#e2be76]" />
                    <span>
                      {submittedCount}/{playerCount}
                    </span>
                  </span>
                ) : showOpenBidBalance ? (
                  <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono-num">
                    <span className="text-[#ded1b4]">
                      {isEn ? 'B' : '叫'}
                      <strong className="font-bold text-[#fff3d1]">{totalBids}</strong>/
                      {cardsDealt}
                    </span>
                    {bidDiff > 0 ? (
                      <span className="rounded-full border border-amber-500/65 bg-rose-950/90 px-1.5 py-[1px] text-[9px] font-bold leading-none text-amber-200">
                        +{bidDiff}
                      </span>
                    ) : bidDiff < 0 ? (
                      <span className="rounded-full border border-sky-400/60 bg-blue-950/90 px-1.5 py-[1px] text-[9px] font-bold leading-none text-sky-200">
                        {bidDiff}
                      </span>
                    ) : (
                      <span className="rounded-full border border-[#e2be76]/75 bg-emerald-950/90 px-1.5 py-[1px] text-[9px] font-bold leading-none text-emerald-200">
                        {isEn ? 'Even' : '平'}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="whitespace-nowrap text-[#b9a888]">
                    {isEn ? 'Bidding' : '待叫'}
                  </span>
                )}

                {state.lastCompletedTrick && (
                  <button
                    type="button"
                    onClick={handleToggleLastTrick}
                    title={isEn ? 'Inspect last trick' : '查看上一墩'}
                    className="inline-flex items-center gap-0.5 rounded-full border border-[#c99c4a]/45 bg-[#123027]/85 px-1.5 py-0.5 text-[9px] font-semibold text-[#f5dfab]"
                  >
                    <History className="h-2.5 w-2.5 shrink-0" />
                    <span>{isEn ? 'Last' : '上墩'}</span>
                  </button>
                )}
              </div>

              {/* Trump Card Art Preview Popover */}
              {trumpPreviewOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setTrumpPreviewOpen(false)}
                    className="fixed inset-0 z-40"
                  />
                  <div className="absolute left-2 top-full mt-1.5 z-50 rounded-xl walnut-surface brass-frame p-3 shadow-2xl flex flex-col items-center gap-1.5 min-w-[144px]">
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#f5dfab]">
                        {isEn ? 'Round Trump' : '本轮王牌'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTrumpPreviewOpen(false)}
                        aria-label={isEn ? 'Close trump preview' : '关闭王牌预览'}
                        className="rounded p-0.5 text-[#c9b793] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {state.trumpCard ? (
                      <PlayingCard
                        card={state.trumpCard}
                        size="md"
                        styleMode={state.config.cardStyle}
                        isTrump={trumpCardIsSuitNumber}
                      />
                    ) : (
                      <div className="flex h-28 w-20 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#c99c4a]/40 bg-[#0b1f1a]/80 px-2 text-center">
                        <NoTrumpCrest size={28} />
                        <span className="text-[10px] font-medium text-[#b7a685]">
                          {isEn ? 'No Card Turned' : '本轮无翻牌'}
                        </span>
                      </div>
                    )}

                    {state.trumpSuit ? (
                      <div
                        data-suit-pill="true"
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-[#faf3e2]"
                        style={{
                          borderColor: `${SUIT_META[state.trumpSuit].colorHex}99`,
                          backgroundColor: `${SUIT_META[state.trumpSuit].darkHex}cc`,
                        }}
                      >
                        <SuitCrest suit={state.trumpSuit} size={12} className="text-white" />
                        <span>{getSuitName(state.trumpSuit, lang)}</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/35 bg-[#122620]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#d6c7a7]">
                        <NoTrumpCrest size={12} />
                        <span>{isEn ? 'No Trump' : '无王牌'}</span>
                      </div>
                    )}

                    {werewolfHolder ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-400/50 bg-violet-950/80 px-2 py-0.5 text-[10px] font-semibold text-violet-200">
                        <SpecialCrest kind="werewolf" size={11} />
                        <span>
                          {isEn
                            ? `Werewolf · ${getPlayerDisplayName(werewolfHolder, 'en')}`
                            : `狼人换王 · ${werewolfHolder.name}`}
                        </span>
                      </span>
                    ) : trumpChooser ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e2be76]/55 bg-[#463110]/85 px-2 py-0.5 text-[10px] font-semibold text-[#f5dfab]">
                        <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
                        <span>
                          {isEn
                            ? `Dealer · ${getPlayerDisplayName(trumpChooser, 'en')}`
                            : `庄家定王 · ${trumpChooser.name}`}
                        </span>
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ==================== PORTRAIT BAND 3: DEDICATED ZERO-OVERLAP OPPONENT DOCK ==================== */}
          {isPortraitPhone && (
            <section
              aria-label={isEn ? 'Opponents' : '对手席位区'}
              className="shrink-0 px-2 pt-1.5 pb-1 z-20 safe-area-x"
            >
              <div className="flex flex-wrap justify-center gap-1.5">
                {orderedOpponents.map(({ player }) => {
                  const isDealer =
                    state.players[state.dealerIndex]?.id === player.id;
                  const isTurn =
                    activePlayerId === player.id ||
                    (state.phase === 'bidding' &&
                      state.config.biddingVisibility !== 'open' &&
                      !(player.id in state.bidsSubmitted) &&
                      !state.hiddenBidSubmittedIds?.includes(player.id));
                  const isWinner = trickWinnerId === player.id;
                  const personaLabel = player.personaId
                    ? personaLabels?.[player.personaId] ??
                      (isEn
                        ? AI_PERSONAS_EN[player.personaId].tableLabelEn
                        : DEFAULT_PERSONA_LABELS[player.personaId])
                    : undefined;
                  const onlineSeat = onlineContext?.seats.find(
                    (s) => s.playerId === player.id,
                  );
                  const onlineSeatInfo =
                    onlineContext && onlineSeat && player.isHuman
                      ? {
                          isHost: onlineSeat.isHost,
                          connected: onlineSeat.connected,
                          aiTakeover: onlineSeat.aiTakeover,
                          canToggleTakeover:
                            onlineContext.isHost && !onlineSeat.isHost,
                          onToggleTakeover: () =>
                            onlineContext.onToggleAiTakeover(player.id),
                        }
                      : undefined;

                  const tileWidthClass =
                    playerCount === 3 || playerCount === 5
                      ? 'w-[calc((100%-6px)/2)]'
                      : 'w-[calc((100%-12px)/3)]';

                  return (
                    <div key={player.id} className={tileWidthClass}>
                      <PlayerSeat
                        player={player}
                        state={state}
                        personaLabel={personaLabel}
                        isCurrentTurn={isTurn}
                        isDealer={isDealer}
                        isTrickWinner={isWinner}
                        showVisibleForesightCard={foresightActive}
                        showAiThought={false}
                        onlineSeatInfo={onlineSeatInfo}
                        onHoverPlaySound={onCardHover}
                        portraitTile
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Upper Tabletop Playing Field: TrickArea + Desktop/Landscape Opponent Seats + Floating BiddingOverlay */}
          <div className="flex-1 relative min-h-0">
            <TrickArea
              state={state}
              localPlayerId={humanId}
              seatPositions={seatPositions}
              portraitMode={isPortraitPhone}
              onToggleLastTrick={handleToggleLastTrick}
            />

            {/* Opponent Seats Perimeter Layer (Desktop & Mobile Landscape only; portrait uses Band 3 dock above) */}
            {!isPortraitPhone && (
            <div
              className={`pointer-events-none absolute inset-x-0 ${
                phoneLandscape ? 'top-[2px] bottom-[2px]' : 'top-[44px] bottom-[8px]'
              } z-20`}
            >
              {orderedOpponents.map(({ player, slot }) => {
                const isDealer =
                  state.players[state.dealerIndex]?.id === player.id;
                const isTurn =
                  activePlayerId === player.id ||
                  (state.phase === 'bidding' &&
                    state.config.biddingVisibility !== 'open' &&
                    !(player.id in state.bidsSubmitted) &&
                    !state.hiddenBidSubmittedIds?.includes(player.id));
                const isWinner = trickWinnerId === player.id;
                const personaLabel = player.personaId
                  ? personaLabels?.[player.personaId] ??
                    (isEn
                      ? AI_PERSONAS_EN[player.personaId].tableLabelEn
                      : DEFAULT_PERSONA_LABELS[player.personaId])
                  : undefined;
                const onlineSeat = onlineContext?.seats.find((s) => s.playerId === player.id);
                const onlineSeatInfo =
                  onlineContext && onlineSeat && player.isHuman
                    ? {
                        isHost: onlineSeat.isHost,
                        connected: onlineSeat.connected,
                        aiTakeover: onlineSeat.aiTakeover,
                        canToggleTakeover: onlineContext.isHost && !onlineSeat.isHost,
                        onToggleTakeover: () =>
                          onlineContext.onToggleAiTakeover(player.id),
                      }
                    : undefined;

                // Smart positioning prevents edge clipping on 1024px even when Foresight card is shown
                const isTopRow = slot.yPct < 22;
                const isLeftEdge = slot.xPct <= 15;
                const isRightEdge = slot.xPct >= 85;

                const posStyle: React.CSSProperties = {};
                if (isLeftEdge) {
                  posStyle.left = `max(12px, calc(${slot.xPct}% - ${compactSeats ? 84 : 96}px))`;
                } else if (isRightEdge) {
                  posStyle.right = `max(12px, calc(${100 - slot.xPct}% - ${compactSeats ? 84 : 96}px))`;
                } else if (slot.xPct <= 24 && playerCount >= 6) {
                  // Keep 6p top-left clear of the top-left Trump Pedestal (122px right edge)
                  posStyle.left = `max(218px, ${slot.xPct}%)`;
                } else {
                  posStyle.left = `${slot.xPct}%`;
                }

                if (isTopRow) {
                  posStyle.top = phoneLandscape ? '2px' : `${Math.max(0, slot.yPct - 8)}%`;
                } else {
                  posStyle.top = phoneLandscape ? '58%' : `${slot.yPct}%`;
                }

                const transformClass = [
                  !isLeftEdge && !isRightEdge ? '-translate-x-1/2' : '',
                  !isTopRow ? '-translate-y-1/2' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div
                    key={player.id}
                    style={posStyle}
                    className={`pointer-events-auto absolute ${transformClass}`}
                  >
                    <PlayerSeat
                      player={player}
                      state={state}
                      personaLabel={personaLabel}
                      isCurrentTurn={isTurn}
                      isDealer={isDealer}
                      isTrickWinner={isWinner}
                      showVisibleForesightCard={foresightActive}
                      showAiThought={!onlineContext && state.config.showAiThoughts}
                      onlineSeatInfo={onlineSeatInfo}
                      onHoverPlaySound={onCardHover}
                      compact={compactSeats}
                      ultraCompact={phoneLandscape}
                      seatAlign={slot.align}
                    />
                  </div>
                );
              })}
            </div>
            )}

            {/* Floating Bidding Tray (compact center-fit on portrait & phoneLandscape so opponents stay visible) */}
            <AnimatePresence>
              {isHumanTurnToBid && (
                <div
                  className={`pointer-events-auto absolute left-1/2 z-30 -translate-x-1/2 ${
                    isPortraitPhone
                      ? 'bottom-1.5 w-[calc(100%-16px)] max-w-[380px]'
                      : phoneLandscape
                        ? 'bottom-3 w-[min(58%,420px)]'
                        : 'bottom-2 w-[min(94%,640px)]'
                  }`}
                >
                  <BiddingOverlay
                    state={state}
                    humanId={humanId}
                    legalBids={legalBids}
                    forbiddenBid={forbiddenBid}
                    onSubmitBid={onSubmitBid}
                  />
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* ==================== BOTTOM HUMAN INFO STRIP + FANNED HAND ==================== */}
          <section
            aria-label={isEn ? 'Your Hand & Status' : '你的手牌与状态区'}
            className={`hand-dock-backdrop relative z-20 shrink-0 flex flex-col items-center bg-gradient-to-t from-[#051410]/95 via-[#071b16]/72 to-transparent safe-area-bottom ${
              phoneLandscape ? 'pt-0' : 'pt-1'
            }`}
          >
            {/* Compact Human Info Strip (strict single-row pill on portrait phone) */}
            {isPortraitPhone ? (
              <div className="flex flex-nowrap items-center justify-center gap-1.5 rounded-full walnut-surface brass-frame px-2.5 py-0.5 text-[11px] max-w-[calc(100%-16px)] shadow-[0_6px_16px_rgba(0,0,0,0.42)] overflow-hidden">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CharacterAvatar
                    avatarKey="player"
                    name={humanDisplayName}
                    accentColor={humanPlayer.accentColor}
                    size="xs"
                    isActive={humanIsActive}
                    isDealer={humanIsDealer}
                  />
                  <span className="truncate max-w-[78px] font-semibold text-[#faf1da]">
                    {humanDisplayName}
                  </span>
                </div>

                <span aria-hidden="true" className="h-3 w-px shrink-0 bg-[#c99c4a]/35" />

                <div className="flex items-center gap-1 shrink-0">
                  <span className="inline-flex items-center gap-0.5 rounded border border-[#c99c4a]/30 bg-[#0d201a] px-1 py-[1px] font-mono-num text-[9px] font-bold text-[#d5c5a3]">
                    {humanRank === 1 && humanPlayer.score > 0 && (
                      <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
                    )}
                    <span>#{humanRank}</span>
                  </span>
                  <span className={`font-num text-xs font-bold ${humanScoreColor}`}>
                    {humanPlayer.score > 0
                      ? `+${humanPlayer.score}`
                      : humanPlayer.score}
                  </span>
                </div>

                {humanPlayer.streak >= 2 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/55 bg-amber-950/75 px-1.5 py-[1px] text-[9px] font-bold text-amber-200 shrink-0">
                    <Flame className="h-2.5 w-2.5 text-amber-300" />
                    <span className="font-mono-num">{humanPlayer.streak}</span>
                  </span>
                )}

                <span aria-hidden="true" className="h-3 w-px shrink-0 bg-[#c99c4a]/35" />

                {humanKnownBid !== null ? (
                  (() => {
                    const exactHit = humanPlayer.tricksWon === humanKnownBid;
                    const under = humanPlayer.tricksWon < humanKnownBid;
                    const tone = exactHit
                      ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
                      : under
                        ? 'border-amber-400/60 bg-amber-950/75 text-amber-100'
                        : 'border-rose-500/80 bg-rose-950/85 text-rose-100';
                    return (
                      <span
                        className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-[1px] text-[10px] font-semibold shrink-0 whitespace-nowrap ${tone}`}
                      >
                        {humanIsSecretBid ? (
                          <Lock className="h-2.5 w-2.5 text-[#e2be76]" />
                        ) : exactHit ? (
                          <Check className="h-2.5 w-2.5 text-emerald-300" />
                        ) : !under ? (
                          <AlertTriangle className="h-2.5 w-2.5 text-rose-300" />
                        ) : null}
                        <span className="font-mono-num">
                          {isEn
                            ? `${humanPlayer.tricksWon}/${humanKnownBid}`
                            : `吃${humanPlayer.tricksWon}/叫${humanKnownBid}`}
                        </span>
                      </span>
                    );
                  })()
                ) : (
                  <span className="rounded-full border border-[#c99c4a]/30 bg-[#0d221c] px-2 py-[1px] text-[10px] text-[#c3b393] shrink-0 whitespace-nowrap">
                    {isEn ? 'Bid…' : '待叫分'}
                  </span>
                )}

                <span className="font-mono-num text-[10px] text-[#bfb090] shrink-0 whitespace-nowrap">
                  {isEn ? `${humanPlayer.hand.length}c` : `${humanPlayer.hand.length}张`}
                </span>
              </div>
            ) : (
            <div
              className={`flex flex-wrap items-center justify-center rounded-full walnut-surface brass-frame shadow-[0_6px_18px_rgba(0,0,0,0.48)] ${
                phoneLandscape ? 'gap-1.5 px-2.5 py-0.5 text-[11px]' : 'gap-2 px-3 py-1 text-xs'
              }`}
            >
              <div className="flex items-center gap-2">
                <CharacterAvatar
                  avatarKey="player"
                  name={humanDisplayName}
                  accentColor={humanPlayer.accentColor}
                  size="sm"
                  isActive={humanIsActive}
                  isDealer={humanIsDealer}
                />
                <span className="font-semibold text-[#faf1da]">
                  {humanDisplayName}
                </span>
                <span className="rounded bg-[#c99c4a]/22 px-1.5 py-[1px] text-[10px] font-semibold text-[#f5dfab]">
                  {isEn ? 'You' : '你'}
                </span>
              </div>

              <span
                aria-hidden="true"
                className="h-3.5 w-px bg-[#c99c4a]/35"
              />

              {/* Rank & Live Total Score */}
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-0.5 rounded border border-[#c99c4a]/30 bg-[#0d201a] px-1.5 py-[1px] font-mono-num text-[10px] font-bold text-[#d5c5a3]">
                  {humanRank === 1 && humanPlayer.score > 0 && (
                    <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
                  )}
                  <span>#{humanRank}</span>
                </span>
                <span className={`font-num text-sm font-bold ${humanScoreColor}`}>
                  {humanPlayer.score > 0
                    ? `+${humanPlayer.score}`
                    : humanPlayer.score}{' '}
                  {isEn ? 'pts' : '分'}
                </span>
              </div>

              {humanPlayer.streak >= 2 && (
                <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/55 bg-amber-950/75 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                  <Flame className="h-3 w-3 text-amber-300" />
                  <span className="font-mono-num">
                    {isEn ? `${humanPlayer.streak} streak` : `${humanPlayer.streak}连中`}
                  </span>
                </span>
              )}

              <span
                aria-hidden="true"
                className="h-3.5 w-px bg-[#c99c4a]/35"
              />

              {/* Human Trick Progress Pill */}
              {humanKnownBid !== null ? (
                (() => {
                  const exactHit = humanPlayer.tricksWon === humanKnownBid;
                  const under = humanPlayer.tricksWon < humanKnownBid;
                  const tone = exactHit
                    ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
                    : under
                      ? 'border-amber-400/60 bg-amber-950/75 text-amber-100'
                      : 'border-rose-500/80 bg-rose-950/85 text-rose-100';
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}
                    >
                      {humanIsSecretBid ? (
                        <Lock className="h-3 w-3 text-[#e2be76]" />
                      ) : exactHit ? (
                        <Check className="h-3 w-3 text-emerald-300" />
                      ) : !under ? (
                        <AlertTriangle className="h-3 w-3 text-rose-300" />
                      ) : null}
                      <span className="font-mono-num">
                        {isEn
                          ? `Won ${humanPlayer.tricksWon} / ${humanIsSecretBid ? 'Secret' : 'Bid'} ${humanKnownBid}`
                          : `已吃 ${humanPlayer.tricksWon} / ${humanIsSecretBid ? '密叫' : '叫'} ${humanKnownBid}`}
                      </span>
                    </span>
                  );
                })()
              ) : (
                <span className="rounded-full border border-[#c99c4a]/30 bg-[#0d221c] px-2.5 py-0.5 text-[11px] text-[#c3b393]">
                  {isEn ? 'Pending Bid' : '待叫分'}
                </span>
              )}

              <span className="font-mono-num text-[11px] text-[#bfb090]">
                {isEn
                  ? `${humanPlayer.hand.length} ${humanPlayer.hand.length === 1 ? 'card' : 'cards'}`
                  : `手牌 ${humanPlayer.hand.length} 张`}
              </span>
            </div>
            )}

            {/* Docked Fanned Player Hand */}
            <PlayerHand
              state={state}
              humanPlayer={humanPlayer}
              legalCardIds={legalCardIds}
              illegalReasons={illegalReasons}
              isHumanTurnToPlay={isHumanTurnToPlay}
              isJugglerPassPending={isJugglerPassPending}
              selectedCardId={selectedCardId}
              onCardClick={onCardClick}
              onCardHover={onCardHover}
            />
          </section>
        </main>

        {/* Right SidePanel Drawer */}
        <SidePanel
          state={state}
          isOpen={sidePanelOpen}
          onClose={() => setSidePanelOpen(false)}
          onOpenTruthPad={onOpenTruthPad}
          requestedTab={requestedSideTab}
        />
      </div>

      {/* Back-to-Lobby Confirmation Modal */}
      {confirmLobbyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-lobby-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-sm rounded-xl walnut-surface brass-frame p-5 text-[#f4ecd8] shadow-2xl">
            <h3
              id="confirm-lobby-title"
              className="font-display text-base font-bold text-[#f5dfab]"
            >
              {onlineContext
                ? isEn ? 'Leave Online Room?' : '退出联机房间？'
                : isEn ? 'Return to Lobby?' : '返回游戏大厅？'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#d7c8a8]">
              {onlineContext
                ? onlineContext.isHost
                  ? isEn
                    ? `You are the host of room ${onlineContext.roomCode}. Leaving will close the room for all players.`
                    : `你是当前房主（房间 ${onlineContext.roomCode}），退出将解散本局联机房间。`
                  : isEn
                    ? `Match is in progress. The host can enable temporary AI takeover, and you can reconnect anytime with code ${onlineContext.roomCode}.`
                    : `当前对局正在进行中，退出后房主可开启 AI 临时托管，你随时可用房间码 ${onlineContext.roomCode} 重连回座。`
                : isEn
                  ? `Match in progress (Round ${state.roundIndex + 1}/${state.roundSchedule.length}). Your progress will be auto-saved.`
                  : `当前对局正在进行中（第 ${state.roundIndex + 1}/${state.roundSchedule.length} 轮），返回大厅将保留自动存档。`}
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmLobbyOpen(false)}
                className="rounded-lg border border-[#c99c4a]/40 bg-[#1a120c] px-3.5 py-1.5 text-xs font-semibold text-[#e5d6b5] transition-colors hover:border-[#e2be76] hover:bg-[#2a1c12]"
              >
                {isEn ? 'Stay in Match' : '继续对局'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLobbyOpen(false);
                  onBackToLobby();
                }}
                className="rounded-lg border border-rose-400/75 bg-rose-900/90 px-3.5 py-1.5 text-xs font-semibold text-rose-50 transition-colors hover:bg-rose-800"
              >
                {isEn ? 'Return to Lobby' : '确认返回大厅'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Optional parent-mounted modals (Trump Chooser, Special Card Option Picker, TruthPad, RulesCodex, etc.) */}
      {children}
    </div>
  );
};
