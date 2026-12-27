import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { EyeOff, Info, Keyboard, Lock } from 'lucide-react';
import { isForesightRoundActive } from '../engine/gameReducer';
import { SUIT_META, type GameState } from '../engine/types';
import { getPlayerDisplayName, getSuitName, useLanguage } from '../i18n';
import { NoTrumpCrest, SuitCrest } from './SuitCrest';

export interface BiddingOverlayProps {
  state: GameState;
  humanId: string;
  legalBids: number[];
  forbiddenBid: number | null;
  onSubmitBid: (bid: number) => void;
}

export const BiddingOverlay: React.FC<BiddingOverlayProps> = ({
  state,
  humanId,
  legalBids,
  forbiddenBid,
  onSubmitBid,
}) => {
  const { lang, isEn } = useLanguage();
  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  const legalSet = useMemo(() => new Set(legalBids), [legalBids]);
  const foresight = isForesightRoundActive(state);
  const playerMap = useMemo(
    () => new Map(state.players.map((p) => [p.id, p])),
    [state.players],
  );

  // Keyboard shortcut: press 0..9 when cardsDealt <= 9 for instant BGA bidding
  useEffect(() => {
    if (cardsDealt > 9) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key >= '0' && e.key <= '9') {
        const num = Number(e.key);
        if (num <= cardsDealt && legalSet.has(num)) {
          e.preventDefault();
          onSubmitBid(num);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cardsDealt, legalSet, onSubmitBid]);

  const modeContextLabel = foresight
    ? isEn ? 'Foresight R1 · Bid from visible opponent cards' : '预见首轮 · 参考对手明牌盲叫'
    : state.config.biddingVisibility === 'hidden'
      ? isEn ? 'Hidden Bids · Revealed before Trick 1' : '隐藏同步叫分 · 全员落定后公开'
      : state.config.biddingVisibility === 'secret'
        ? isEn ? 'Secret Bids · Revealed at scoring' : '绝密同步叫分 · 轮末结算时揭晓'
        : isEn ? 'Open Clockwise Bidding' : '公开顺时针叫分';

  const forbiddenReason =
    forbiddenBid !== null
      ? state.config.evenBidRestriction === 'canadian'
        ? isEn
          ? `Canadian Rule: As sole 1st-place dealer, total bids cannot equal ${cardsDealt} — bid ${forbiddenBid} is forbidden (0 is always legal).`
          : `加拿大规则生效：作为唯一领先的庄家，本轮总叫分不可等于 ${cardsDealt}，因此禁叫 ${forbiddenBid} 墩（0 墩始终合法）。`
        : isEn
          ? `±1 Hook Rule: Total bids cannot equal ${cardsDealt} — dealer cannot bid ${forbiddenBid}.`
          : `±1 不可相等规则生效：本轮所有玩家总叫分不可等于 ${cardsDealt}，因此庄家禁叫 ${forbiddenBid} 墩。`
      : null;

  const isOpen = state.config.biddingVisibility === 'open';
  const earlierSum = useMemo(() => {
    if (!isOpen) return 0;
    let sum = 0;
    for (const pid of state.biddingOrder) {
      if (pid in state.bidsSubmitted) {
        sum += state.bidsSubmitted[pid];
      }
    }
    return sum;
  }, [isOpen, state.biddingOrder, state.bidsSubmitted]);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 900 },
  );

  useEffect(() => {
    const onResize = () =>
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const allOptions = useMemo(
    () => Array.from({ length: cardsDealt + 1 }, (_, i) => i),
    [cardsDealt],
  );
  const isShortScreen = viewport.h < 560;
  const isPortraitPhone = viewport.w < 680 && viewport.h > viewport.w;
  const isCompactTray = isShortScreen || isPortraitPhone;
  const compactGrid = cardsDealt > 12 || isCompactTray;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.97 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`w-full rounded-xl walnut-surface brass-frame text-[#f5ecd7] shadow-[0_14px_38px_rgba(0,0,0,0.68)] ${
        isShortScreen ? 'px-2.5 py-1.5' : isPortraitPhone ? 'px-3 py-2' : 'px-4 py-3'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <h3 className="font-display text-sm sm:text-base font-bold tracking-wide text-[#f5dfab]">
            {isEn ? 'Your Bid Prediction' : '你的预测叫分'}
          </h3>
          {(!isPortraitPhone ||
            foresight ||
            state.config.biddingVisibility !== 'open') && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/40 bg-[#102821]/90 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-[#e0d2b4]">
              {(state.config.biddingVisibility === 'secret' || foresight) && (
                <EyeOff className="h-3 w-3 text-[#e2be76]" />
              )}
              {state.config.biddingVisibility === 'hidden' && !foresight && (
                <Lock className="h-3 w-3 text-[#e2be76]" />
              )}
              <span>{modeContextLabel}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px]">
          {isPortraitPhone && isOpen ? (
            <span className="font-mono-num rounded-full border border-[#c99c4a]/35 bg-[#102821]/90 px-2 py-0.5 text-[10px] font-semibold text-[#e0d2b4] whitespace-nowrap">
              {isEn
                ? `Bids ${earlierSum}/${cardsDealt}`
                : `已叫 ${earlierSum}/${cardsDealt}`}
            </span>
          ) : state.trumpSuit ? (
            <span
              data-suit-pill="true"
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold text-[#faf3e2]"
              style={{
                borderColor: `${SUIT_META[state.trumpSuit].colorHex}99`,
                backgroundColor: `${SUIT_META[state.trumpSuit].darkHex}cc`,
              }}
            >
              <SuitCrest
                suit={state.trumpSuit}
                size={11}
                className="text-white"
              />
              <span>{getSuitName(state.trumpSuit, lang)}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/35 bg-[#122620]/90 px-2 py-0.5 text-[#d6c7a7]">
              <NoTrumpCrest size={11} />
              <span>{isEn ? 'No Trump' : '无王牌'}</span>
            </span>
          )}

          {cardsDealt <= 9 && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[#b4a483]">
              <Keyboard className="h-3 w-3 text-[#c99c4a]" />
              <span className="font-mono-num">
                {isEn ? `Keys 0-${cardsDealt}` : `按键 0-${cardsDealt}`}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Earlier Bids Strip (hidden on portrait/short landscape where opponent dock + Band 2 already display bids) */}
      {!isCompactTray && isOpen && state.biddingOrder.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#c99c4a]/22 bg-[#0b1f1a]/75 px-2.5 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {state.biddingOrder.map((pid) => {
              const p = playerMap.get(pid);
              if (!p) return null;
              const bidVal = state.bidsSubmitted[pid];
              const isHumanSlot = pid === humanId;

              if (bidVal !== undefined) {
                return (
                  <span
                    key={pid}
                    className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/30 bg-[#172f28]/90 px-2 py-0.5 text-[#ebdcb9]"
                  >
                    <span className="max-w-[68px] truncate text-[#c4b494]">
                      {getPlayerDisplayName(p, lang)}
                    </span>
                    <strong className="font-mono-num font-bold text-[#fde68a]">
                      {bidVal}
                    </strong>
                  </span>
                );
              }

              if (isHumanSlot) {
                return (
                  <span
                    key={pid}
                    className="inline-flex items-center rounded-md border border-[#f5dfab]/75 bg-[#46310e]/90 px-2 py-0.5 font-semibold text-[#fff3ce]"
                  >
                    {isEn ? 'Your turn' : '轮到你'}
                  </span>
                );
              }

              return (
                <span
                  key={pid}
                  className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/15 bg-[#0e201b]/70 px-2 py-0.5 text-[#8a7c62]"
                >
                  <span className="max-w-[68px] truncate">
                    {getPlayerDisplayName(p, lang)}
                  </span>
                  <span>{isEn ? 'Pending' : '待叫'}</span>
                </span>
              );
            })}
          </div>

          <span className="font-mono-num text-[11px] font-semibold text-[#d9c8a5] whitespace-nowrap">
            {isEn
              ? `Bids ${earlierSum} / ${cardsDealt}`
              : `当前已叫 ${earlierSum} / ${cardsDealt}`}
          </span>
        </div>
      )}

      {/* Bid Selection Buttons Grid (0..cardsDealt) */}
      <div className={`${isCompactTray ? 'mt-2' : 'mt-2.5'} flex flex-wrap items-center justify-center gap-1.5`}>
        {allOptions.map((bid) => {
          const isForbidden = bid === forbiddenBid;
          const isLegal = legalSet.has(bid) && !isForbidden;

          return (
            <button
              key={bid}
              type="button"
              disabled={!isLegal}
              onClick={() => {
                if (isLegal) onSubmitBid(bid);
              }}
              title={
                isForbidden && forbiddenReason
                  ? forbiddenReason
                  : isEn
                    ? `Bid ${bid} trick${bid === 1 ? '' : 's'}`
                    : `预测本轮赢得 ${bid} 墩`
              }
              className={[
                'relative inline-flex items-center justify-center rounded-lg font-num font-bold transition-all duration-150 select-none',
                compactGrid ? 'h-8 min-w-[34px] px-2 text-xs' : 'h-9 min-w-[40px] px-2.5 text-sm',
                isForbidden
                  ? 'cursor-not-allowed border border-rose-500/45 bg-rose-950/55 text-rose-300/65 line-through'
                  : isLegal
                    ? 'bid-tile-btn cursor-pointer border border-[#c99c4a]/65 bg-gradient-to-b from-[#1a483a] to-[#102d25] text-[#fdf2d4] shadow-[0_3px_10px_rgba(0,0,0,0.42)] hover:-translate-y-0.5 hover:border-[#f5dfab] hover:from-[#24624f] hover:to-[#163c31] hover:text-white active:translate-y-0'
                    : 'cursor-not-allowed border border-[#c99c4a]/20 bg-[#121e1a]/60 text-[#7d715a]',
              ].join(' ')}
            >
              <span>{bid}</span>
              {isForbidden && (
                <Lock className="ml-0.5 h-2.5 w-2.5 shrink-0 text-rose-400" />
              )}
            </button>
          );
        })}
      </div>

      {/* Restriction Notice when +/-1 or Canadian rule blocks a bid */}
      {forbiddenReason && (
        <div className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/45 px-2.5 py-1 text-[11px] text-rose-200">
          <Info className="h-3.5 w-3.5 shrink-0 text-rose-300" />
          <span>{forbiddenReason}</span>
        </div>
      )}
    </motion.div>
  );
};
