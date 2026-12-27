import React from 'react';
import {
  SUIT_META,
  type Card,
  type CardPlayOptions,
  type CardStyle,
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
  card?: Card; // If omitted or faceDown=true, renders Card Back
  faceDown?: boolean;
  styleMode?: CardStyle;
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
  cornerPad: string;
  rankText: string;
  specialBadgeText: string;
  cornerIcon: number;
  centerIcon: number;
  bgaCenterRank: string;
  bgaHeaderHeight: string;
  bgaHeaderRank: string;
  nameplateText: string;
  showBottomCorner: boolean;
  showNameplate: boolean;
  showSubCaption: boolean;
  compactOptionPill: boolean;
}

const SIZE_METRICS: Record<NonNullable<PlayingCardProps['size']>, SizeMetrics> = {
  xs: {
    box: 'w-11 h-16',
    radius: 'rounded-[6px]',
    cornerPad: 'px-1 py-0.5',
    rankText: 'text-[10px] leading-none',
    specialBadgeText: 'text-[10px] leading-none',
    cornerIcon: 9,
    centerIcon: 16,
    bgaCenterRank: 'text-[15px] leading-none',
    bgaHeaderHeight: 'h-[17px] px-1',
    bgaHeaderRank: 'text-[10px] leading-none',
    nameplateText: 'text-[8px]',
    showBottomCorner: false,
    showNameplate: false,
    showSubCaption: false,
    compactOptionPill: true,
  },
  sm: {
    box: 'w-16 h-24',
    radius: 'rounded-[8px]',
    cornerPad: 'px-1.5 py-1',
    rankText: 'text-xs leading-none',
    specialBadgeText: 'text-[11px] leading-none',
    cornerIcon: 11,
    centerIcon: 24,
    bgaCenterRank: 'text-[22px] leading-none',
    bgaHeaderHeight: 'h-[22px] px-1.5',
    bgaHeaderRank: 'text-xs leading-none',
    nameplateText: 'text-[9px]',
    showBottomCorner: false,
    showNameplate: true,
    showSubCaption: false,
    compactOptionPill: true,
  },
  md: {
    box: 'w-[84px] h-[124px]',
    radius: 'rounded-[9px]',
    cornerPad: 'px-1.5 py-1',
    rankText: 'text-[15px] leading-none',
    specialBadgeText: 'text-[13px] leading-none',
    cornerIcon: 14,
    centerIcon: 36,
    bgaCenterRank: 'text-[30px] leading-none',
    bgaHeaderHeight: 'h-[26px] px-1.5',
    bgaHeaderRank: 'text-sm leading-none',
    nameplateText: 'text-[10px]',
    showBottomCorner: true,
    showNameplate: true,
    showSubCaption: false,
    compactOptionPill: false,
  },
  lg: {
    box: 'w-[104px] h-[152px]',
    radius: 'rounded-[10px]',
    cornerPad: 'px-2 py-1.5',
    rankText: 'text-[18px] leading-none',
    specialBadgeText: 'text-[15px] leading-none',
    cornerIcon: 16,
    centerIcon: 44,
    bgaCenterRank: 'text-[38px] leading-none',
    bgaHeaderHeight: 'h-[30px] px-2',
    bgaHeaderRank: 'text-base leading-none',
    nameplateText: 'text-[11px]',
    showBottomCorner: true,
    showNameplate: true,
    showSubCaption: true,
    compactOptionPill: false,
  },
  xl: {
    box: 'w-[132px] h-[194px]',
    radius: 'rounded-[12px]',
    cornerPad: 'px-2.5 py-2',
    rankText: 'text-[22px] leading-none',
    specialBadgeText: 'text-[18px] leading-none',
    cornerIcon: 20,
    centerIcon: 56,
    bgaCenterRank: 'text-[48px] leading-none',
    bgaHeaderHeight: 'h-[36px] px-2.5',
    bgaHeaderRank: 'text-lg leading-none',
    nameplateText: 'text-xs',
    showBottomCorner: true,
    showNameplate: true,
    showSubCaption: true,
    compactOptionPill: false,
  },
};

