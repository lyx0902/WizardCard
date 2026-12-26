import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  EyeOff,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { isForesightRoundActive } from '../engine/gameReducer';
import type { Card, GameState, Player } from '../engine/types';
import { PlayingCard } from './PlayingCard';
import { SpecialCrest } from './SuitCrest';

export interface PlayerHandProps {
  state: GameState;
  humanPlayer: Player;
  legalCardIds: Set<string>;
  illegalReasons: Record<string, string | null>;
  isHumanTurnToPlay: boolean;
  isJugglerPassPending: boolean;
  selectedCardId: string | null;
  onCardClick: (card: Card) => void;
  onCardHover?: () => void;
}

export const PlayerHand: React.FC<PlayerHandProps> = ({
  state,
  humanPlayer,
  legalCardIds,
  illegalReasons,
  isHumanTurnToPlay,
  isJugglerPassPending,
  selectedCardId,
  onCardClick,
  onCardHover,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(960);
  const [viewportH, setViewportH] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900,
  );
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);

  useEffect(() => {
    const onResize = () => setViewportH(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    setContainerWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const hand = humanPlayer.hand;
  const count = hand.length;
  const foresightActive = isForesightRoundActive(state);
  const renderFaceDown = foresightActive && count > 0;

  // Responsive card dimensions so all 1..22 cards fit cleanly inside viewport
  const useMediumCards = viewportH < 780 || count > 15;
  const cardSize: 'md' | 'lg' = useMediumCards ? 'md' : 'lg';
  const cardW =
    state.config.cardStyle === 'original'
      ? useMediumCards
        ? 80
        : 98
      : useMediumCards
        ? 84
        : 104;

  const availableWidth = Math.max(300, containerWidth - 40);
  let marginLeft = 0;
  if (count > 1) {
    const preferredStep = count <= 7 ? cardW + 4 : Math.round(cardW * 0.72);
    const maxFitStep = (availableWidth - cardW) / (count - 1);
    const step = Math.max(24, Math.min(preferredStep, maxFitStep));
    marginLeft = Math.round(step - cardW);
  }

  const maxFanDeg = count <= 1 ? 0 : Math.min(6, (count - 1) * 0.75);
  const maxArchPx = count <= 2 ? 0 : Math.min(12, count * 0.75);

  const hoveredReason =
    hoveredCardId && isHumanTurnToPlay && !isJugglerPassPending
      ? illegalReasons[hoveredCardId] ?? null
      : null;

  return (
    <div
      ref={containerRef}
      className="relative flex w-full flex-col items-center justify-end px-4 pb-3 pt-0.5 select-none"
    >
      {/* Contextual Gilded Action Banners (Foresight / Juggler / Illegal Reason Hover) */}
      <div className="mb-1.5 flex min-h-[24px] items-center justify-center">
        {isJugglerPassPending ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/75 bg-gradient-to-r from-[#4b1d5a]/95 via-[#5d2648]/95 to-[#6b3b0f]/95 px-3.5 py-1 text-xs font-bold text-amber-100 shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
            <SpecialCrest kind="juggler" size={14} />
            <ArrowLeftRight className="h-3.5 w-3.5 text-violet-200" />
            <span>杂耍者生效：请选择 1 张手牌暗传给左手边玩家</span>
          </div>
        ) : renderFaceDown ? (
          isHumanTurnToPlay ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#fde68a]/85 bg-[#47300d]/95 px-3.5 py-1 text-xs font-bold text-[#fff4d4] shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
              <Sparkles className="h-3.5 w-3.5 text-[#fde68a]" />
              <span>预见模式 · 点击打出你的盲牌</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e2be76]/70 bg-[#251a0d]/92 px-3.5 py-1 text-xs font-semibold text-[#f5dfab] shadow-md">
              <EyeOff className="h-3.5 w-3.5 text-[#e2be76]" />
              <span>预见模式 · 首轮盲牌：请根据对手明牌预测墩数</span>
            </div>
          )
        ) : hoveredReason ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/70 bg-rose-950/92 px-3 py-0.5 text-[11px] font-semibold text-rose-100 shadow-md">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-300" />
            <span>{hoveredReason}</span>
          </div>
        ) : null}
      </div>

      {/* Fanned Hand Container */}
      <div
        className={`relative flex items-end justify-center w-full ${
          viewportH < 740 ? 'min-h-[118px]' : 'min-h-[132px]'
        }`}
      >
        {count === 0 ? (
          <div className="flex h-[108px] items-center justify-center rounded-xl border border-dashed border-[#c99c4a]/40 bg-[#081d17]/70 px-6 text-xs font-medium text-[#d1c4a6]">
            本轮手牌已全部打出
          </div>
        ) : (
          <div className="flex items-end justify-center pb-1">
            {hand.map((card, idx) => {
              const t = count === 1 ? 0 : (idx / (count - 1)) * 2 - 1; // -1..+1
              const rotateDeg = Number((t * maxFanDeg).toFixed(2));
              const archY = Math.round(t * t * maxArchPx);

              const isLegal = isJugglerPassPending
                ? true
                : isHumanTurnToPlay
                  ? legalCardIds.has(card.id)
                  : false;

              const isDisabled =
                !isJugglerPassPending && isHumanTurnToPlay && !isLegal;

              const disabledReason = isDisabled
                ? illegalReasons[card.id] ?? '当前必须跟出领出花色'
                : null;

              const isTrumpCard =
                !renderFaceDown &&
                state.trumpSuit !== null &&
                card.kind === 'number' &&
                card.suit === state.trumpSuit;

              const isSelected = selectedCardId === card.id;
              const isHovered = hoveredCardId === card.id;
              const canInteract = isJugglerPassPending || isHumanTurnToPlay;

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, y: 24, scale: 0.9 }}
                  animate={{
                    opacity: 1,
                    y: isSelected ? archY - 12 : isHovered && !isDisabled ? archY - 8 : archY,
                    rotate: isHovered || isSelected ? 0 : rotateDeg,
                    scale: 1,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 28,
                  }}
                  style={{
                    marginLeft: idx === 0 ? 0 : marginLeft,
                    zIndex: isSelected ? 45 : isHovered ? 40 : idx + 1,
                    transformOrigin: 'bottom center',
                  }}
                  onMouseEnter={() => {
                    setHoveredCardId(card.id);
                    if (onCardHover) onCardHover();
                  }}
                  onMouseLeave={() => {
                    setHoveredCardId((prev) => (prev === card.id ? null : prev));
                  }}
                  className="relative shrink-0"
                >
                  <PlayingCard
                    card={card}
                    faceDown={renderFaceDown}
                    size={cardSize}
                    styleMode={state.config.cardStyle}
                    playable={isLegal}
                    disabled={isDisabled}
                    disabledReason={disabledReason}
                    selected={isSelected}
                    isTrump={isTrumpCard}
                    isWinning={
                      isJugglerPassPending || (renderFaceDown && isHumanTurnToPlay)
                    }
                    onClick={canInteract ? () => onCardClick(card) : undefined}
                    className={
                      !canInteract && !isSelected
                        ? 'transition-transform duration-150'
                        : ''
                    }
                  />
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
