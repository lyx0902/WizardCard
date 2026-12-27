import React, { useEffect, useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  Crown,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SUITS,
  type Card,
  type CardPlayOptions,
  type CardStyle,
  type GameState,
  type Suit,
} from '../engine/types';
import { sortHand } from '../engine/deck';
import { canChooseNoTrump, isForesightRoundActive } from '../engine/gameReducer';
import { formatCardName, getSuitName, useLanguage } from '../i18n';
import { PlayingCard } from './PlayingCard';
import { NoTrumpCrest, SpecialCrest, SuitCrest } from './SuitCrest';

const SUIT_BUTTON_STYLES: Record<
  Suit,
  { bg: string; border: string; badge: string }
> = {
  blue: {
    bg: 'linear-gradient(180deg, #1d4ed8 0%, #153478 100%)',
    border: 'border-[#93c5fd]/70',
    badge: 'bg-[#0f2454]/80 text-[#dbeafe]',
  },
  green: {
    bg: 'linear-gradient(180deg, #15803d 0%, #0d4724 100%)',
    border: 'border-[#86efac]/70',
    badge: 'bg-[#082d17]/80 text-[#dcfce7]',
  },
  red: {
    bg: 'linear-gradient(180deg, #c82829 0%, #6e1416 100%)',
    border: 'border-[#fca5a5]/70',
    badge: 'bg-[#4a0c0e]/80 text-[#fee2e2]',
  },
  yellow: {
    bg: 'linear-gradient(180deg, #c58612 0%, #6b4706 100%)',
    border: 'border-[#fde68a]/75',
    badge: 'bg-[#452c03]/80 text-[#fef3c7]',
  },
};

// ============================================================================
// 1. TrumpChoiceModal (dealer_trump & werewolf_trump)
// ============================================================================

export interface TrumpChoiceModalProps {
  state: GameState;
  localPlayerId?: string;
  onChooseTrump: (suit: Suit | null) => void;
}