/**
 * Ink & heraldic tint tuning per suit so numerals maintain high contrast on
 * warm illuminated parchment (`#faf3e2`) while preserving rich jewel saturation.
 */
const SUIT_VISUALS: Record<
  Suit,
  {
    inkHex: string;
    shortZh: string;
    washBg: string;
    frameBorder: string;
    bgaBg: string;
  }
> = {
  blue: {
    inkHex: '#1846b8',
    shortZh: '蓝',
    washBg: 'radial-gradient(circle, rgba(37, 99, 235, 0.2) 0%, rgba(37, 99, 235, 0.05) 62%, transparent 100%)',
    frameBorder: 'rgba(37, 99, 235, 0.42)',
    bgaBg: '#eff6ff',
  },
  green: {
    inkHex: '#0f6a30',
    shortZh: '绿',
    washBg: 'radial-gradient(circle, rgba(21, 128, 61, 0.2) 0%, rgba(21, 128, 61, 0.05) 62%, transparent 100%)',
    frameBorder: 'rgba(21, 128, 61, 0.42)',
    bgaBg: '#ecfdf5',
  },
  red: {
    inkHex: '#b31d20',
    shortZh: '红',
    washBg: 'radial-gradient(circle, rgba(200, 40, 41, 0.2) 0%, rgba(200, 40, 41, 0.05) 62%, transparent 100%)',
    frameBorder: 'rgba(200, 40, 41, 0.42)',
    bgaBg: '#fef2f2',
  },
  yellow: {
    inkHex: '#925d05',
    shortZh: '黄',
    washBg: 'radial-gradient(circle, rgba(212, 148, 25, 0.25) 0%, rgba(212, 148, 25, 0.06) 62%, transparent 100%)',
    frameBorder: 'rgba(180, 122, 16, 0.48)',
    bgaBg: '#fffbeb',
  },
};

const SPECIAL_META: Record<
  SpecialCardKind,
  {
    badge: string;
    titleZh: string;
    imgSrc: string;
    accentHex: string;
    badgeBg: string;
    bgaHeaderHex: string;
    bgaTintHex: string;
  }
