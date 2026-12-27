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
import { useLanguage } from '../i18n';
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
  const { isEn } = useLanguage();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(960);
  const [viewportH, setViewportH] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900,
  );
  const [viewportW, setViewportW] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [armedCardId, setArmedCardId] = useState<string | null>(null);
  const [touchToastReason, setTouchToastReason] = useState<string | null>(null);
  const touchStartYRef = useRef<Record<string, number>>({});
  const toastTimerRef = useRef<number | null>(null);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

  useEffect(() => {
    const onResize = () => {
      setViewportH(window.innerHeight);
      setViewportW(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Clear armed touch selection whenever turn ends or hand changes
  useEffect(() => {
    if (!isHumanTurnToPlay && !isJugglerPassPending) {
      setArmedCardId(null);
    }
  }, [isHumanTurnToPlay, isJugglerPassPending, humanPlayer.hand.length]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showTouchToast = (msg: string) => {
    setTouchToastReason(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setTouchToastReason(null);
    }, 2200);
  };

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

  // Responsive card dimensions so all 1..22 cards fit cleanly on desktop, portrait phone, AND phone landscape
  const isPhoneLandscape = viewportH < 560;
  const isPortraitPhone = !isPhoneLandscape && viewportW < 680 && viewportH > viewportW;
  const useMediumCards = !isPhoneLandscape && !isPortraitPhone && (viewportH < 780 || count > 15);
  const cardSize: 'sm' | 'md' | 'lg' = isPhoneLandscape
    ? 'sm'
    : isPortraitPhone
      ? count > 10
        ? 'sm'
        : 'md'
      : useMediumCards
        ? 'md'
        : 'lg';
  const cardW =
    cardSize === 'sm'
      ? state.config.cardStyle === 'original'
        ? 60
        : 64
      : cardSize === 'md'
        ? state.config.cardStyle === 'original'
          ? 80
          : 84
        : state.config.cardStyle === 'original'
          ? 98
          : 104;

  const availableWidth = Math.max(
    260,
    containerWidth - (isPhoneLandscape ? 24 : isPortraitPhone ? 16 : 40),
  );
  let marginLeft = 0;
  if (count > 1) {
    const preferredStep =
      count <= 7
        ? cardW + (isPhoneLandscape || isPortraitPhone ? 2 : 4)
        : Math.round(cardW * (isPortraitPhone ? 0.64 : 0.72));
    const maxFitStep = (availableWidth - cardW) / (count - 1);
    const minStep = isPhoneLandscape
      ? 18
      : isPortraitPhone
        ? count > 12
          ? 14
          : 20
        : 24;
    const step = Math.max(minStep, Math.min(preferredStep, maxFitStep));
    marginLeft = Math.round(step - cardW);
  }

  const maxFanDeg =
    isPhoneLandscape || count <= 1 || (isPortraitPhone && count > 10)
      ? 0
      : isPortraitPhone
        ? Math.min(3.5, (count - 1) * 0.45)
        : Math.min(6, (count - 1) * 0.75);
  const maxArchPx =
    isPhoneLandscape || count <= 2 || (isPortraitPhone && count > 10)
      ? 0
      : isPortraitPhone
        ? Math.min(6, count * 0.45)
        : Math.min(12, count * 0.75);

  const activeIllegalBanner =
    touchToastReason ||
    (hoveredCardId && isHumanTurnToPlay && !isJugglerPassPending
      ? illegalReasons[hoveredCardId] ?? null
      : null);
  const hasPortraitBanner = Boolean(
    isJugglerPassPending ||
      renderFaceDown ||
      activeIllegalBanner ||
      (isTouchDevice && armedCardId && (isHumanTurnToPlay || isJugglerPassPending)),
  );

  const handleTouchAwareCardClick = (card: Card, isLegal: boolean, disabledReason: string | null) => {
    if (!isLegal) {
      if (isTouchDevice && disabledReason) {
        showTouchToast(disabledReason);
      }
      return;
    }

    // Touch two-tap anti-misclick guard: first tap selects & raises card, second tap plays it
    if (isTouchDevice && !renderFaceDown) {
      if (armedCardId !== card.id) {
        setArmedCardId(card.id);
        if (onCardHover) onCardHover();
        return;
      }
      setArmedCardId(null);
    }

    onCardClick(card);
  };

  return (
    <div
      ref={containerRef}
      className={`relative flex w-full flex-col items-center justify-end select-none safe-area-x ${
        isPhoneLandscape
          ? 'pb-1.5 pt-0'
          : isPortraitPhone
            ? 'px-2 pb-2 pt-0'
            : 'px-4 pb-3 pt-0.5'
      }`}
    >
      {/* Contextual Gilded Action Banners (Foresight / Juggler / Armed Touch / Illegal Reason) */}
      <div
        className={`${
          isPhoneLandscape
            ? 'mb-0.5 min-h-[20px]'
            : isPortraitPhone
              ? hasPortraitBanner
                ? 'mt-0.5 mb-1 min-h-[20px]'
                : 'h-1.5'
              : 'mb-1.5 min-h-[24px]'
        } flex items-center justify-center`}
      >
        {isJugglerPassPending ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-300/75 bg-gradient-to-r from-[#4b1d5a]/95 via-[#5d2648]/95 to-[#6b3b0f]/95 px-3 py-0.5 text-[11px] sm:text-xs font-bold text-amber-100 shadow-[0_4px_16px_rgba(0,0,0,0.55)]">
            <SpecialCrest kind="juggler" size={14} />
            <ArrowLeftRight className="h-3.5 w-3.5 text-violet-200" />
            <span>
              {isEn
                ? `Juggler: ${isTouchDevice ? 'Double-tap' : 'Pick'} 1 card to pass left`
                : `杂耍者生效：请${isTouchDevice ? '双击选定' : '选择'} 1 张手牌暗传给左手边玩家`}
            </span>
          </div>
        ) : renderFaceDown ? (
          isHumanTurnToPlay ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#fde68a]/85 bg-[#47300d]/95 px-3 py-0.5 text-[11px] sm:text-xs font-bold text-[#fff4d4] shadow-[0_4px_16px_rgba(0,0,0,0.5)]">
              <Sparkles className="h-3.5 w-3.5 text-[#fde68a]" />
              <span>
                {isEn ? 'Foresight · Tap to play your blind card' : '预见模式 · 点击打出你的盲牌'}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#e2be76]/70 bg-[#251a0d]/92 px-3 py-0.5 text-[11px] sm:text-xs font-semibold text-[#f5dfab] shadow-md">
              <EyeOff className="h-3.5 w-3.5 text-[#e2be76]" />
              <span>
                {isEn
                  ? "Foresight R1: Bid based on opponents' visible cards"
                  : '预见模式 · 首轮盲牌：请根据对手明牌预测墩数'}
              </span>
            </div>
          )
        ) : activeIllegalBanner ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/70 bg-rose-950/92 px-3 py-0.5 text-[11px] font-semibold text-rose-100 shadow-md">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-300" />
            <span>{activeIllegalBanner}</span>
          </div>
        ) : isTouchDevice && armedCardId && (isHumanTurnToPlay || isJugglerPassPending) ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#f5dfab]/80 bg-[#1a483a]/95 px-3 py-0.5 text-[11px] font-bold text-[#fff4d4] shadow-md">
            <Sparkles className="h-3 w-3 text-[#fde68a]" />
            <span>
              {isEn
                ? 'Tap again (or swipe up) to confirm play'
                : '再点一次该牌（或向上滑动）确认打出'}
            </span>
          </div>
        ) : null}
      </div>

      {/* Fanned Hand Container */}
      <div
        className={`relative flex items-end justify-center w-full ${
          isPhoneLandscape
            ? 'min-h-[82px]'
            : isPortraitPhone
              ? cardSize === 'sm'
                ? 'min-h-[104px]'
                : 'min-h-[132px]'
              : viewportH < 740
                ? 'min-h-[118px]'
                : 'min-h-[132px]'
        }`}
      >
        {count === 0 ? (
          <div className={`flex items-center justify-center rounded-xl border border-dashed border-[#c99c4a]/40 bg-[#081d17]/70 px-6 text-xs font-medium text-[#d1c4a6] ${isPhoneLandscape ? 'h-[76px]' : 'h-[108px]'}`}>
            {isEn ? 'All cards played this round' : '本轮手牌已全部打出'}
          </div>
        ) : (
          <div className="flex items-end justify-center pb-0.5">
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
                ? illegalReasons[card.id] ??
                  (isEn ? 'Must follow led suit' : '当前必须跟出领出花色')
                : null;

              const isTrumpCard =
                !renderFaceDown &&
                state.trumpSuit !== null &&
                card.kind === 'number' &&
                card.suit === state.trumpSuit;

              const isSelected = selectedCardId === card.id || armedCardId === card.id;
              const isHovered = !isTouchDevice && hoveredCardId === card.id;
              const canInteract = isJugglerPassPending || isHumanTurnToPlay;

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, y: 24, scale: 0.9 }}
                  animate={{
                    opacity: 1,
                    y: isSelected
                      ? archY - (isPhoneLandscape ? 14 : 16)
                      : isHovered && !isDisabled
                        ? archY - 8
                        : archY,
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
                    if (isTouchDevice) return;
                    setHoveredCardId(card.id);
                    if (onCardHover) onCardHover();
                  }}
                  onMouseLeave={() => {
                    if (isTouchDevice) return;
                    setHoveredCardId((prev) => (prev === card.id ? null : prev));
                  }}
                  onTouchStart={(e) => {
                    if (e.touches[0]) {
                      touchStartYRef.current[card.id] = e.touches[0].clientY;
                    }
                  }}
                  onTouchEnd={(e) => {
                    const startY = touchStartYRef.current[card.id];
                    delete touchStartYRef.current[card.id];
                    const endY = e.changedTouches[0]?.clientY;
                    if (
                      canInteract &&
                      isLegal &&
                      startY !== undefined &&
                      endY !== undefined &&
                      startY - endY > 36
                    ) {
                      e.preventDefault();
                      setArmedCardId(null);
                      onCardClick(card);
                    }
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
                    onClick={
                      canInteract
                        ? () => handleTouchAwareCardClick(card, isLegal, disabledReason)
                        : undefined
                    }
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
