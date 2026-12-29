import React from 'react';
import {
  SUIT_META,
  type Card,
  type CardPlayOptions,
  type SpecialCardKind,
  type Suit,
} from '../engine/types';
import {
  getSpecialCardInfo,
  getSuitName,
  getSuitShort,
  useLanguage,
  type Language,
} from '../i18n';
import { SpecialCrest, SuitCrest } from './SuitCrest';

export interface PlayingCardProps {
  card?: Card; // If omitted or faceDown=true, renders Original AMIGO Card Back
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  playable?: boolean;
  disabled?: boolean;
  disabledReason?: string | null;
  selected?: boolean;
  isTrump?: boolean;
  isWinning?: boolean;
  options?: CardPlayOptions; // Declared suit for Juggler/Cloud or Wizard/Jester for Shapeshifter
  onClick?: () => void;
  onMouseEnter?: () => void;
  className?: string;
}

interface SizeMetrics {
  box: string;
  radius: string;
  nameplateText: string;
  showNameplate: boolean;
}

// Faithful 56x91mm AMIGO original card aspect ratio (218x360 enhanced scans)
const SIZE_METRICS: Record<NonNullable<PlayingCardProps['size']>, SizeMetrics> = {
  xs: {
    box: 'w-[42px] h-[68px]',
    radius: 'rounded-[6px]',
    nameplateText: 'text-[8px]',
    showNameplate: false,
  },
  sm: {
    box: 'w-[60px] h-[98px]',
    radius: 'rounded-[8px]',
    nameplateText: 'text-[9px]',
    showNameplate: true,
  },
  md: {
    box: 'w-[80px] h-[132px]',
    radius: 'rounded-[9px]',
    nameplateText: 'text-[10px]',
    showNameplate: true,
  },
  lg: {
    box: 'w-[98px] h-[160px]',
    radius: 'rounded-[10px]',
    nameplateText: 'text-[11px]',
    showNameplate: true,
  },
  xl: {
    box: 'w-[122px] h-[200px]',
    radius: 'rounded-[12px]',
    nameplateText: 'text-xs',
    showNameplate: true,
  },
};

const SUIT_SHORT_ZH: Record<Suit, string> = {
  blue: '蓝',
  green: '绿',
  red: '红',
  yellow: '黄',
};

const SPECIAL_META: Record<
  SpecialCardKind,
  {
    badge: string;
    imgSrc: string;
    accentHex: string;
    badgeBg: string;
  }
> = {
  dragon: {
    badge: '龙',
    imgSrc: './assets/cards/special-dragon.jpg',
    accentHex: '#d93636',
    badgeBg: '#5a1114',
  },
  fairy: {
    badge: '仙',
    imgSrc: './assets/cards/special-fairy.jpg',
    accentHex: '#38bdf8',
    badgeBg: '#123a54',
  },
  bomb: {
    badge: '炸',
    imgSrc: './assets/cards/special-bomb.jpg',
    accentHex: '#f97316',
    badgeBg: '#4c1e08',
  },
  werewolf: {
    badge: '狼',
    imgSrc: './assets/cards/special-werewolf.jpg',
    accentHex: '#94a3b8',
    badgeBg: '#1e293b',
  },
  juggler: {
    badge: '7½',
    imgSrc: './assets/cards/special-juggler.jpg',
    accentHex: '#eab308',
    badgeBg: '#4e3105',
  },
  cloud: {
    badge: '9¾',
    imgSrc: './assets/cards/special-cloud.jpg',
    accentHex: '#60a5fa',
    badgeBg: '#172e59',
  },
  shapeshifter: {
    badge: '变',
    imgSrc: './assets/cards/special-shapeshifter.jpg',
    accentHex: '#c084fc',
    badgeBg: '#39155d',
  },
};

function getCardAriaLabel(
  lang: Language,
  card?: Card,
  faceDown?: boolean,
  options?: CardPlayOptions,
): string {
  if (!card || faceDown) return lang === 'en' ? 'Card Back' : '牌背';
  if (card.kind === 'number') {
    return `${getSuitName(card.suit, lang)} ${card.rank}`;
  }
  if (card.kind === 'wizard') {
    return lang === 'en'
      ? `Wizard (${SUIT_META[card.variant].raceEn})`
      : `巫师 (${SUIT_META[card.variant].raceZh})`;
  }
  if (card.kind === 'jester') {
    return lang === 'en'
      ? `Jester (${SUIT_META[card.variant].raceEn})`
      : `小丑 (${SUIT_META[card.variant].raceZh})`;
  }
  const base = getSpecialCardInfo(card.special, lang).name;
  if (options?.declaredSuit) {
    return lang === 'en'
      ? `${base} · Declared ${getSuitName(options.declaredSuit, 'en')}`
      : `${base} · 宣告${SUIT_META[options.declaredSuit].nameZh}`;
  }
  if (options?.shapeshifterAs) {
    return lang === 'en'
      ? `${base} · ${options.shapeshifterAs === 'wizard' ? 'As Wizard' : 'As Jester'}`
      : `${base} · ${options.shapeshifterAs === 'wizard' ? '化作巫师' : '化作小丑'}`;
  }
  return base;
}