> = {
  dragon: {
    badge: '龙',
    titleZh: '巨龙',
    imgSrc: './assets/cards/special-dragon.jpg',
    accentHex: '#d93636',
    badgeBg: '#5a1114',
    bgaHeaderHex: '#991b1b',
    bgaTintHex: '#fef2f2',
  },
  fairy: {
    badge: '仙',
    titleZh: '仙女',
    imgSrc: './assets/cards/special-fairy.jpg',
    accentHex: '#38bdf8',
    badgeBg: '#123a54',
    bgaHeaderHex: '#0369a1',
    bgaTintHex: '#f0f9ff',
  },
  bomb: {
    badge: '炸',
    titleZh: '炸弹',
    imgSrc: './assets/cards/special-bomb.jpg',
    accentHex: '#f97316',
    badgeBg: '#4c1e08',
    bgaHeaderHex: '#c2410c',
    bgaTintHex: '#fff7ed',
  },
  werewolf: {
    badge: '狼',
    titleZh: '狼人',
    imgSrc: './assets/cards/special-werewolf.jpg',
    accentHex: '#94a3b8',
    badgeBg: '#1e293b',
    bgaHeaderHex: '#334155',
    bgaTintHex: '#f8fafc',
  },
  juggler: {
    badge: '7½',
    titleZh: '杂耍者',
    imgSrc: './assets/cards/special-juggler.jpg',
    accentHex: '#eab308',
    badgeBg: '#4e3105',
    bgaHeaderHex: '#a16207',
    bgaTintHex: '#fefce8',
  },
  cloud: {
    badge: '9¾',
    titleZh: '云朵',
    imgSrc: './assets/cards/special-cloud.jpg',
    accentHex: '#60a5fa',
    badgeBg: '#172e59',
    bgaHeaderHex: '#1d4ed8',
    bgaTintHex: '#eff6ff',
  },
  shapeshifter: {
    badge: '变',
    titleZh: '变形怪',
    imgSrc: './assets/cards/special-shapeshifter.jpg',
    accentHex: '#c084fc',
    badgeBg: '#39155d',
    bgaHeaderHex: '#6d28d9',
    bgaTintHex: '#faf5ff',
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
 * Tiny gilded crown flourish placed atop central medallion on royal ranks (11, 12, 13).
 */
const RoyalCrownFlourish: React.FC<{ size: number }> = ({ size }) => (
  <svg
    width={size}
    height={Math.round(size * 0.56)}
    viewBox="0 0 28 16"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M3 13L5.6 5.2L10.3 9.4L14 2.4L17.7 9.4L22.4 5.2L25 13H3Z"
      fill="#d7a647"
      stroke="#7a5414"
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d="M5 14.3H23" stroke="#9b6d1f" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="14" cy="2.2" r="1.4" fill="#fff2c2" />
    <circle cx="5.4" cy="4.8" r="1.1" fill="#f7de9c" />
    <circle cx="22.6" cy="4.8" r="1.1" fill="#f7de9c" />
  </svg>
);

/**
 * Subtle antique-gold trump corner ribbon (top-right) so trump cards are
 * unmistakably recognizable in hand without colliding with top-left rank index.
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
 * Wizard/Jester declaration. Positioned cleanly above the bottom nameplate so it
 * never collides with top-left corner indices or top-right trump ribbons.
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
    const visual = SUIT_VISUALS[suit];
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
                ? visual.shortZh
                : `${visual.shortZh}色`}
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
 * Renders the Card Back (`./assets/cards/card-back.jpg`) inside an ivory-gold cardstock frame.
 */
const CardBackFace: React.FC<{ metrics: SizeMetrics }> = ({ metrics }) => (
  <div
    className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#f4e7c8] p-[3px] ring-1 ring-inset ring-[#b88c3e]/70`}
  >
    <div className="relative h-full w-full overflow-hidden rounded-[6px] border border-[#c99c4a]/80 bg-[#101c2c]">
      <img
        src="./assets/cards/card-back.jpg"
        alt="WizardCard 牌背"
        draggable={false}
        className="h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          boxShadow: 'inset 0 0 10px rgba(7, 12, 20, 0.45)',
        }}
      />
    </div>
  </div>
);

/**
 * Illustrated Grimoire Edition card face renderer.
 */
