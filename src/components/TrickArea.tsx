import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Compass,
  Crown,
  EyeOff,
  History,
  Lock,
  Trophy,
} from 'lucide-react';
import { evaluateTrick } from '../engine/rules';
import { SUIT_META, type GameState, type PlayedCard } from '../engine/types';
import {
  getPlayerDisplayName,
  getSuitName,
  getSuitRace,
  useLanguage,
} from '../i18n';
import { PlayingCard } from './PlayingCard';
import { NoTrumpCrest, SpecialCrest, SuitCrest } from './SuitCrest';

export interface TrickAreaProps {
  state: GameState;
  localPlayerId?: string;
  seatPositions: Record<string, { xPct: number; yPct: number }>;
  portraitMode?: boolean;
  onToggleLastTrick?: () => void;
}

interface SlotPlacement {
  x: number;
  y: number;
  rotate: number;
}

/**
 * Computes mathematically non-overlapping resting coordinates for every player's
 * played card inside the center trick arena for 3, 4, 5, and 6 players.
 * Relative seat offset 0 is the human player (bottom), advancing clockwise.
 */
function getTrickSlotPlacement(
  playerCount: number,
  relativeSeat: number,
  cardWidth: number,
  cardTotalHeight: number,
): SlotPlacement {
  const w = cardWidth;
  const h = cardTotalHeight;

  if (playerCount === 3) {
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: Math.round(h * 0.42), rotate: 0 };
      case 1:
        return { x: -Math.round(w + 22), y: -Math.round(h * 0.32), rotate: -4 };
      default:
        return { x: Math.round(w + 22), y: -Math.round(h * 0.32), rotate: 4 };
    }
  }

  if (playerCount === 4) {
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: Math.round(h * 0.58), rotate: 0 };
      case 1:
        return { x: -Math.round(w + 34), y: 0, rotate: -3 };
      case 2:
        return { x: 0, y: -Math.round(h * 0.56), rotate: 0 };
      default:
        return { x: Math.round(w + 34), y: 0, rotate: 3 };
    }
  }

  if (playerCount === 5) {
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: Math.round(h * 0.54), rotate: 0 };
      case 1:
        return { x: -Math.round(w * 1.56), y: Math.round(h * 0.3), rotate: -4 };
      case 2:
        return { x: -Math.round(w * 0.62), y: -Math.round(h * 0.52), rotate: -2 };
      case 3:
        return { x: Math.round(w * 0.62), y: -Math.round(h * 0.52), rotate: 2 };
      default:
        return { x: Math.round(w * 1.56), y: Math.round(h * 0.3), rotate: 4 };
    }
  }

  // 6 players: clean 3-top / 3-bottom non-overlapping arena preserving exact table seating
  const colStep = Math.round(w + 18);
  const rowStep = Math.round(h * 0.55);
  switch (relativeSeat) {
    case 0: // human bottom-center
      return { x: 0, y: rowStep, rotate: 0 };
    case 1: // left-lower
      return { x: -colStep, y: rowStep, rotate: -3 };
    case 2: // top-left
      return { x: -colStep, y: -rowStep, rotate: -2 };
    case 3: // top-center
      return { x: 0, y: -rowStep, rotate: 0 };
    case 4: // top-right
      return { x: colStep, y: -rowStep, rotate: 2 };
    default: // right-lower
      return { x: colStep, y: rowStep, rotate: 3 };
  }
}

/**
 * Mathematically zero-overlap resting coordinates for narrow portrait phones (~360-430px wide)
 * using size="sm" played cards (60-64px wide, ~116px total height with nameplate).
 */