export const TrumpChoiceModal: React.FC<TrumpChoiceModalProps> = ({
  state,
  localPlayerId,
  onChooseTrump,
}) => {
  const { lang, isEn } = useLanguage();
  const isWerewolf = state.phase === 'werewolf_trump';
  const allowNoTrump = canChooseNoTrump(state);
  const human =
    (localPlayerId ? state.players.find((p) => p.id === localPlayerId) : undefined) ??
    state.players.find((p) => p.isHuman);
  const blindSelf = isForesightRoundActive(state);
  const cardStyle = state.config.cardStyle;

  const sortedHand = useMemo(
    () => sortHand(human?.hand ?? [], null),
    [human?.hand]
  );

  const suitStats = useMemo(() => {
    const counts: Record<Suit, { count: number; maxRank: number }> = {
      blue: { count: 0, maxRank: 0 },
      green: { count: 0, maxRank: 0 },
      red: { count: 0, maxRank: 0 },
      yellow: { count: 0, maxRank: 0 },
    };
    if (blindSelf) return counts;
    for (const card of sortedHand) {
      if (card.kind === 'number') {
        counts[card.suit].count += 1;
        if (card.rank > counts[card.suit].maxRank) {
          counts[card.suit].maxRank = card.rank;
        }
      }
    }
    return counts;
  }, [sortedHand, blindSelf]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Choose Trump Suit' : '选择本轮王牌花色'}
    >
      <div className="walnut-surface brass-frame flex max-h-[90vh] w-full max-w-[740px] flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#c99c4a]/45 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2be76]/70 bg-[#2a1a0f] text-[#f5dfab]">
              {isWerewolf ? (
                <SpecialCrest kind="werewolf" size={22} />
              ) : (
                <Crown className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#f5dfab]">
                {isWerewolf
                  ? isEn ? 'Werewolf Swap · Choose Trump' : '狼人换牌生效 · 指定本轮王牌'
                  : isEn ? 'Wizard Flipped · Dealer Chooses Trump' : '翻出巫师 · 请庄家指定王牌'}
              </h2>
              <p className="text-xs text-[#cbb894]">
                {isWerewolf
                  ? isEn
                    ? 'Your Werewolf swapped with the turned-up card. Choose any trump suit or declare No Trump.'
                    : '你手中的狼人已与翻开的王牌互换，请任选一种王牌花色或宣布无王牌。'
                  : allowNoTrump
                    ? isEn
                      ? 'Choose any trump suit, or declare No Trump under the current table rules.'
                      : '你可以任选一种王牌花色，或根据当前规则选择无王牌。'
                    : isEn
                      ? 'Under official rules, pick one of the four realm suits as trump for this round.'
                      : '依照官方规则，请从四种阵营花色中指定一种作为本轮王牌。'}
              </p>
            </div>
          </div>

          <span className="rounded-lg border border-[#c99c4a]/45 bg-[#120b07] px-2.5 py-1 font-mono-num text-xs font-bold text-[#e2be76]">
            {isEn
              ? `R${state.roundIndex + 1} · ${state.roundSchedule[state.roundIndex]} cards`
              : `第 ${state.roundIndex + 1} 轮 · ${state.roundSchedule[state.roundIndex]} 张`}
          </span>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Flipped Trump Card + Optional Werewolf Swapped Card */}
          <div className="flex flex-wrap items-center justify-center gap-5 rounded-xl border border-[#c99c4a]/35 bg-[#102821]/85 p-3.5">
            {state.trumpCard && (
              <div className="flex items-center gap-3">
                <PlayingCard
                  card={state.trumpCard}
                  size="md"
                  styleMode={cardStyle}
                />
                <div className="text-left">
                  <div className="text-xs font-semibold text-[#cbb894]">
                    {isWerewolf
                      ? isEn ? 'Placed on Deck' : '牌堆顶置入'
                      : isEn ? 'Turned-Up Trump' : '牌堆翻开王牌'}
                  </div>
                  <div className="mt-0.5 font-display text-base font-bold text-[#f5dfab]">
                    {formatCardName(state.trumpCard, lang)}
                  </div>
                  <div className="mt-1 text-xs text-[#a8c0b6]">
                    {isWerewolf
                      ? isEn ? 'Werewolf trump right triggered' : '已触发狼人定主权'
                      : isEn ? 'Dealer selects trump suit' : '由本轮庄家决定主花色'}
                  </div>
                </div>
              </div>
            )}

            {isWerewolf && state.werewolfSwappedCard && (
              <>
                <div className="hidden h-20 w-[1px] bg-[#c99c4a]/35 sm:block" />
                <div className="flex items-center gap-3 rounded-xl border border-[#e2be76]/55 bg-[#1d3b31]/90 px-3.5 py-2.5">
                  <PlayingCard
                    card={state.werewolfSwappedCard}
                    size="md"
                    styleMode={cardStyle}
                    isWinning
                  />
                  <div className="text-left">
                    <div className="inline-flex items-center gap-1 rounded bg-[#f5dfab] px-1.5 py-0.5 text-[10px] font-bold text-[#1c1208]">
                      <Shuffle className="h-3 w-3" />
                      <span>{isEn ? 'Swapped into your hand' : '你从牌堆换得此牌'}</span>
                    </div>
                    <div className="mt-1 font-display text-base font-bold text-[#fff4d4]">
                      {formatCardName(state.werewolfSwappedCard, lang)}
                    </div>
                    <div className="mt-0.5 text-xs text-[#d6e5de]">
                      {isEn ? 'Added to your hand' : '已加入你的当前手牌'}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Human Hand Preview Strip */}
          <div className="rounded-xl border border-[#c99c4a]/30 bg-[#0c211b]/90 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#e2be76]">
                {blindSelf
                  ? isEn
                    ? 'Your Hand (Foresight Round 1 — hidden from you)'
                    : '你的手牌（预见变体首轮盲牌，不可查看自己手牌）'
                  : isEn
                    ? `Your Current Hand (${sortedHand.length} cards)`
                    : `参考你的当前手牌（共 ${sortedHand.length} 张）`}
              </span>
              {!blindSelf && (
                <span className="text-[11px] text-[#9eb5ac]">
                  {isEn ? 'Sorted by suit & rank' : '已按花色与点数整理'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 py-1">
              {sortedHand.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  faceDown={blindSelf}
                  size="sm"
                  styleMode={cardStyle}
                />
              ))}
            </div>
          </div>

          {/* 4 Jewel-Colored Suit Buttons */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SUITS.map((suit) => {
              const style = SUIT_BUTTON_STYLES[suit];
              const stat = suitStats[suit];
              return (
                <button
                  key={suit}
                  type="button"
                  data-suit-pill="true"
                  onClick={() => onChooseTrump(suit)}
                  className={`group flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-3.5 text-white shadow-[0_6px_16px_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 ${style.border}`}
                  style={{ background: style.bg }}
                >
                  <SuitCrest
                    suit={suit}
                    size={30}
                    className="text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] transition-transform group-hover:scale-105"
                  />
                  <span className="font-display text-base font-bold tracking-wide">
                    {getSuitName(suit, lang)}
                  </span>
                  {!blindSelf && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono-num text-[11px] font-semibold ${style.badge}`}
                    >
                      {stat.count > 0
                        ? isEn
                          ? `${stat.count} held · High ${stat.maxRank}`
                          : `手牌 ${stat.count} 张 · 最高 ${stat.maxRank}`
                        : isEn
                          ? '0 held'
                          : '手牌 0 张'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional No Trump Button */}
          {allowNoTrump && (
            <button
              type="button"
              onClick={() => onChooseTrump(null)}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#c99c4a]/65 bg-[#1b2c27] px-4 py-3 text-sm font-bold text-[#f5dfab] shadow-md transition-colors hover:border-[#f5dfab] hover:bg-[#243b34]"
            >
              <NoTrumpCrest size={22} />
              <span>
                {isEn
                  ? 'Declare No Trump (Led suit & Wizards decide tricks)'
                  : '宣布无王牌（No Trump · 仅以领出花色与巫师决胜）'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. SpecialPlayOptionModal (juggler / cloud / shapeshifter)
// ============================================================================

export interface SpecialPlayOptionModalProps {
  card: Card | null;
  trumpSuit?: Suit | null;
  ledSuit?: Suit | null;
  cardStyle?: CardStyle;
  onConfirm: (options: CardPlayOptions) => void;
  onCancel: () => void;
}

export const SpecialPlayOptionModal: React.FC<SpecialPlayOptionModalProps> = ({
  card,
  trumpSuit = null,
  ledSuit = null,
  cardStyle = 'original',
  onConfirm,
  onCancel,
}) => {
  const { lang, isEn } = useLanguage();
  useEffect(() => {
    if (!card) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [card, onCancel]);

  if (!card || card.kind !== 'special') return null;

  const special = card.special;
  if (special !== 'juggler' && special !== 'cloud' && special !== 'shapeshifter') {
    return null;
  }

  const isSuitCard = special === 'juggler' || special === 'cloud';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Declare Special Card Option' : '声明特殊牌选项'}
      onClick={onCancel}
    >
      <div
        className="walnut-surface brass-frame w-full max-w-[560px] overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#c99c4a]/45 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SpecialCrest kind={special} size={22} />
            <h2 className="font-display text-lg font-bold text-[#f5dfab]">
              {special === 'juggler' &&
                (isEn ? 'Play Juggler · Declare Suit (7.5)' : '打出杂耍者 · 声明花色 (7.5 点)')}
              {special === 'cloud' &&
                (isEn ? 'Play Cloud · Declare Suit (9.75)' : '打出云朵 · 声明花色 (9.75 点)')}
              {special === 'shapeshifter' &&
                (isEn ? 'Play Shapeshifter · Choose Form' : '打出变形怪 · 选择化形身份')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label={isEn ? 'Cancel play' : '取消出牌'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#c99c4a]/40 bg-[#1a110b] text-[#e2be76] hover:bg-[#2c1d13]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-col items-center gap-4 rounded-xl border border-[#c99c4a]/30 bg-[#0e261f]/90 p-4 sm:flex-row sm:items-center">
            <PlayingCard
              card={card}
              size="lg"
              styleMode={cardStyle}
              className="shrink-0"
            />
            <div className="space-y-2 text-center sm:text-left">
              {special === 'juggler' && (
                <>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#eab308]/55 bg-[#4e3105]/80 px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#fef08a]">
                    {isEn ? 'Rank 7.5 · Between 7 and 8' : '数值 7.5 点 · 介于 7 与 8 之间'}
                  </div>
                  <p className="text-sm leading-relaxed text-[#e8dfd0]">
                    {isEn
                      ? 'Declare a suit for the Juggler to compete as rank 7.5 (can match led suit or trump).'
                      : '请为杂耍者声明一种花色参与本墩比大小（可作为领出花色或王牌）。'}
                  </p>
                  <p className="text-xs leading-relaxed text-[#b9cfc5]">
                    {isEn
                      ? 'After trick: If cards remain, all players pass 1 card face-down to the left (even if Bombed).'
                      : '墩后效果：本墩结束后，只要手中仍有余牌，全体玩家将同时选 1 张牌传给左手边玩家（即使本墩被炸弹取消也会触发）。'}
                  </p>
                </>
              )}

              {special === 'cloud' && (
                <>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#60a5fa]/55 bg-[#172e59]/80 px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#dbeafe]">
                    {isEn ? 'Rank 9.75 · Between 9 and 10' : '数值 9.75 点 · 介于 9 与 10 之间'}
                  </div>
                  <p className="text-sm leading-relaxed text-[#e8dfd0]">
                    {isEn
                      ? 'Declare a suit for the Cloud to compete as rank 9.75 (beats rank 9 and lower of that suit).'
                      : '请为云朵声明一种花色参与本墩比大小（若声明为王牌可压过 9 及以下王牌）。'}
                  </p>
                  <p className="text-xs leading-relaxed text-[#b9cfc5]">
                    {isEn
                      ? 'After trick: The trick winner must immediately adjust their bid by +1 or -1 (negated if Bombed).'
                      : '墩后效果：赢得本墩的玩家必须立即将自己的预测墩数 +1 或 -1（若本墩被炸弹取消则不触发）。'}
                  </p>
                </>
              )}

              {special === 'shapeshifter' && (
                <>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#c084fc]/55 bg-[#39155d]/80 px-2.5 py-0.5 text-xs font-bold text-[#f3e8ff]">
                    <Sparkles className="h-3.5 w-3.5" />
                    {isEn ? 'Dual Identity · Choose on Play' : '双面秘法 · 即时决定身份'}
                  </div>
                  <p className="text-sm leading-relaxed text-[#e8dfd0]">
                    {isEn
                      ? 'Declare whether the Shapeshifter enters the trick as a standard Wizard or a standard Jester.'
                      : '选择在打出瞬间将变形怪化形为普通巫师或普通小丑，并完全遵循对应领花与胜负判定规则。'}
                  </p>
                </>
              )}
            </div>
          </div>

          {isSuitCard ? (
            <div className="grid grid-cols-2 gap-2.5">
              {SUITS.map((suit) => {
                const style = SUIT_BUTTON_STYLES[suit];
                const isTrump = trumpSuit === suit;
                const isLed = ledSuit === suit;
                return (
                  <button
                    key={suit}
                    type="button"
                    onClick={() => onConfirm({ declaredSuit: suit })}
                    className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-3 text-white shadow-md transition-transform hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 ${style.border}`}
                    style={{ background: style.bg }}
                  >
                    <div className="flex items-center gap-2.5">
                      <SuitCrest suit={suit} size={24} className="text-white" />
                      <div className="text-left">
                        <div className="font-display text-sm font-bold">
                          {getSuitName(suit, lang)}
                        </div>
                        <div className="font-mono-num text-[11px] text-white/85">
                          {special === 'juggler'
                            ? isEn ? 'Rank 7.5' : '7.5 点'
                            : isEn ? 'Rank 9.75' : '9.75 点'}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      {isTrump && (
                        <span className="rounded bg-[#f5dfab] px-1.5 py-0.5 text-[10px] font-bold text-[#1c1208]">
                          {isEn ? 'Trump' : '本轮王牌'}
                        </span>
                      )}
                      {isLed && !isTrump && (
                        <span className="rounded bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          {isEn ? 'Led Suit' : '领出花色'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                data-suit-pill="true"
                onClick={() => onConfirm({ shapeshifterAs: 'wizard' })}
                className="flex flex-col items-center gap-2 rounded-xl border-2 border-[#e2be76]/85 px-4 py-4 text-center text-[#fff4d4] shadow-lg transition-transform hover:-translate-y-0.5 hover:brightness-110"
                style={{
                  background:
                    'linear-gradient(180deg, #3b2278 0%, #1f1244 100%)',
                }}
              >
                <SpecialCrest kind="wizard" size={32} className="text-[#f5dfab]" />
                <div className="font-display text-base font-bold">
                  {isEn ? 'Play as Wizard · Win Trick' : '化作巫师 · 强力赢墩'}
                </div>
                <p className="text-xs text-[#e2d7f8]">
                  {isEn
                    ? 'Beats all number & trump cards (only behind earlier Wizard or Dragon)'
                    : '压制一切数字牌与王牌（仅次于先出巫师与巨龙）'}
                </p>
              </button>

              <button
                type="button"
                data-suit-pill="true"
                onClick={() => onConfirm({ shapeshifterAs: 'jester' })}
                className="flex flex-col items-center gap-2 rounded-xl border-2 border-[#e8a8d8]/80 px-4 py-4 text-center text-[#fce7f3] shadow-lg transition-transform hover:-translate-y-0.5 hover:brightness-110"
                style={{
                  background:
                    'linear-gradient(180deg, #752762 0%, #431538 100%)',
                }}
              >
                <SpecialCrest kind="jester" size={32} className="text-[#f5d59c]" />
                <div className="font-display text-base font-bold">
                  {isEn ? 'Play as Jester · Safe Dump' : '化作小丑 · 安全弃墩'}
                </div>
                <p className="text-xs text-[#f5d0eb]">
                  {isEn
                    ? 'Sets no led suit and safely avoids taking unwanted tricks'
                    : '不设定领出花色，安全放弃本墩避免爆墩'}
                </p>
              </button>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-[#c99c4a]/45 bg-[#1b120c] px-4 py-1.5 text-xs font-semibold text-[#d9c7a3] transition-colors hover:bg-[#2d1e14] hover:text-[#f5dfab]"
            >
              {isEn ? 'Cancel & Return to Hand' : '取消并返回手牌'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 3. CloudAdjustModal (cloud_adjust phase)
// ============================================================================

export interface CloudAdjustModalProps {
  state: GameState;
  localPlayerId?: string;
  onAdjustBid: (delta: 1 | -1) => void;
}

export const CloudAdjustModal: React.FC<CloudAdjustModalProps> = ({
  state,
  localPlayerId,
  onAdjustBid,
}) => {
  const { lang, isEn } = useLanguage();
  const pending = state.pendingCloudAdjust;
  if (state.phase !== 'cloud_adjust' || !pending) return null;

  const human =
    state.players.find((p) => p.id === pending.winnerId) ??
    (localPlayerId ? state.players.find((p) => p.id === localPlayerId) : undefined) ??
    state.players.find((p) => p.isHuman);
  if (!human) return null;

  const sortedHand = sortHand(human.hand, state.trumpSuit);
  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Cloud Bid Adjustment' : '云朵预测调整'}
    >
      <div className="walnut-surface brass-frame flex max-h-[90vh] w-full max-w-[660px] flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#c99c4a]/45 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#60a5fa]/70 bg-[#14274a] text-[#bfdbfe]">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#f5dfab]">
                {isEn ? 'Cloud Effect · Adjust Your Bid' : '云朵生效 · 必须调整你的预测墩数'}
              </h2>
              <p className="text-xs text-[#cbb894]">
                {isEn
                  ? 'You won a trick containing Cloud (9.75) — adjust your round bid by +1 or -1.'
                  : '你赢得了包含「云朵 9.75」的这一墩，须立即将本轮预测 +1 或 -1。'}
              </p>
            </div>
          </div>
          <SpecialCrest kind="cloud" size={26} />
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* Status Metrics */}
          <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#c99c4a]/35 bg-[#0e261f]/90 p-3.5 text-center">
            <div>
              <div className="text-xs text-[#a8c0b6]">
                {isEn ? 'Current Bid' : '当前预测'}
              </div>
              <div className="mt-0.5 font-num text-2xl font-bold text-[#f5dfab]">
                {isEn ? pending.currentBid : `${pending.currentBid} 墩`}
              </div>
            </div>
            <div className="border-x border-[#c99c4a]/25">
              <div className="text-xs text-[#a8c0b6]">
                {isEn ? 'Tricks Won' : '当前已赢'}
              </div>
              <div className="mt-0.5 font-num text-2xl font-bold text-[#86efac]">
                {isEn ? human.tricksWon : `${human.tricksWon} 墩`}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#a8c0b6]">
                {isEn ? 'Remaining' : '本轮剩余'}
              </div>
              <div className="mt-0.5 font-num text-2xl font-bold text-[#e2dfd4]">
                {sortedHand.length} / {cardsDealt}{isEn ? '' : ' 墩'}
              </div>
            </div>
          </div>

          <p className="text-center text-sm font-medium text-[#e8dfd0]">
            {isEn ? (
              <>
                Current Bid{' '}
                <span className="font-mono-num font-bold text-[#f5dfab]">
                  {pending.currentBid}
                </span>{' '}
                · Won{' '}
                <span className="font-mono-num font-bold text-[#86efac]">
                  {human.tricksWon}
                </span>
              </>
            ) : (
              <>
                当前预测{' '}
                <span className="font-mono-num font-bold text-[#f5dfab]">
                  {pending.currentBid}
                </span>{' '}
                墩 · 当前已赢{' '}
                <span className="font-mono-num font-bold text-[#86efac]">
                  {human.tricksWon}
                </span>{' '}
                墩
              </>
            )}
          </p>

          {/* Compact Remaining Hand Strip */}
          {sortedHand.length > 0 && (
            <div className="rounded-xl border border-[#c99c4a]/30 bg-[#0b1f1a]/90 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#e2be76]">
                  {isEn
                    ? `Remaining Hand (${sortedHand.length} cards)`
                    : `你的剩余手牌（共 ${sortedHand.length} 张）`}
                </span>
                <span className="inline-flex items-center gap-1 text-[#b9cfc5]">
                  {state.trumpSuit ? (
                    <>
                      <SuitCrest suit={state.trumpSuit} size={13} />
                      <span>
                        {isEn
                          ? `Trump: ${getSuitName(state.trumpSuit, 'en')}`
                          : `王牌：${getSuitName(state.trumpSuit, 'zh')}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <NoTrumpCrest size={13} />
                      <span>{isEn ? 'No Trump' : '无王牌'}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 py-1">
                {sortedHand.map((card) => (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    size="sm"
                    styleMode={state.config.cardStyle}
                    isTrump={
                      state.trumpSuit !== null &&
                      card.kind === 'number' &&
                      card.suit === state.trumpSuit
                    }
                  />
                ))}
              </div>
            </div>
          )}

          {/* Decision Buttons */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!pending.canDecrease}
              onClick={() => onAdjustBid(-1)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-4 py-4 font-display transition-all ${
                pending.canDecrease
                  ? 'border-[#fca5a5]/75 bg-[#6e1a1c] text-[#fff1f2] shadow-lg hover:-translate-y-0.5 hover:bg-[#842022]'
                  : 'cursor-not-allowed border-[#5c4b3c]/40 bg-[#1f1712] text-[#7a6b5d] opacity-60'
              }`}
            >
              <div className="flex items-center gap-1.5 text-lg font-bold">
                <ArrowDown className="h-5 w-5" />
                <span>
                  {isEn
                    ? `-1 (Set to ${pending.currentBid - 1})`
                    : `-1 墩 (改为 ${pending.currentBid - 1})`}
                </span>
              </div>
              <span className="text-xs font-normal opacity-85">
                {pending.canDecrease
                  ? isEn ? 'Lower bid target' : '下调预测目标'
                  : isEn ? 'Already at 0 — cannot go lower' : '当前已为 0 墩，不可再减'}
              </span>
            </button>

            <button
              type="button"
              disabled={!pending.canIncrease}
              onClick={() => onAdjustBid(1)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-4 py-4 font-display transition-all ${
                pending.canIncrease
                  ? 'border-[#86efac]/75 bg-[#12532e] text-[#ecfdf5] shadow-lg hover:-translate-y-0.5 hover:bg-[#17683a]'
                  : 'cursor-not-allowed border-[#5c4b3c]/40 bg-[#1f1712] text-[#7a6b5d] opacity-60'
              }`}
            >
              <div className="flex items-center gap-1.5 text-lg font-bold">
                <ArrowUp className="h-5 w-5" />
                <span>
                  {isEn
                    ? `+1 (Set to ${pending.currentBid + 1})`
                    : `+1 墩 (改为 ${pending.currentBid + 1})`}
                </span>
              </div>
              <span className="text-xs font-normal opacity-85">
                {pending.canIncrease
                  ? isEn ? 'Raise bid target' : '上调预测目标'
                  : isEn
                    ? `Already at round max (${cardsDealt})`
                    : `当前已达本轮上限 ${cardsDealt} 墩`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
