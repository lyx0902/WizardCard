import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BrainCircuit,
  Check,
  Crown,
  Hourglass,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getSortedStandings } from '../engine/scoring';
import type { GameState, Player } from '../engine/types';
import {
  getPlayerDisplayName,
  localizeThoughtSummary,
  useLanguage,
} from '../i18n';
import { CharacterAvatar } from './CharacterAvatar';
import { PlayingCard } from './PlayingCard';

export interface OnlineSeatDisplayInfo {
  isHost?: boolean;
  connected: boolean;
  aiTakeover?: boolean;
  canToggleTakeover?: boolean;
  onToggleTakeover?: () => void;
}

export interface PlayerSeatProps {
  player: Player;
  state: GameState;
  personaLabel?: string;
  isCurrentTurn: boolean;
  isDealer: boolean;
  isTrickWinner?: boolean;
  showVisibleForesightCard: boolean;
  showAiThought: boolean;
  onlineSeatInfo?: OnlineSeatDisplayInfo;
  onHoverPlaySound?: () => void;
  compact?: boolean;
  ultraCompact?: boolean;
  portraitTile?: boolean;
  seatAlign?: 'left' | 'center' | 'right';
}

function getPlayerRank(players: readonly Player[], playerId: string): number {
  const standings = getSortedStandings(players);
  const idx = standings.findIndex((p) => p.id === playerId);
  if (idx === -1) return players.length;
  const targetScore = standings[idx].score;
  // Shared rank on tied scores
  let rank = 1;
  for (let i = 0; i < idx; i += 1) {
    if (standings[i].score > targetScore) {
      rank = i + 2;
    }
  }
  return rank;
}