const IllustratedCardFace: React.FC<{
  card: Card;
  metrics: SizeMetrics;
  size: NonNullable<PlayingCardProps['size']>;
  isTrump: boolean;
  options?: CardPlayOptions;
  lang: Language;
}> = ({ card, metrics, size, isTrump, options, lang }) => {
  const isCompact = size === 'xs' || size === 'sm';

  // ---------------- NUMBER CARD (1..13) ----------------
  if (card.kind === 'number') {
    const suitMeta = SUIT_META[card.suit];
    const visual = SUIT_VISUALS[card.suit];
    const isRoyal = card.rank >= 11;

    return (
      <div
        className={`parchment-card-face relative h-full w-full overflow-hidden ${metrics.radius} border border-[#dfd0ac]`}
      >
        {/* Double-hairline illuminated filigree inner frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-[6px]"
          style={{
            border: `1px solid ${isTrump ? 'rgba(201, 156, 74, 0.85)' : visual.frameBorder}`,
          }}
        />
        {!isCompact && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[6px] rounded-[4px]"
            style={{
              border: `0.75px solid ${isRoyal ? 'rgba(196, 148, 58, 0.55)' : 'rgba(146, 118, 74, 0.24)'}`,
            }}
          />
        )}

        {/* Top-left rank & SuitCrest index (always crisp in overlapped hand fans) */}
        <div
          className={`absolute top-0 left-0 z-10 flex flex-col items-center ${metrics.cornerPad}`}
          style={{ color: visual.inkHex }}
        >
          <span className={`font-num font-bold tracking-tight ${metrics.rankText}`}>
            {card.rank}
          </span>
          <SuitCrest suit={card.suit} size={metrics.cornerIcon} className="mt-[1px]" />
        </div>

        {/* Inverted bottom-right index */}
        {metrics.showBottomCorner && (
          <div
            aria-hidden="true"
            className={`absolute right-0 bottom-0 z-10 flex rotate-180 flex-col items-center ${metrics.cornerPad}`}
            style={{ color: visual.inkHex }}
          >
            <span className={`font-num font-bold tracking-tight ${metrics.rankText}`}>
              {card.rank}
            </span>
            <SuitCrest suit={card.suit} size={metrics.cornerIcon} className="mt-[1px]" />
          </div>
        )}

        {/* Central Heraldic Medallion */}
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center px-2 ${
            size === 'xs' ? 'pt-3.5 pl-1.5' : ''
          }`}
        >
          {isRoyal && !isCompact && (
            <div className="-mb-1 z-10">
              <RoyalCrownFlourish size={size === 'xl' ? 28 : size === 'lg' ? 22 : 18} />
            </div>
          )}

          <div
            className="relative flex items-center justify-center rounded-full"
            style={{
              width: metrics.centerIcon + (isCompact ? 8 : 16),
              height: metrics.centerIcon + (isCompact ? 8 : 16),
              background: visual.washBg,
              boxShadow: isRoyal
                ? 'inset 0 0 0 1.25px rgba(196, 148, 58, 0.72), 0 1px 6px rgba(146, 106, 30, 0.22)'
                : `inset 0 0 0 1px ${visual.frameBorder}`,
            }}
          >
            {/* Inner filigree ring on md+ */}
            {!isCompact && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[3px] rounded-full border border-dashed"
                style={{
                  borderColor: isRoyal ? 'rgba(182, 134, 46, 0.52)' : 'rgba(120, 96, 62, 0.25)',
                }}
              />
            )}
            <SuitCrest
              suit={card.suit}
              size={metrics.centerIcon}
              className="relative z-10 drop-shadow-[0_1px_1px_rgba(42,29,20,0.2)]"
            />
          </div>

          {/* Rank calligraphy & realm inscription beneath central medallion */}
          {!isCompact && (
            <div className="mt-0.5 flex flex-col items-center leading-none">
              <span
                className={`font-display font-bold tracking-[0.06em] ${
                  size === 'xl' ? 'text-[15px]' : size === 'lg' ? 'text-[12px]' : 'text-[10px]'
                }`}
                style={{ color: visual.inkHex }}
              >
                {card.rank}
              </span>
              {metrics.showSubCaption && (
                <div className="mt-[2px] flex items-center gap-1 text-[9px] font-semibold tracking-[0.14em] text-[#3d2d1e]">
                  <span className="h-[1px] w-2 bg-[#8d6b38]/75" />
                  <span className="font-display">{suitMeta.raceZh}</span>
                  <span className="h-[1px] w-2 bg-[#8d6b38]/75" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Trump Gold Shimmer Corner Ribbon */}
        {isTrump && <TrumpCornerRibbon compact={isCompact} />}
      </div>
    );
  }

  // ---------------- WIZARD CARD (W) ----------------
  if (card.kind === 'wizard') {
    const realmMeta = SUIT_META[card.variant];
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#17112a] p-[3px]`}
        style={{
          boxShadow: 'inset 0 0 0 1.25px rgba(226, 190, 118, 0.78)',
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-[6px] bg-[#120d22]">
          <img
            src="./assets/cards/wizard-arcane.jpg"
            alt="巫师"
            draggable={false}
            className="h-full w-full object-cover object-top"
          />

          {/* Top & bottom subtle readable gradient scrims */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(16, 10, 34, 0.62) 0%, rgba(16, 10, 34, 0.06) 32%, rgba(16, 10, 34, 0.08) 64%, rgba(15, 9, 32, 0.9) 100%)',
            }}
          />

          {/* Luminous gilded top-left W badge + realm variant jewel */}
          <div className="absolute top-1 left-1 z-10 flex flex-col items-center gap-0.5">
            <span
              className={`inline-flex items-center justify-center rounded-[5px] border border-[#f5dfab]/85 bg-[#201348]/92 font-display font-bold text-[#fff1c7] shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                isCompact ? 'h-4 w-4 text-[10px]' : 'h-6 w-6 text-[13px]'
              }`}
            >
              W
            </span>
            <span
              title={realmMeta.nameZh}
              className={`inline-flex items-center justify-center rounded-full border border-[#f5dfab]/75 shadow-sm ${
                isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'
              }`}
              style={{ backgroundColor: realmMeta.darkHex }}
            >
              <SuitCrest
                suit={card.variant}
                size={isCompact ? 9 : 11}
                className="text-[#fff6dc]"
              />
            </span>
          </div>

          {/* Subtle top-right realm jewel highlight + mirrored bottom-right W badge on md+ */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 h-2 w-2 rounded-full border border-[#f5dfab]/80 shadow-sm"
            style={{ backgroundColor: realmMeta.colorHex }}
          />
          {metrics.showBottomCorner && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1 bottom-[23px] z-10 inline-flex h-5 w-5 rotate-180 items-center justify-center rounded-[4px] border border-[#f5dfab]/75 bg-[#201348]/88 font-display text-[11px] font-bold text-[#fff1c7] shadow-sm"
            >
              W
            </span>
          )}

          {/* Deep indigo-gold bottom nameplate */}
          {metrics.showNameplate && (
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 border-t border-[#e2be76]/60 bg-[#190f38]/92 px-1 py-[3px]">
              {!isCompact && (
                <SpecialCrest kind="wizard" size={12} className="text-[#f5dfab]" />
              )}
              <span
                className={`font-display font-bold tracking-[0.14em] text-[#fdf0c9] leading-none ${metrics.nameplateText}`}
              >
                {lang === 'en' ? 'Wizard' : '巫师'}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------- JESTER CARD (N) ----------------
  if (card.kind === 'jester') {
    const realmMeta = SUIT_META[card.variant];
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${metrics.radius} bg-[#25122d] p-[3px]`}
        style={{
          boxShadow: 'inset 0 0 0 1.25px rgba(217, 152, 206, 0.72)',
        }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-[6px] bg-[#1b0e22]">
          <img
            src="./assets/cards/jester-fool.jpg"
            alt="小丑"
            draggable={false}
            className="h-full w-full object-cover object-top"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(35, 13, 44, 0.58) 0%, rgba(35, 13, 44, 0.06) 32%, rgba(35, 13, 44, 0.1) 66%, rgba(30, 12, 38, 0.9) 100%)',
            }}
          />

          {/* Amethyst-gold top-left N badge + realm variant jewel */}
          <div className="absolute top-1 left-1 z-10 flex flex-col items-center gap-0.5">
            <span
              className={`inline-flex items-center justify-center rounded-[5px] border border-[#f5d59c]/85 bg-[#531c49]/92 font-display font-bold text-[#fdecc4] shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                isCompact ? 'h-4 w-4 text-[10px]' : 'h-6 w-6 text-[13px]'
              }`}
            >
              N
            </span>
            <span
              title={realmMeta.nameZh}
              className={`inline-flex items-center justify-center rounded-full border border-[#f5d59c]/70 shadow-sm ${
                isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'
              }`}
              style={{ backgroundColor: realmMeta.darkHex }}
            >
              <SuitCrest
                suit={card.variant}
                size={isCompact ? 9 : 11}
                className="text-[#fff6dc]"
              />
            </span>
          </div>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 right-1 h-2 w-2 rounded-full border border-[#f5d59c]/80 shadow-sm"
            style={{ backgroundColor: realmMeta.colorHex }}
          />
          {metrics.showBottomCorner && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1 bottom-[23px] z-10 inline-flex h-5 w-5 rotate-180 items-center justify-center rounded-[4px] border border-[#f5d59c]/75 bg-[#531c49]/88 font-display text-[11px] font-bold text-[#fdecc4] shadow-sm"
            >
              N
            </span>
          )}

          {/* Bottom nameplate */}
          {metrics.showNameplate && (
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 border-t border-[#dca5cf]/55 bg-[#311338]/92 px-1 py-[3px]">
              {!isCompact && (
                <SpecialCrest kind="jester" size={12} className="text-[#f5d59c]" />
              )}
              <span
                className={`font-display font-bold tracking-[0.14em] text-[#fcebd2] leading-none ${metrics.nameplateText}`}
              >
                {lang === 'en' ? 'Jester' : '小丑'}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------- 25TH ANNIVERSARY SPECIAL CARDS ----------------
  const specialMeta = SPECIAL_META[card.special];
  const specialLoc = getSpecialCardInfo(card.special, lang);
  const isFractionalBadge = card.special === 'juggler' || card.special === 'cloud';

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
              <SpecialCrest kind={card.special} size={11} />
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
            {!isCompact && <SpecialCrest kind={card.special} size={12} />}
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

/**
 * High-contrast BGA Tournament Classic card face renderer engineered for
 * instantaneous scan speed across 15-20 card hands.
 */
const BgaClassicCardFace: React.FC<{
  card: Card;
  metrics: SizeMetrics;
  size: NonNullable<PlayingCardProps['size']>;
  isTrump: boolean;
  options?: CardPlayOptions;
  lang: Language;
}> = ({ card, metrics, size, isTrump, options, lang }) => {
  const isCompact = size === 'xs' || size === 'sm';

  // ---------------- NUMBER CARD (BGA Classic) ----------------
  if (card.kind === 'number') {
    const suitMeta = SUIT_META[card.suit];
    const visual = SUIT_VISUALS[card.suit];

    return (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden ${metrics.radius}`}
        style={{
          backgroundColor: '#fffef9',
          border: `2.5px solid ${suitMeta.colorHex}`,
        }}
      >
        {/* Solid saturated suit top header bar for instant fanned scanning */}
        <div
          className={`flex shrink-0 items-center justify-between ${metrics.bgaHeaderHeight}`}
          style={{ backgroundColor: suitMeta.colorHex }}
        >
          <div className={`flex items-center ${size === 'xs' ? 'gap-0.5' : 'gap-1'}`}>
            <span className={`font-num font-bold text-white ${metrics.bgaHeaderRank}`}>
              {card.rank}
            </span>
            <SuitCrest suit={card.suit} size={metrics.cornerIcon} className="text-white" />
          </div>
          {isTrump &&
            (size === 'xs' ? (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fef08a] ring-1 ring-[#5a3b04]/50"
              />
            ) : (
              <span className="rounded bg-[#fef08a] px-1 py-[1px] text-[9px] font-extrabold leading-none text-[#5a3b04]">
                {lang === 'en' ? 'T' : '主'}
              </span>
            ))}
        </div>

        {/* Extra-large high-contrast center numeral & crest */}
        <div
          className="relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1"
          style={{ backgroundColor: visual.bgaBg }}
        >
          <span
            className={`font-num font-bold tracking-tight ${metrics.bgaCenterRank}`}
            style={{ color: visual.inkHex }}
          >
            {card.rank}
          </span>
          <SuitCrest
            suit={card.suit}
            size={size === 'xs' ? 13 : isCompact ? 16 : Math.round(metrics.centerIcon * 0.65)}
          />
        </div>

        {/* Crisp bottom-right mini index */}
        {metrics.showBottomCorner && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-2 bottom-1.5 flex items-center gap-0.5 opacity-85"
            style={{ color: visual.inkHex }}
          >
            <span className="font-num text-[11px] font-bold leading-none">{card.rank}</span>
          </div>
        )}
      </div>
    );
  }

  // ---------------- WIZARD (BGA Classic: Royal Violet & Gold) ----------------
  if (card.kind === 'wizard') {
    const realmMeta = SUIT_META[card.variant];
    return (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden ${metrics.radius} border-[2.5px] border-[#4c1d95] bg-[#f5f3ff]`}
      >
        <div
          className={`flex shrink-0 items-center justify-between bg-[#4c1d95] ${metrics.bgaHeaderHeight}`}
        >
          <div className="flex items-center gap-1">
            <span className={`font-display font-bold text-[#fde68a] ${metrics.bgaHeaderRank}`}>
              W
            </span>
            <SpecialCrest kind="wizard" size={metrics.cornerIcon} className="text-[#fde68a]" />
          </div>
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/80"
            style={{ backgroundColor: realmMeta.colorHex }}
          />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-1 bg-gradient-to-b from-[#ede9fe] to-[#ddd6fe]">
          <span
            className={`font-display font-bold text-[#3b1578] ${metrics.bgaCenterRank}`}
          >
            W
          </span>
          <SpecialCrest
            kind="wizard"
            size={isCompact ? 16 : Math.round(metrics.centerIcon * 0.68)}
            className="text-[#4c1d95]"
          />
        </div>

        {metrics.showNameplate && (
          <div className="flex shrink-0 items-center justify-center bg-[#3b1578] py-[2px]">
            <span
              className={`font-display font-bold tracking-[0.14em] text-[#fde68a] leading-none ${metrics.nameplateText}`}
            >
              {lang === 'en' ? 'Wizard' : '巫师'}
            </span>
          </div>
        )}
      </div>
    );
  }

  // ---------------- JESTER (BGA Classic: High-Contrast Teal/Slate) ----------------
  if (card.kind === 'jester') {
    const realmMeta = SUIT_META[card.variant];
    return (
      <div
        className={`relative flex h-full w-full flex-col overflow-hidden ${metrics.radius} border-[2.5px] border-[#0f766e] bg-[#f0fdfa]`}
      >
        <div
          className={`flex shrink-0 items-center justify-between bg-[#0f766e] ${metrics.bgaHeaderHeight}`}
        >
          <div className="flex items-center gap-1">
            <span className={`font-display font-bold text-white ${metrics.bgaHeaderRank}`}>
              N
            </span>
            <SpecialCrest kind="jester" size={metrics.cornerIcon} className="text-[#ccfbf1]" />
          </div>
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/80"
            style={{ backgroundColor: realmMeta.colorHex }}
          />
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-1 bg-gradient-to-b from-[#f0fdfa] to-[#ccfbf1]">
          <span
            className={`font-display font-bold text-[#115e59] ${metrics.bgaCenterRank}`}
          >
            N
          </span>
          <SpecialCrest
            kind="jester"
            size={isCompact ? 16 : Math.round(metrics.centerIcon * 0.68)}
            className="text-[#0f766e]"
          />
        </div>

        {metrics.showNameplate && (
          <div className="flex shrink-0 items-center justify-center bg-[#115e59] py-[2px]">
            <span
              className={`font-display font-bold tracking-[0.14em] text-[#e6fffa] leading-none ${metrics.nameplateText}`}
            >
              {lang === 'en' ? 'Jester' : '小丑'}
            </span>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 25TH ANNIVERSARY SPECIAL CARDS (BGA Classic) ----------------
  const specialMeta = SPECIAL_META[card.special];
  const specialLoc = getSpecialCardInfo(card.special, lang);
  const isFractional = card.special === 'juggler' || card.special === 'cloud';
  const badgeText = lang === 'en' ? (isFractional ? specialMeta.badge : specialLoc.badge) : specialMeta.badge;

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden ${metrics.radius}`}
      style={{
        backgroundColor: specialMeta.bgaTintHex,
        border: `2.5px solid ${specialMeta.bgaHeaderHex}`,
      }}
    >
      <div
        className={`flex shrink-0 items-center justify-between ${metrics.bgaHeaderHeight}`}
        style={{ backgroundColor: specialMeta.bgaHeaderHex }}
      >
        <span
          className={`font-bold text-white ${isFractional ? 'font-num' : 'font-display'} ${metrics.bgaHeaderRank}`}
        >
          {badgeText}
        </span>
        {isTrump ? (
          <span className="rounded bg-[#fef08a] px-1 py-[1px] text-[9px] font-extrabold leading-none text-[#5a3b04]">
            {lang === 'en' ? 'T' : '主'}
          </span>
        ) : (
          <SpecialCrest kind={card.special} size={metrics.cornerIcon} className="text-white" />
        )}
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center gap-1 px-1">
        <SpecialCrest
          kind={card.special}
          size={isCompact ? 20 : Math.round(metrics.centerIcon * 0.85)}
        />
        {!isCompact && (
          <span
            className={`font-bold leading-none ${isFractional ? 'font-num text-sm' : 'font-display text-xs'}`}
            style={{ color: specialMeta.bgaHeaderHex }}
          >
            {badgeText}
          </span>
        )}
      </div>

      <SpecialOptionsOverlay
        options={options}
        compact={isCompact}
        hasNameplate={metrics.showNameplate}
        lang={lang}
      />

      {metrics.showNameplate && (
        <div
          className="flex shrink-0 items-center justify-center py-[2px]"
          style={{ backgroundColor: specialMeta.bgaHeaderHex }}
        >
          <span
            className={`truncate font-display font-bold tracking-[0.06em] text-white leading-none ${metrics.nameplateText}`}
          >
            {specialLoc.name}
          </span>
        </div>
      )}
    </div>
  );
};

const ORIGINAL_SIZE_BOX: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-[42px] h-[68px]',
  sm: 'w-[60px] h-[98px]',
  md: 'w-[80px] h-[132px]',
  lg: 'w-[98px] h-[160px]',
  xl: 'w-[122px] h-[200px]',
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
  // 25th Anniversary Special cards seamlessly reuse the high-res dark-fantasy painted face
  if (!src) {
    return (
      <IllustratedCardFace
        card={card}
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
        src={src}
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
  styleMode = 'original',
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
  const boxClass = styleMode === 'original' ? ORIGINAL_SIZE_BOX[size] : metrics.box;

  const stateClasses = [
    'relative inline-block shrink-0 select-none text-left align-top',
    boxClass,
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
    styleMode === 'original' ? (
      <OriginalCardBackFace metrics={metrics} />
    ) : (
      <CardBackFace metrics={metrics} />
    )
  ) : styleMode === 'original' ? (
    <OriginalCardFace
      card={card}
      metrics={metrics}
      size={size}
      isTrump={isTrump}
      options={options}
      lang={lang}
    />
  ) : styleMode === 'bgaClassic' ? (
    <BgaClassicCardFace
      card={card}
      metrics={metrics}
      size={size}
      isTrump={isTrump}
      options={options}
      lang={lang}
    />
  ) : (
    <IllustratedCardFace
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
      title={tooltip}
      aria-label={ariaLabel}
      onMouseEnter={onMouseEnter}
      className={stateClasses}
    >
      {content}
    </div>
  );
};