function getPortraitTrickSlotPlacement(
  playerCount: number,
  relativeSeat: number,
): SlotPlacement {
  if (playerCount === 3) {
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: 60, rotate: 0 };
      case 1:
        return { x: -56, y: -58, rotate: -3 };
      default:
        return { x: 56, y: -58, rotate: 3 };
    }
  }

  if (playerCount === 4) {
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: 60, rotate: 0 };
      case 1:
        return { x: -84, y: 0, rotate: -3 };
      case 2:
        return { x: 0, y: -60, rotate: 0 };
      default:
        return { x: 84, y: 0, rotate: 3 };
    }
  }

  if (playerCount === 5) {
    // 2 top / 3 bottom preserves clockwise table order with zero overlap on 360px+ width
    switch (relativeSeat) {
      case 0:
        return { x: 0, y: 60, rotate: 0 };
      case 1:
        return { x: -78, y: 60, rotate: -3 };
      case 2:
        return { x: -46, y: -60, rotate: -2 };
      case 3:
        return { x: 46, y: -60, rotate: 2 };
      default:
        return { x: 78, y: 60, rotate: 3 };
    }
  }

  // 6 players: crisp 3-top / 3-bottom grid (total span 216x236px, zero overlap)
  const colStep = 76;
  const rowStep = 60;
  switch (relativeSeat) {
    case 0:
      return { x: 0, y: rowStep, rotate: 0 };
    case 1:
      return { x: -colStep, y: rowStep, rotate: -2 };
    case 2:
      return { x: -colStep, y: -rowStep, rotate: -2 };
    case 3:
      return { x: 0, y: -rowStep, rotate: 0 };
    case 4:
      return { x: colStep, y: -rowStep, rotate: 2 };
    default:
      return { x: colStep, y: rowStep, rotate: 2 };
  }
}

function isPlayTrump(play: PlayedCard, state: GameState): boolean {
  if (state.trumpSuit === null) return false;
  if (play.card.kind === 'number') {
    return play.card.suit === state.trumpSuit;
  }
  if (
    play.card.kind === 'special' &&
    (play.card.special === 'juggler' || play.card.special === 'cloud') &&
    play.options?.declaredSuit === state.trumpSuit
  ) {
    return true;
  }
  return false;
}