/**
 * Subtle antique-gold trump corner ribbon (top-right) used on 25th Anniversary
 * special cards (e.g., Juggler/Cloud declared as trump suit).
 */
const TrumpCornerRibbon: React.FC<{ compact: boolean }> = ({ compact }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute top-0 right-0 z-20 overflow-hidden ${
      compact ? 'h-5 w-5' : 'h-7 w-7'
    }`}
  >
    <div
      className="trump-sheen absolute top-0 right-0 h-full w-full"
      style={{
        background:
          'linear-gradient(225deg, #fff1be 0%, #dca94c 44%, #9c6e1e 50%, transparent 51%)',
      }}
    />
    <svg
      viewBox="0 0 12 12"
      className={`absolute ${compact ? 'top-[2px] right-[2px] h-2 w-2' : 'top-[3px] right-[3px] h-2.5 w-2.5'}`}
      fill="none"
    >
      <path
        d="M6 1L7.3 4.3L10.8 4.6L8.1 6.8L8.9 10.3L6 8.4L3.1 10.3L3.9 6.8L1.2 4.6L4.7 4.3Z"
        fill="#3a2307"
      />
    </svg>
  </div>
);

/**
 * Runtime option overlay pill for Juggler/Cloud declared suit or Shapeshifter
 * Wizard/Jester declaration.
 */
const SpecialOptionsOverlay: React.FC<{
  options?: CardPlayOptions;
  compact: boolean;
  hasNameplate: boolean;
  lang: Language;
}> = ({ options, compact, hasNameplate, lang }) => {
  if (!options?.declaredSuit && !options?.shapeshifterAs) return null;

  const bottomOffset = hasNameplate ? (compact ? 'bottom-[17px]' : 'bottom-[24px]') : 'bottom-1';

  if (options.declaredSuit) {
    const suit = options.declaredSuit;
    const meta = SUIT_META[suit];
    const shortZh = SUIT_SHORT_ZH[suit];
    return (
      <div
        className={`pointer-events-none absolute inset-x-1 z-20 flex justify-center ${bottomOffset}`}
      >
        <div
          className={`inline-flex items-center gap-1 rounded-full border border-[#fff3cf]/85 shadow-[0_2px_8px_rgba(0,0,0,0.68)] ${
            compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5'
          }`}
          style={{
            background: `linear-gradient(180deg, ${meta.colorHex} 0%, ${meta.darkHex} 100%)`,
          }}
        >
          <SuitCrest suit={suit} size={compact ? 10 : 12} className="text-white" />
          <span
            className={`font-bold tracking-tight text-white leading-none ${
              compact ? 'text-[8px]' : 'text-[10px]'
            }`}
          >
            {lang === 'en'
              ? getSuitShort(suit, 'en')
              : compact
                ? shortZh
                : `${shortZh}色`}
          </span>
        </div>
      </div>
    );
  }

  if (options.shapeshifterAs) {
    const isWizard = options.shapeshifterAs === 'wizard';
    return (
      <div
        className={`pointer-events-none absolute inset-x-1 z-20 flex justify-center ${bottomOffset}`}
      >
        <div
          className={`inline-flex items-center gap-1 rounded-full border shadow-[0_2px_8px_rgba(0,0,0,0.72)] ${
            compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5'
          } ${
            isWizard
              ? 'border-[#f5dfab] bg-[#2a1959]/95 text-[#fff2c8]'
              : 'border-[#f0abfc] bg-[#5e1f4e]/95 text-[#fce7f3]'
          }`}
        >
          <SpecialCrest
            kind={isWizard ? 'wizard' : 'jester'}
            size={compact ? 10 : 12}
            className={isWizard ? 'text-[#f5dfab]' : 'text-[#f5d0fe]'}
          />
          <span
            className={`font-bold leading-none whitespace-nowrap ${
              compact ? 'text-[8px]' : 'text-[10px]'
            }`}
          >
            {lang === 'en'
              ? isWizard ? 'Wizard' : 'Jester'
              : compact
                ? isWizard ? '巫师' : '小丑'
                : isWizard ? '化作巫师' : '化作小丑'}
          </span>
        </div>
      </div>
    );
  }

  return null;
};

/**
 * 25th Anniversary Special Card renderer (painted dark-fantasy artwork for the
 * 7 expansion cards: Dragon, Fairy, Bomb, Werewolf, Juggler, Cloud, Shapeshifter).
 */
const SpecialCardFace: React.FC<{
  special: SpecialCardKind;
  metrics: SizeMetrics;
  size: NonNullable<PlayingCardProps['size']>;
  isTrump: boolean;
  options?: CardPlayOptions;
  lang: Language;
}> = ({ special, metrics, size, isTrump, options, lang }) => {
  const isCompact = size === 'xs' || size === 'sm';
  const specialMeta = SPECIAL_META[special];
  const specialLoc = getSpecialCardInfo(special, lang);
  const isFractionalBadge = special === 'juggler' || special === 'cloud';

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#1b1410] p-[3px]`}
      style={{
        boxShadow: `inset 0 0 0 1.25px ${specialMeta.accentHex}cc`,
      }}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[6px] bg-[#140f0c]">
        <img
          src={specialMeta.imgSrc}
          alt={specialLoc.name}
          draggable={false}
          className="h-full w-full object-cover object-center"
        />

        {/* Atmospheric top & bottom scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(16, 11, 8, 0.65) 0%, rgba(16, 11, 8, 0.05) 32%, rgba(16, 11, 8, 0.1) 62%, rgba(16, 10, 7, 0.92) 100%)',
          }}
        />

        {/* Crisp top-left corner badge + SpecialCrest */}
        <div className="absolute top-1 left-1 z-10 flex flex-col items-center gap-0.5">
          <span
            className={`inline-flex items-center justify-center rounded-[5px] border border-[#f5dfab]/80 font-bold text-[#fff6dc] shadow-[0_2px_6px_rgba(0,0,0,0.72)] ${
              isFractionalBadge ? 'font-num' : 'font-display'
            } ${
              isCompact
                ? isFractionalBadge
                  ? 'h-4 px-1 text-[9px]'
                  : 'h-4 min-w-[16px] px-0.5 text-[9px]'
                : isFractionalBadge
                  ? 'h-6 px-1.5 text-[11px]'
                  : 'h-6 min-w-[24px] px-1 text-[11px]'
            }`}
            style={{ backgroundColor: `${specialMeta.badgeBg}eb` }}
          >
            {lang === 'en' ? (isFractionalBadge ? specialMeta.badge : specialLoc.badge) : specialMeta.badge}
          </span>
          {!isCompact && (
            <span
              className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#f5dfab]/60 shadow-sm"
              style={{ backgroundColor: `${specialMeta.badgeBg}d9` }}
            >
              <SpecialCrest kind={special} size={11} />
            </span>
          )}
        </div>

        {/* Trump shimmer if Juggler/Cloud declared as trump suit */}
        {isTrump && <TrumpCornerRibbon compact={isCompact} />}

        {/* Declared suit or Shapeshifter choice badge */}
        <SpecialOptionsOverlay
          options={options}
          compact={isCompact}
          hasNameplate={metrics.showNameplate}
          lang={lang}
        />

        {/* Dark-vellum gilded bottom nameplate */}
        {metrics.showNameplate && (
          <div
            className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 border-t border-[#e2be76]/60 px-1 py-[3px]"
            style={{ backgroundColor: 'rgba(26, 17, 11, 0.92)' }}
          >
            {!isCompact && <SpecialCrest kind={special} size={12} />}
            <span
              className={`truncate font-display font-bold tracking-[0.06em] text-[#faeccb] leading-none ${metrics.nameplateText}`}
            >
              {specialLoc.name}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

function getOriginalCardImgSrc(card: Card): string | null {
  if (card.kind === 'number') {
    return `./assets/original/num-${card.suit}-${card.rank}.webp`;
  }
  if (card.kind === 'wizard') {
    return `./assets/original/wizard-${card.variant}.webp`;
  }
  if (card.kind === 'jester') {
    return `./assets/original/jester-${card.variant}.webp`;
  }
  return null;
}

const OriginalCardBackFace: React.FC<{ metrics: SizeMetrics }> = ({ metrics }) => (
  <div
    className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#181410] ring-1 ring-[#c99c4a]/65`}
  >
    <img
      src="./assets/original/card-back.webp"
      alt="AMIGO 原版巫师牌牌背"
      draggable={false}
      className="h-full w-full object-fill"
    />
  </div>
);

const OriginalCardFace: React.FC<{
  card: Card;
  metrics: SizeMetrics;
  size: NonNullable<PlayingCardProps['size']>;
  isTrump: boolean;
  options?: CardPlayOptions;
  lang: Language;
}> = ({ card, metrics, size, isTrump, options, lang }) => {
  const src = getOriginalCardImgSrc(card);
  if (!src && card.kind === 'special') {
    return (
      <SpecialCardFace
        special={card.special}
        metrics={metrics}
        size={size}
        isTrump={isTrump}
        options={options}
        lang={lang}
      />
    );
  }

  const isCompact = size === 'xs' || size === 'sm';
  const aria = getCardAriaLabel(lang, card, false, options);

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#181410] ring-1 ${
        isTrump ? 'ring-[#f5dfab]' : 'ring-[#d9c8a4]/65'
      }`}
    >
      <img
        src={src ?? './assets/original/card-back.webp'}
        alt={aria}
        draggable={false}
        className="h-full w-full object-fill"
      />
      {/* Crisp subtle trump badge placed top-center so all 4 original AMIGO corner numbers stay 100% unobstructed */}
      {isTrump && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-[2px] left-1/2 z-20 -translate-x-1/2 inline-flex items-center gap-0.5 rounded-full border border-[#fff2be]/90 bg-[#523508]/92 font-bold text-[#fff4d4] shadow-[0_2px_6px_rgba(0,0,0,0.75)] ${
            isCompact ? 'px-1 py-[0.5px] text-[7px] leading-none' : 'px-1.5 py-[1px] text-[9px] leading-none'
          }`}
        >
          <span>{lang === 'en' ? 'T' : '主'}</span>
        </div>
      )}
    </div>
  );
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  size = 'lg',
  playable = false,
  disabled = false,
  disabledReason = null,
  selected = false,
  isTrump = false,
  isWinning = false,
  options,
  onClick,
  onMouseEnter,
  className = '',
}) => {
  const { lang } = useLanguage();
  const metrics = SIZE_METRICS[size];
  const isFaceDown = !card || faceDown;
  const isInteractive = Boolean(onClick);
  const canClick = isInteractive && !disabled;

  const stateClasses = [
    'relative inline-block shrink-0 select-none text-left align-top',
    metrics.box,
    metrics.radius,
    'shadow-[0_6px_16px_rgba(0,0,0,0.45)]',
    playable && !disabled && !selected ? 'cursor-pointer card-playable-lift' : '',
    playable && !disabled && selected ? 'cursor-pointer transition-transform duration-150' : '',
    disabled ? 'opacity-55 saturate-50 cursor-not-allowed' : '',
    selected
      ? '-translate-y-3 ring-2 ring-[#f5dfab] shadow-[0_14px_26px_rgba(0,0,0,0.6),0_0_20px_rgba(226,190,118,0.68)]'
      : '',
    isWinning ? 'ring-2 ring-[#fff1c2] card-winning-glow' : '',
    !selected && !isWinning && isTrump && !isFaceDown
      ? 'ring-1 ring-[#e2be76]/85'
      : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const ariaLabel = getCardAriaLabel(lang, card, isFaceDown, options);
  const tooltip = disabled && disabledReason ? disabledReason : undefined;

  const content = isFaceDown ? (
    <OriginalCardBackFace metrics={metrics} />
  ) : (
    <OriginalCardFace
      card={card}
      metrics={metrics}
      size={size}
      isTrump={isTrump}
      options={options}
      lang={lang}
    />
  );

  if (isInteractive) {
    return (
      <button
        type="button"
        data-card-surface="true"
        disabled={disabled}
        title={tooltip}
        aria-label={tooltip ? `${ariaLabel}（${tooltip}）` : ariaLabel}
        onClick={() => {
          if (canClick && onClick) onClick();
        }}
        onMouseEnter={onMouseEnter}
        className={`${stateClasses} border-0 bg-transparent p-0 focus-visible:z-30`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      data-card-surface="true"
      aria-label={ariaLabel}
      title={tooltip}
      onMouseEnter={onMouseEnter}
      className={stateClasses}
    >
      {content}
    </div>
  );
};