export const PlayerSeat: React.FC<PlayerSeatProps> = ({
  player,
  state,
  personaLabel,
  isCurrentTurn,
  isDealer,
  isTrickWinner = false,
  showVisibleForesightCard,
  showAiThought,
  onlineSeatInfo,
  onHoverPlaySound,
  compact = false,
  ultraCompact = false,
  portraitTile = false,
  seatAlign = 'center',
}) => {
  const { lang, isEn } = useLanguage();
  const displayName = getPlayerDisplayName(player, lang);
  const rank = useMemo(
    () => getPlayerRank(state.players, player.id),
    [state.players, player.id],
  );

  // Track speech bubble expiry smoothly so expired bubbles auto-fade
  const rawBubble = state.chatBubble[player.id];
  const [bubbleVisible, setBubbleVisible] = useState<boolean>(() =>
    Boolean(rawBubble && rawBubble.expiresAt > Date.now()),
  );

  useEffect(() => {
    if (!rawBubble) {
      setBubbleVisible(false);
      return;
    }
    const remaining = rawBubble.expiresAt - Date.now();
    if (remaining <= 0) {
      setBubbleVisible(false);
      return;
    }
    setBubbleVisible(true);
    const timer = window.setTimeout(() => {
      setBubbleVisible(false);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [rawBubble]);

  const isRoundFinished =
    state.phase === 'round_summary' || state.phase === 'game_over';
  const hasSubmittedBid =
    player.id in state.bidsSubmitted ||
    Boolean(state.hiddenBidSubmittedIds?.includes(player.id));
  const isSecretPending = !state.bidsRevealed && !isRoundFinished;

  // Trick progress status pill
  let progressBadge: React.ReactNode;
  if (isSecretPending) {
    if (hasSubmittedBid) {
      progressBadge = (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/55 bg-[#2a1d3e]/85 px-2 py-0.5 text-[10px] font-semibold text-[#f5dfab]">
          <Lock className="h-2.5 w-2.5 shrink-0 text-[#e2be76]" />
          <span>{isEn ? 'Bid' : '已叫'}</span>
        </span>
      );
    } else if (
      state.phase === 'bidding' &&
      (isCurrentTurn || state.config.biddingVisibility !== 'open')
    ) {
      progressBadge = (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/75 px-2 py-0.5 text-[10px] font-medium text-amber-200">
          <Hourglass className="h-2.5 w-2.5 shrink-0 animate-pulse text-amber-300" />
          <span>{isEn ? 'Thinking...' : '思考中...'}</span>
        </span>
      );
    } else {
      progressBadge = (
        <span className="inline-flex items-center rounded-full border border-[#c99c4a]/30 bg-[#0d221c]/80 px-2 py-0.5 text-[10px] font-medium text-[#b9aa8c]">
          {isEn ? 'Waiting' : '待叫分'}
        </span>
      );
    }
  } else if (player.bid !== null) {
    const exactHit = player.tricksWon === player.bid;
    const underBid = player.tricksWon < player.bid;

    const pillTone = exactHit
      ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100 shadow-[0_0_10px_rgba(52,211,153,0.22)]'
      : underBid
        ? 'border-amber-400/60 bg-amber-950/75 text-amber-100'
        : 'border-rose-500/80 bg-rose-950/85 text-rose-100';

    progressBadge = (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none ${pillTone}`}
      >
        {exactHit && <Check className="h-2.5 w-2.5 shrink-0 text-emerald-300" />}
        {!exactHit && !underBid && (
          <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-rose-300" />
        )}
        <span className="font-mono-num whitespace-nowrap">
          {isEn
            ? `Won ${player.tricksWon}/${player.bid}`
            : `已吃 ${player.tricksWon} / 叫 ${player.bid}`}
        </span>
      </span>
    );
  } else if (state.phase === 'bidding' && isCurrentTurn) {
    progressBadge = (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/55 bg-amber-950/75 px-2 py-0.5 text-[10px] font-medium text-amber-200">
        <Hourglass className="h-2.5 w-2.5 shrink-0 animate-pulse text-amber-300" />
        <span>{isEn ? 'Thinking...' : '思考中...'}</span>
      </span>
    );
  } else {
    progressBadge = (
      <span className="inline-flex items-center rounded-full border border-[#c99c4a]/30 bg-[#0d221c]/80 px-2 py-0.5 text-[10px] font-medium text-[#b9aa8c]">
        {isEn ? 'Waiting' : '待叫分'}
      </span>
    );
  }

  const scoreColorClass =
    player.score > 0
      ? 'text-emerald-300'
      : player.score < 0
        ? 'text-rose-400'
        : 'text-[#e8dcbf]';

  const hasForesightCard =
    showVisibleForesightCard && player.hand.length === 1;
  const foresightCard = hasForesightCard ? player.hand[0] : undefined;
  const isForesightTrump = Boolean(
    foresightCard &&
      state.trumpSuit !== null &&
      foresightCard.kind === 'number' &&
      foresightCard.suit === state.trumpSuit,
  );

  const effectiveHandCount =
    player.hand.length > 0 ? player.hand.length : (player.handCount ?? 0);
  const visibleBackSlivers = Math.min(7, effectiveHandCount);
  const thought = state.lastAiThought[player.id];

  // Place foresight card on the inward side of right-aligned seats so it never clips off the right edge
  const foresightOnLeft = seatAlign === 'right';

  const cardSurfaceClasses = [
    'relative rounded-xl walnut-surface transition-all duration-200',
    ultraCompact
      ? 'w-[144px] px-2 py-1'
      : compact
        ? 'w-[180px] px-2.5 py-1.5'
        : 'w-[210px] px-3 py-2',
    isTrickWinner
      ? 'border border-[#fde68a] shadow-[0_0_0_1px_rgba(253,230,138,0.6),0_0_20px_rgba(226,190,118,0.45),0_10px_24px_rgba(0,0,0,0.55)]'
      : isCurrentTurn
        ? 'border border-[#e2be76] shadow-[0_0_0_1px_rgba(226,190,118,0.45),0_0_18px_rgba(201,156,74,0.32),0_10px_22px_rgba(0,0,0,0.52)]'
        : 'brass-frame',
  ].join(' ');

  const foresightNode = hasForesightCard && foresightCard && (
    <motion.div
      initial={{ opacity: 0, scale: 0.85, y: -4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="relative flex flex-col items-center shrink-0"
    >
      <PlayingCard
        card={foresightCard}
        size="sm"
        styleMode={state.config.cardStyle}
        isTrump={isForesightTrump}
        onMouseEnter={onHoverPlaySound}
        className="hover:scale-110 transition-transform duration-150 z-20"
      />
      <span className="mt-0.5 rounded-full border border-[#e2be76]/60 bg-[#1a120b]/92 px-1.5 py-[1px] text-[9px] font-semibold tracking-wider text-[#f5dfab] shadow">
        {isEn ? 'Open' : '明牌'}
      </span>
    </motion.div>
  );

  // Dedicated zero-overlap equal-width tile for mobile portrait opponent dock
  if (portraitTile) {
    let miniBidBadge: React.ReactNode;
    if (isSecretPending) {
      miniBidBadge = hasSubmittedBid ? (
        <span className="inline-flex items-center gap-0.5 rounded-full border border-[#c99c4a]/55 bg-[#2a1d3e]/85 px-1.5 py-[1px] text-[9px] font-semibold text-[#f5dfab]">
          <Lock className="h-2.5 w-2.5 shrink-0 text-[#e2be76]" />
          <span>{isEn ? 'Bid' : '已叫'}</span>
        </span>
      ) : (
        <span className="inline-flex items-center rounded-full border border-[#c99c4a]/30 bg-[#0d221c]/80 px-1.5 py-[1px] text-[9px] font-medium text-[#b9aa8c]">
          {state.phase === 'bidding' && (isCurrentTurn || state.config.biddingVisibility !== 'open')
            ? isEn ? '…' : '思考'
            : isEn ? 'Wait' : '待叫'}
        </span>
      );
    } else if (player.bid !== null) {
      const exactHit = player.tricksWon === player.bid;
      const underBid = player.tricksWon < player.bid;
      const tone = exactHit
        ? 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100'
        : underBid
          ? 'border-amber-400/60 bg-amber-950/75 text-amber-100'
          : 'border-rose-500/80 bg-rose-950/85 text-rose-100';
      miniBidBadge = (
        <span className={`inline-flex items-center gap-0.5 rounded-full border px-1.5 py-[1px] font-mono-num text-[9px] font-bold leading-none ${tone}`}>
          {exactHit && <Check className="h-2.5 w-2.5 shrink-0 text-emerald-300" />}
          {!exactHit && !underBid && (
            <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-rose-300" />
          )}
          <span>
            {player.tricksWon}/{player.bid}
          </span>
        </span>
      );
    } else {
      miniBidBadge = (
        <span className="inline-flex items-center rounded-full border border-[#c99c4a]/30 bg-[#0d221c]/80 px-1.5 py-[1px] text-[9px] font-medium text-[#b9aa8c]">
          {state.phase === 'bidding' && isCurrentTurn
            ? isEn ? 'Bid…' : '思考'
            : isEn ? 'Wait' : '待叫'}
        </span>
      );
    }

    return (
      <div className="relative w-full min-w-0 select-none">
        <div
          className={`relative w-full rounded-xl walnut-surface px-2 py-1.5 transition-all duration-200 ${
            isTrickWinner
              ? 'border border-[#fde68a] shadow-[0_0_12px_rgba(226,190,118,0.42)]'
              : isCurrentTurn
                ? 'border border-[#e2be76] shadow-[0_0_10px_rgba(201,156,74,0.3)]'
                : 'brass-frame'
          }`}
        >
          {isTrickWinner && (
            <div className="pointer-events-none absolute -top-2 right-1.5 z-20 inline-flex items-center gap-0.5 rounded-full border border-[#fff2c2] bg-[#5c3d0c] px-1.5 py-[1px] text-[8px] font-bold text-[#fff4d4] shadow">
              <Trophy className="h-2 w-2 text-[#fde68a]" />
              <span>{isEn ? 'Win' : '赢'}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 min-w-0">
            <CharacterAvatar
              avatarKey={player.personaId ?? 'player'}
              name={displayName}
              accentColor={player.accentColor}
              size="xs"
              isActive={isCurrentTurn}
              isDealer={isDealer}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-bold leading-tight text-[#f7eed8]">
                  {displayName}
                </span>
                <span className={`shrink-0 font-num text-[11px] font-bold leading-none ${scoreColorClass}`}>
                  {player.score > 0 ? `+${player.score}` : player.score}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-1">
                {miniBidBadge}
                <span className="shrink-0 font-mono-num text-[9px] font-semibold text-[#cbb894]">
                  {isEn ? `${effectiveHandCount}c` : `${effectiveHandCount}张`}
                </span>
              </div>
            </div>

            {hasForesightCard && foresightCard && (
              <div className="shrink-0">
                <PlayingCard
                  card={foresightCard}
                  size="xs"
                  styleMode={state.config.cardStyle}
                  isTrump={isForesightTrump}
                />
              </div>
            )}
          </div>

          {onlineSeatInfo?.canToggleTakeover &&
            (!onlineSeatInfo.connected || onlineSeatInfo.aiTakeover) && (
              <div className="mt-1 flex justify-end">
                <button
                  type="button"
                  onClick={onlineSeatInfo.onToggleTakeover}
                  className={`rounded border px-1.5 py-[1px] text-[9px] font-semibold ${
                    onlineSeatInfo.aiTakeover
                      ? 'border-violet-300/75 bg-violet-950/80 text-violet-100'
                      : 'border-amber-400/70 bg-amber-950/75 text-amber-100'
                  }`}
                >
                  {onlineSeatInfo.aiTakeover
                    ? isEn ? 'End AI' : '取消托管'
                    : isEn ? 'AI Bot' : 'AI 托管'}
                </button>
              </div>
            )}
        </div>

        {/* Non-blocking portrait bubble floats neatly below the opponent tile */}
        <AnimatePresence>
          {bubbleVisible && rawBubble?.text && (
            <motion.div
              key={`${player.id}-${rawBubble.expiresAt}`}
              initial={{ opacity: 0, y: -3, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -3, scale: 0.94 }}
              transition={{ duration: 0.16 }}
              className="pointer-events-none absolute top-full mt-1 left-1/2 -translate-x-1/2 z-30 w-max max-w-[140px] rounded-lg border border-[#e2be76]/80 bg-[#faf3e2] px-2 py-0.5 text-[10px] font-medium leading-snug text-[#2a1d14] shadow-lg"
            >
              <span className="block line-clamp-2">{rawBubble.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center select-none">
      {/* Main row: Seat info card + optional inward-facing Foresight visible card */}
      <div className="relative flex items-center gap-2">
        {foresightOnLeft && foresightNode}

        <div className={cardSurfaceClasses}>
          {/* Trick winner crown ribbon */}
          {isTrickWinner && (
            <div className="pointer-events-none absolute -top-2.5 right-2 z-20 inline-flex items-center gap-1 rounded-full border border-[#fff2c2] bg-[#5c3d0c] px-2 py-0.5 text-[9px] font-bold text-[#fff4d4] shadow-md">
              <Trophy className="h-2.5 w-2.5 text-[#fde68a]" />
              <span>{isEn ? 'Won' : '赢墩'}</span>
            </div>
          )}

          {/* Top row: Avatar + Identity + Score/Rank */}
          <div className={`flex items-center ${ultraCompact ? 'gap-1.5' : 'gap-2'}`}>
            {!ultraCompact && (
              <CharacterAvatar
                avatarKey={player.personaId ?? 'player'}
                name={displayName}
                accentColor={player.accentColor}
                size={compact ? 'sm' : 'md'}
                isActive={isCurrentTurn}
                isDealer={isDealer}
              />
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  {ultraCompact && isDealer && (
                    <span className="shrink-0 rounded bg-[#4c3410] px-1 text-[9px] font-bold text-[#fde68a]">
                      {isEn ? 'D' : '庄'}
                    </span>
                  )}
                  <span
                    className={`truncate font-semibold leading-tight text-[#f7eed8] ${
                      ultraCompact ? 'text-[11px]' : compact ? 'text-xs' : 'text-[13px]'
                    }`}
                    title={displayName}
                  >
                    {displayName}
                  </span>
                </div>

                {ultraCompact ? (
                  <span
                    className={`shrink-0 font-num text-[11px] font-bold leading-none ${scoreColorClass}`}
                  >
                    {player.score > 0 ? `+${player.score}` : player.score}
                  </span>
                ) : (
                  <span
                    title={isEn ? `Rank #${rank}` : `当前第 ${rank} 名`}
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-[1px] font-mono-num text-[9px] font-bold leading-none ${
                      rank === 1 && player.score > 0
                        ? 'border border-[#e2be76]/70 bg-[#4c3410]/90 text-[#fde68a]'
                        : 'border border-[#c99c4a]/25 bg-[#121f1a]/80 text-[#bfb090]'
                    }`}
                  >
                    {rank === 1 && player.score > 0 && (
                      <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
                    )}
                    <span>#{rank}</span>
                  </span>
                )}
              </div>

              {!ultraCompact && (
                <div className="mt-0.5 flex items-center justify-between gap-1.5">
                  {player.isHuman ? (
                    <span className="inline-flex items-center gap-1 truncate text-[10px] leading-tight text-[#b7a582]">
                      {onlineSeatInfo ? (
                        <>
                          <span
                            className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                              onlineSeatInfo.aiTakeover
                                ? 'bg-violet-400'
                                : onlineSeatInfo.connected
                                  ? 'bg-emerald-400'
                                  : 'bg-amber-400 animate-pulse'
                            }`}
                          />
                          <span className="truncate">
                            {onlineSeatInfo.aiTakeover
                              ? isEn ? 'AI Takeover' : 'AI 托管中'
                              : !onlineSeatInfo.connected
                                ? isEn ? 'Reconnecting' : '重连中'
                                : onlineSeatInfo.isHost
                                  ? isEn ? 'Online Host' : '在线房主'
                                  : isEn ? 'Online Friend' : '在线好友'}
                          </span>
                        </>
                      ) : (
                        <span>{isEn ? 'Human Player' : '真人牌手'}</span>
                      )}
                    </span>
                  ) : personaLabel ? (
                    <span
                      className="truncate text-[10px] leading-tight text-[#b7a582]"
                      title={personaLabel}
                    >
                      {personaLabel}
                    </span>
                  ) : (
                    <span className="text-[10px] leading-tight text-[#8f8064]">
                      {isEn ? 'AI Player' : 'AI 牌手'}
                    </span>
                  )}

                  <span
                    className={`shrink-0 font-num font-bold leading-none ${
                      compact ? 'text-xs' : 'text-[13px]'
                    } ${scoreColorClass}`}
                  >
                    {player.score > 0 ? `+${player.score}` : player.score}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Host AI takeover pill when a human friend disconnects mid-game */}
          {onlineSeatInfo?.canToggleTakeover &&
            (!onlineSeatInfo.connected || onlineSeatInfo.aiTakeover) && (
              <div className="mt-1 flex items-center justify-end">
                <button
                  type="button"
                  onClick={onlineSeatInfo.onToggleTakeover}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                    onlineSeatInfo.aiTakeover
                      ? 'border-violet-300/75 bg-violet-950/80 text-violet-100 hover:bg-violet-900'
                      : 'border-amber-400/70 bg-amber-950/75 text-amber-100 hover:bg-amber-900'
                  }`}
                >
                  {onlineSeatInfo.aiTakeover
                    ? isEn ? 'End AI Takeover' : '取消 AI 托管'
                    : isEn ? 'Temp AI Takeover' : '临时 AI 托管'}
                </button>
              </div>
            )}

          {/* Bottom row: Bid/Trick progress pill + compact hand card fan */}
          <div className={`${ultraCompact ? 'mt-1 pt-1' : 'mt-1.5 pt-1.5'} flex items-center justify-between gap-1.5 border-t border-[#c99c4a]/20`}>
            {progressBadge}

            {!hasForesightCard ? (
              <div
                className="flex items-center gap-1.5 shrink-0"
                title={isEn ? `${effectiveHandCount} cards left` : `剩余手牌 ${effectiveHandCount} 张`}
              >
                {!ultraCompact && visibleBackSlivers > 0 && (
                  <div className="relative flex items-center h-4">
                    {Array.from({ length: visibleBackSlivers }).map((_, idx) => {
                      const mid = (visibleBackSlivers - 1) / 2;
                      const rot = (idx - mid) * 3.5;
                      return (
                        <span
                          key={idx}
                          aria-hidden="true"
                          style={{
                            marginLeft: idx === 0 ? 0 : -5,
                            transform: `rotate(${rot}deg)`,
                          }}
                          className="inline-block h-3.5 w-2.5 rounded-[2px] border border-[#d6ae63]/80 bg-gradient-to-b from-[#233a57] to-[#0e1a2c] shadow-[0_1px_2px_rgba(0,0,0,0.65)]"
                        />
                      );
                    })}
                  </div>
                )}
                <span className="font-mono-num text-[10px] font-semibold text-[#cbb894]">
                  {isEn ? `${effectiveHandCount}c` : `${effectiveHandCount}张`}
                </span>
              </div>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#e2be76]">
                <Sparkles className="h-2.5 w-2.5" />
                <span>{isEn ? 'Visible' : '预见'}</span>
              </span>
            )}
          </div>
        </div>

        {!foresightOnLeft && foresightNode}
      </div>

      {/* Optional compact AI Thought pill */}
      {showAiThought && !compact && thought?.summaryZh && (
        <div
          title={localizeThoughtSummary(thought.summaryZh, lang)}
          className={`mt-1 rounded-lg border border-emerald-400/35 bg-[#082019]/92 px-2 py-1 text-[10px] leading-snug text-emerald-100/95 shadow-[0_4px_12px_rgba(0,0,0,0.45)] backdrop-blur-xs ${
            seatAlign === 'center'
              ? 'hidden xl:block max-w-[220px]'
              : 'max-w-[208px]'
          }`}
        >
          <div className="flex items-center gap-1">
            <BrainCircuit className="h-3 w-3 shrink-0 text-emerald-300" />
            <span className="truncate">{localizeThoughtSummary(thought.summaryZh, lang)}</span>
          </div>
        </div>
      )}

      {/* Non-blocking temporary speech bubble (anchored cleanly away from center trick arena & lead-suit pill) */}
      <AnimatePresence>
        {bubbleVisible && rawBubble?.text && (
          <motion.div
            key={`${player.id}-${rawBubble.expiresAt}`}
            initial={{ opacity: 0, y: -4, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.92 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-none absolute z-30 w-max min-w-[124px] max-w-[192px] rounded-lg border border-[#e2be76]/80 bg-[#faf3e2] px-2.5 py-1 text-[11px] font-medium leading-snug text-[#2a1d14] shadow-[0_6px_18px_rgba(0,0,0,0.52)] ${
              seatAlign === 'center'
                ? ultraCompact
                  ? 'top-full mt-1 left-1/2 -translate-x-1/2 max-w-[172px] text-[10px]'
                  : 'left-full ml-2.5 top-1/2 -translate-y-1/2'
                : seatAlign === 'left'
                  ? 'left-0 bottom-full mb-1.5'
                  : 'right-0 bottom-full mb-1.5'
            }`}
          >
            <span className="block">{rawBubble.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