export const TrickArea: React.FC<TrickAreaProps> = ({
  state,
  localPlayerId,
  seatPositions,
  portraitMode = false,
  onToggleLastTrick,
}) => {
  const { lang, isEn } = useLanguage();
  const [viewportH, setViewportH] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900,
  );

  useEffect(() => {
    const onResize = () => setViewportH(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  const playerCount = state.players.length;
  const humanIndex = Math.max(
    0,
    localPlayerId
      ? state.players.findIndex((p) => p.id === localPlayerId)
      : state.players.findIndex((p) => p.isHuman),
  );

  const playerMap = useMemo(() => {
    const map = new Map(state.players.map((p) => [p.id, p]));
    return map;
  }, [state.players]);

  // Evaluate partial or completed current trick to highlight currently winning card
  const liveEval = useMemo(() => {
    if (state.currentTrick.length === 0) return null;
    try {
      return evaluateTrick(
        state.currentTrick,
        state.trumpSuit,
        state.config.jesterThenWizardSetsSuit,
      );
    } catch {
      return null;
    }
  }, [
    state.currentTrick,
    state.trumpSuit,
    state.config.jesterThenWizardSetsSuit,
  ]);

  // Responsive played-card size so 3..6 players never clip or overlap on desktop, portrait phone, OR phone landscape
  const isPhoneLandscape = !portraitMode && viewportH < 560;
  const useSmallTrickCards =
    portraitMode || isPhoneLandscape || viewportH < 860 || playerCount >= 5;
  const trickCardSize: 'sm' | 'md' = useSmallTrickCards ? 'sm' : 'md';
  const cardWidthPx = isPhoneLandscape ? 54 : useSmallTrickCards ? 64 : 84;
  const cardTotalHeightPx = isPhoneLandscape ? 66 : useSmallTrickCards ? 116 : 146;

  // BGA Bid-Balance computation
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

  // Trump card annotations
  const trumpCardIsSuitNumber = Boolean(
    state.trumpCard &&
      state.trumpCard.kind === 'number' &&
      state.trumpSuit === state.trumpCard.suit,
  );
  const werewolfHolder = state.werewolfHolderId
    ? playerMap.get(state.werewolfHolderId)
    : undefined;
  const trumpChooser = state.trumpChosenByPlayerId
    ? playerMap.get(state.trumpChosenByPlayerId)
    : undefined;

  // Resolution banner details during trick_resolve
  const resolvedTrick =
    state.phase === 'trick_resolve' ? state.lastCompletedTrick : null;
  const resolvedWinner = resolvedTrick?.winnerId
    ? playerMap.get(resolvedTrick.winnerId)
    : undefined;
  const resolvedNextLeader = resolvedTrick
    ? playerMap.get(resolvedTrick.nextLeaderId)
    : undefined;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* ==================== TOP-LEFT TRUMP PEDESTAL (hidden on portrait: merged into Band 2 strip) ==================== */}
      {!portraitMode && (isPhoneLandscape ? (
        <div className="pointer-events-auto absolute top-1 left-2 z-20 flex items-center gap-1.5 rounded-full walnut-surface brass-frame px-2.5 py-1 text-[10px]">
          <span className="font-semibold text-[#d9c396] whitespace-nowrap">
            {isEn ? 'Trump' : '王牌'}
          </span>
          {state.trumpSuit ? (
            <span
              data-suit-pill="true"
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold text-[#faf3e2] whitespace-nowrap"
              style={{
                borderColor: `${SUIT_META[state.trumpSuit].colorHex}99`,
                backgroundColor: `${SUIT_META[state.trumpSuit].darkHex}cc`,
              }}
            >
              <SuitCrest suit={state.trumpSuit} size={10} className="text-white shrink-0" />
              <span>{getSuitName(state.trumpSuit, lang)}</span>
              {state.trumpCard?.kind === 'number' && (
                <span className="font-mono-num opacity-90">{state.trumpCard.rank}</span>
              )}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/35 bg-[#122620]/90 px-2 py-0.5 font-semibold text-[#d6c7a7] whitespace-nowrap">
              <NoTrumpCrest size={10} />
              <span>{isEn ? 'No Trump' : '无王牌'}</span>
            </span>
          )}
          {(state.phase === 'playing' || state.phase === 'trick_resolve') && (
            <>
              <span aria-hidden="true" className="h-3 w-px bg-[#c99c4a]/40" />
              {state.ledSuit ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#f5dfab] whitespace-nowrap">
                  <SuitCrest suit={state.ledSuit} size={10} />
                  <span>
                    {isEn ? `Led ${getSuitRace(state.ledSuit, 'en')}` : `领 ${SUIT_META[state.ledSuit].raceZh}`}
                  </span>
                </span>
              ) : (
                <span className="font-medium text-[#d6c7a7] whitespace-nowrap">
                  {isEn ? 'Free Lead' : '自由出牌'}
                </span>
              )}
            </>
          )}
        </div>
      ) : (
      <div className="pointer-events-auto absolute top-2 left-2.5 z-20 flex flex-col items-center rounded-xl walnut-surface brass-frame px-2.5 py-1.5 min-w-[106px]">
        <span className="mb-1 text-[10px] font-semibold tracking-wider text-[#d9c396]">
          {isEn ? 'Trump' : '本轮王牌'}
        </span>
        <div className="relative flex items-center justify-center">
          {state.trumpCard ? (
            <div className="transition-transform duration-200 hover:scale-[1.35] hover:z-40 origin-top-left cursor-zoom-in">
              <PlayingCard
                card={state.trumpCard}
                size={viewportH < 760 ? 'xs' : 'sm'}
                styleMode={state.config.cardStyle}
                isTrump={trumpCardIsSuitNumber}
              />
            </div>
          ) : (
            <div
              className={`flex flex-col items-center justify-center gap-1 rounded-[8px] border border-dashed border-[#c99c4a]/40 bg-[#0b1f1a]/80 px-1 text-center ${
                viewportH < 760 ? 'h-16 w-11' : 'h-24 w-16'
              }`}
            >
              <NoTrumpCrest size={viewportH < 760 ? 20 : 26} />
              <span className="text-[9px] font-medium leading-tight text-[#b7a685]">
                {isEn ? 'None' : '无翻牌'}
              </span>
            </div>
          )}
        </div>

        {/* Active Trump Suit Badge (untruncated full race name) */}
        <div className="mt-1.5 w-full">
          {state.trumpSuit ? (
            <div
              data-suit-pill="true"
              className="flex items-center justify-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold text-[#faf3e2] whitespace-nowrap"
              style={{
                borderColor: `${SUIT_META[state.trumpSuit].colorHex}99`,
                backgroundColor: `${SUIT_META[state.trumpSuit].darkHex}cc`,
              }}
              title={
                isEn
                  ? `Trump Suit: ${getSuitName(state.trumpSuit, 'en')}`
                  : `本轮王牌：${SUIT_META[state.trumpSuit].nameZh}`
              }
            >
              <SuitCrest
                suit={state.trumpSuit}
                size={12}
                className="text-white shrink-0"
              />
              <span>{getSuitName(state.trumpSuit, lang)}</span>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-1 rounded-md border border-[#c99c4a]/35 bg-[#122620]/90 px-2 py-0.5 text-[10px] font-semibold text-[#d6c7a7] whitespace-nowrap">
              <NoTrumpCrest size={12} />
              <span>{isEn ? 'No Trump' : '无王牌'}</span>
            </div>
          )}
        </div>

        {/* Werewolf swap or Dealer trump-choice annotation */}
        {werewolfHolder ? (
          <div
            title={
              isEn
                ? `${getPlayerDisplayName(werewolfHolder, 'en')} swapped Werewolf and chose trump`
                : `${werewolfHolder.name} 使用狼人互换并指定王牌`
            }
            className="mt-1 inline-flex items-center gap-1 rounded-full border border-violet-400/50 bg-violet-950/80 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200"
          >
            <SpecialCrest kind="werewolf" size={10} />
            <span>{isEn ? 'Werewolf' : '狼人换王'}</span>
          </div>
        ) : trumpChooser ? (
          <div
            title={
              isEn
                ? `Trump chosen by dealer ${getPlayerDisplayName(trumpChooser, 'en')}`
                : `由发牌人 ${trumpChooser.name} 指定王牌`
            }
            className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#e2be76]/55 bg-[#463110]/85 px-1.5 py-0.5 text-[9px] font-semibold text-[#f5dfab]"
          >
            <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
            <span>{isEn ? 'Dealer Pick' : '庄家定王'}</span>
          </div>
        ) : null}
      </div>
      ))}

      {/* ==================== ROUND & BGA BID-BALANCE PILL (hidden on portrait: merged into Band 2 strip) ==================== */}
      {!portraitMode && (
      <div
        className={
          isPhoneLandscape
            ? 'pointer-events-auto absolute top-1 right-2 z-20'
            : 'pointer-events-auto absolute top-2 left-1/2 z-20 -translate-x-1/2 max-w-[calc(100%-240px)]'
        }
      >
        <div
          className={`flex items-center rounded-full walnut-surface brass-frame text-[#f4ead4] ${
            isPhoneLandscape ? 'gap-1.5 px-2.5 py-1 text-[10px]' : 'gap-2 px-3.5 py-1.5 text-xs'
          }`}
        >
          <span className="font-mono-num font-semibold tracking-tight whitespace-nowrap text-[#f5dfab]">
            {isPhoneLandscape
              ? isEn
                ? `R${state.roundIndex + 1}/${state.roundSchedule.length} · ${cardsDealt}c · T${state.trickNumber}`
                : `R${state.roundIndex + 1}/${state.roundSchedule.length} · ${cardsDealt}张 · 墩${state.trickNumber}`
              : isEn
                ? `Round ${state.roundIndex + 1}/${state.roundSchedule.length} · ${cardsDealt} ${cardsDealt === 1 ? 'Card' : 'Cards'} · Trick ${state.trickNumber}`
                : `第 ${state.roundIndex + 1}/${state.roundSchedule.length} 轮 · ${cardsDealt} 张 · 第 ${state.trickNumber} 墩`}
          </span>

          <span
            aria-hidden="true"
            className="h-3.5 w-px shrink-0 bg-[#c99c4a]/40"
          />

          {isSecretUnrevealed ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-violet-200">
              <EyeOff className="h-3.5 w-3.5 text-violet-300" />
              <span>{isEn ? 'Secret Bids · Reveal at Scoring' : '绝密叫分模式 · 轮末揭晓'}</span>
            </span>
          ) : isHiddenUnrevealed ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold text-[#f5dfab]">
              <Lock className="h-3.5 w-3.5 text-[#e2be76]" />
              <span className="font-mono-num">
                {isEn
                  ? `Hidden Bids (${submittedCount}/${playerCount})`
                  : `隐藏叫分中 (${submittedCount}/${playerCount})`}
              </span>
            </span>
          ) : showOpenBidBalance ? (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono-num text-[11px] text-[#ded1b4]">
                {isEn ? 'Bids ' : '已叫总和 '}
                <strong className="font-bold text-[#fff3d1]">{totalBids}</strong>{' '}
                / {cardsDealt}
              </span>
              {bidDiff > 0 ? (
                <span className="rounded-full border border-amber-500/65 bg-rose-950/90 px-2 py-0.5 font-mono-num text-[10px] font-bold leading-none text-amber-200">
                  {isEn ? `Over +${bidDiff}` : `超叫 +${bidDiff}`}
                </span>
              ) : bidDiff < 0 ? (
                <span className="rounded-full border border-sky-400/60 bg-blue-950/90 px-2 py-0.5 font-mono-num text-[10px] font-bold leading-none text-sky-200">
                  {isEn ? `Under ${bidDiff}` : `欠叫 ${bidDiff}`}
                </span>
              ) : (
                <span className="rounded-full border border-[#e2be76]/75 bg-emerald-950/90 px-2 py-0.5 text-[10px] font-bold leading-none text-emerald-200">
                  {isEn ? 'Even' : '平叫'}
                </span>
              )}
            </div>
          ) : (
            <span className="whitespace-nowrap text-[11px] text-[#b9a888]">
              {isEn ? 'Awaiting bids' : '等待本轮叫分'}
            </span>
          )}

          {onToggleLastTrick && state.lastCompletedTrick && (
            <>
              <span
                aria-hidden="true"
                className="h-3.5 w-px shrink-0 bg-[#c99c4a]/35"
              />
              <button
                type="button"
                onClick={onToggleLastTrick}
                title={isEn ? 'Inspect last trick in Side Panel' : '在实况面板中查看上一墩'}
                className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/45 bg-[#123027]/85 px-2 py-0.5 text-[10px] font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#1a4337]"
              >
                <History className="h-3 w-3" />
                <span>{isEn ? 'Last' : '上一墩'}</span>
              </button>
            </>
          )}
        </div>
      </div>
      )}

      {/* Portrait Led-Suit Pill pinned cleanly at the top edge of Band 4 */}
      {portraitMode &&
        (state.phase === 'playing' || state.phase === 'trick_resolve') && (
          <div className="pointer-events-auto absolute top-1 left-1/2 z-20 -translate-x-1/2">
            {state.ledSuit ? (
              <div
                className="lead-suit-pill inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold text-[#faf3e2] shadow-md backdrop-blur-xs"
                style={{
                  borderColor: `${SUIT_META[state.ledSuit].colorHex}b3`,
                }}
              >
                <SuitCrest suit={state.ledSuit} size={11} />
                <span className="whitespace-nowrap">
                  {isEn
                    ? `Led: ${getSuitName(state.ledSuit, 'en')}`
                    : `领出：${SUIT_META[state.ledSuit].nameZh}`}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/45 bg-[#0b1f1a]/88 px-2.5 py-0.5 text-[10px] font-medium text-[#dfd2b6] shadow-md">
                <Compass className="h-2.5 w-2.5 text-[#e2be76]" />
                <span className="whitespace-nowrap">
                  {isEn ? 'Free Lead' : '自由出牌'}
                </span>
              </div>
            )}
          </div>
        )}

      {/* ==================== CENTER BRASS COMPASS RING & PLAYED TRICK ARENA ==================== */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center ${
          portraitMode
            ? `top-[53%] w-[264px] h-[236px] ${
                viewportH < 660 ? 'scale-[0.84]' : viewportH < 720 && playerCount >= 5 ? 'scale-[0.9]' : ''
              }`
            : isPhoneLandscape
              ? 'top-[69%] w-[260px] h-[132px] scale-[0.64]'
              : 'top-[56%] w-[360px] h-[256px] sm:w-[430px] sm:h-[284px] lg:w-[496px] lg:h-[328px]'
        }`}
      >
        {/* Etched Brass Compass-Rose Ring on Emerald Baize */}
        <svg
          viewBox="0 0 320 320"
          aria-hidden="true"
          className={`compass-rose-svg pointer-events-none absolute opacity-30 ${
            portraitMode
              ? 'h-[196px] w-[196px]'
              : 'h-[250px] w-[250px] sm:h-[288px] sm:w-[288px] lg:h-[318px] lg:w-[318px]'
          }`}
        >
          <defs>
            <radialGradient id="compass-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#e2be76" stopOpacity="0.16" />
              <stop offset="72%" stopColor="#c99c4a" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#c99c4a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="160" cy="160" r="144" fill="url(#compass-glow)" />
          <circle
            cx="160"
            cy="160"
            r="142"
            fill="none"
            stroke="#d9b263"
            strokeWidth="1.2"
          />
          <circle
            cx="160"
            cy="160"
            r="134"
            fill="none"
            stroke="#c99c4a"
            strokeWidth="0.7"
            strokeDasharray="4 6"
          />
          <circle
            cx="160"
            cy="160"
            r="88"
            fill="none"
            stroke="#c99c4a"
            strokeWidth="0.65"
            strokeDasharray="2 5"
          />
          {/* Cardinal diamond compass points */}
          <polygon points="160,10 165,24 160,30 155,24" fill="#e2be76" />
          <polygon points="160,310 165,296 160,290 155,296" fill="#e2be76" />
          <polygon points="10,160 24,155 30,160 24,165" fill="#e2be76" />
          <polygon points="310,160 296,155 290,160 296,165" fill="#e2be76" />
          {/* Intercardinal etched ticks */}
          <line
            x1="56"
            y1="56"
            x2="72"
            y2="72"
            stroke="#c99c4a"
            strokeWidth="1"
          />
          <line
            x1="264"
            y1="56"
            x2="248"
            y2="72"
            stroke="#c99c4a"
            strokeWidth="1"
          />
          <line
            x1="56"
            y1="264"
            x2="72"
            y2="248"
            stroke="#c99c4a"
            strokeWidth="1"
          />
          <line
            x1="264"
            y1="264"
            x2="248"
            y2="248"
            stroke="#c99c4a"
            strokeWidth="1"
          />
        </svg>

        {/* Led Suit Status Indicator at top edge of compass ring (handled externally on portrait & phoneLandscape) */}
        {!portraitMode && !isPhoneLandscape && (state.phase === 'playing' || state.phase === 'trick_resolve') && (
          <div className="pointer-events-auto absolute -top-2 left-1/2 z-20 -translate-x-1/2">
            {state.ledSuit ? (
              <div
                className="lead-suit-pill inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-semibold text-[#faf3e2] shadow-md backdrop-blur-xs"
                style={{
                  borderColor: `${SUIT_META[state.ledSuit].colorHex}b3`,
                }}
              >
                <SuitCrest suit={state.ledSuit} size={13} />
                <span className="whitespace-nowrap">
                  {isEn
                    ? `Led Suit: ${getSuitName(state.ledSuit, 'en')}`
                    : `领出花色：${SUIT_META[state.ledSuit].nameZh}`}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#c99c4a]/45 bg-[#0b1f1a]/88 px-3 py-0.5 text-[11px] font-medium text-[#dfd2b6] shadow-md">
                <Compass className="h-3 w-3 text-[#e2be76]" />
                <span className="whitespace-nowrap">
                  {isEn ? 'Free Lead' : '自由出牌'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Played Cards Animated From Each Player's Seat Direction */}
        <div className="relative flex items-center justify-center w-full h-full">
          <AnimatePresence>
            {state.currentTrick.map((play, idx) => {
              const player = playerMap.get(play.playerId);
              const seatIdx = player?.seatIndex ?? 0;
              const relSeat =
                (seatIdx - humanIndex + playerCount) % playerCount;

              const slot = portraitMode
                ? getPortraitTrickSlotPlacement(playerCount, relSeat)
                : getTrickSlotPlacement(
                    playerCount,
                    relSeat,
                    cardWidthPx,
                    cardTotalHeightPx,
                  );

              const origin = seatPositions[play.playerId] ?? {
                xPct: 50,
                yPct: 92,
              };
              // Vector pointing from center toward player's seat for natural flight entry
              const fromX = portraitMode
                ? Math.round(slot.x * 1.25)
                : Math.round((origin.xPct - 50) * 3.8);
              const fromY = portraitMode
                ? relSeat === 0
                  ? 135
                  : -135
                : Math.round((origin.yPct - 56) * 2.8);

              const isWinningPlay = Boolean(
                liveEval &&
                  !liveEval.wasBombed &&
                  liveEval.winnerId === play.playerId,
              );
              const isLeadCard = idx === 0;

              return (
                <motion.div
                  key={`${state.roundIndex}-${state.trickNumber}-${play.playerId}-${play.card.id}`}
                  initial={{
                    x: fromX,
                    y: fromY,
                    scale: 0.72,
                    opacity: 0,
                    rotate: slot.rotate * 2,
                  }}
                  animate={{
                    x: slot.x,
                    y: slot.y,
                    scale: 1,
                    opacity: 1,
                    rotate: slot.rotate,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.68,
                    transition: { duration: 0.2 },
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 460,
                    damping: 32,
                  }}
                  style={{ zIndex: isWinningPlay ? 22 : 10 + idx }}
                  className="pointer-events-auto absolute flex flex-col items-center"
                >
                  <PlayingCard
                    card={play.card}
                    options={play.options}
                    size={trickCardSize}
                    styleMode={state.config.cardStyle}
                    isTrump={isPlayTrump(play, state)}
                    isWinning={isWinningPlay}
                  />

                  {/* Crisp player nameplate directly underneath each played card */}
                  <div
                    className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-[2px] text-[10px] font-semibold leading-none shadow-md max-w-[96px] ${
                      isWinningPlay
                        ? 'border-[#fde68a] bg-[#4b320d]/95 text-[#fff4d4]'
                        : 'border-[#c99c4a]/35 bg-[#120d09]/92 text-[#e6dac0]'
                    }`}
                  >
                    {isWinningPlay && (
                      <Crown className="h-2.5 w-2.5 shrink-0 text-[#fde68a]" />
                    )}
                    <span className="truncate">
                      {player ? getPlayerDisplayName(player, lang) : play.playerId}
                    </span>
                    {isLeadCard && !isWinningPlay && (
                      <span className="shrink-0 rounded bg-[#c99c4a]/25 px-1 text-[8px] text-[#e2be76]">
                        {isEn ? 'L' : '领'}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Atmospheric Floating Resolution Banner during trick_resolve */}
        <AnimatePresence>
          {resolvedTrick && (
            <motion.div
              key={`resolve-${state.roundIndex}-${resolvedTrick.trickNumber}`}
              initial={{ opacity: 0, y: 12, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.22 }}
              className={`pointer-events-auto absolute left-1/2 z-30 -translate-x-1/2 flex flex-col items-center gap-1 ${
                portraitMode ? 'bottom-0' : '-bottom-3'
              }`}
            >
              <div
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-bold shadow-[0_8px_24px_rgba(0,0,0,0.65)] ${
                  resolvedTrick.wasBombed
                    ? 'border-orange-400/80 bg-[#431807]/95 text-orange-100'
                    : resolvedTrick.hadDragonFairyInversion
                      ? 'border-sky-300/85 bg-[#0c324a]/95 text-sky-100'
                      : 'border-[#f5dfab]/85 bg-[#1b2e24]/95 text-[#fff2cc]'
                }`}
              >
                {resolvedTrick.wasBombed ? (
                  <>
                    <SpecialCrest kind="bomb" size={15} />
                    <span>
                      {isEn
                        ? `Bomb! Trick cancelled (${resolvedNextLeader ? getPlayerDisplayName(resolvedNextLeader, 'en') : 'Next'} leads)`
                        : `炸弹引爆 · 本墩作废（由 ${resolvedNextLeader?.name ?? '下一位'} 继续领出）`}
                    </span>
                  </>
                ) : resolvedTrick.hadDragonFairyInversion ? (
                  <>
                    <SpecialCrest kind="fairy" size={15} />
                    <span>
                      {isEn
                        ? `Fairy slays Dragon! ${resolvedWinner ? getPlayerDisplayName(resolvedWinner, 'en') : 'Winner'} wins the trick`
                        : `仙女逆转巨龙！${resolvedWinner?.name ?? '胜者'} 赢得本墩`}
                    </span>
                  </>
                ) : (
                  <>
                    <Trophy className="h-3.5 w-3.5 text-[#fde68a]" />
                    <span>
                      {isEn
                        ? `${resolvedWinner ? getPlayerDisplayName(resolvedWinner, 'en') : 'Winner'} won the trick`
                        : `${resolvedWinner?.name ?? '胜者'} 赢得本墩`}
                    </span>
                  </>
                )}
              </div>

              {(resolvedTrick.triggeredCloud ||
                resolvedTrick.triggeredJuggler) && (
                <div className="flex items-center gap-1.5">
                  {resolvedTrick.triggeredCloud && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/65 bg-sky-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200 shadow">
                      <SpecialCrest kind="cloud" size={11} />
                      <span>{isEn ? 'Cloud: Bid Adjust' : '云朵触发：待调整预测'}</span>
                    </span>
                  )}
                  {resolvedTrick.triggeredJuggler && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/65 bg-amber-950/90 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200 shadow">
                      <SpecialCrest kind="juggler" size={11} />
                      <span>{isEn ? 'Juggler: Pass Left' : '杂耍者触发：待向左传牌'}</span>
                    </span>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
