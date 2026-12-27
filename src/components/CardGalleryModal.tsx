import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Layers,
  LayoutGrid,
  Palette,
  Sparkles,
  Wand2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ALL_SPECIAL_CARDS,
  SUITS,
  SUIT_META,
  type Card,
  type CardStyle,
  type Suit,
} from '../engine/types';
import { SPECIAL_CARD_META } from '../engine/deck';
import { getSpecialCardInfo, getSuitName, useLanguage, type Language } from '../i18n';
import { PlayingCard } from './PlayingCard';
import { SpecialCrest, SuitCrest } from './SuitCrest';

export interface CardGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type GalleryCategory =
  | 'all'
  | 'coreSpecial'
  | 'blue'
  | 'green'
  | 'red'
  | 'yellow'
  | 'anniversary';

interface GalleryEntry {
  key: string;
  sectionId: Exclude<GalleryCategory, 'all'>;
  card?: Card;
  faceDown?: boolean;
  titleZh: string;
  titleEn: string;
  subtitleEn: string;
  badgeText: string;
  badgeTextEn: string;
  ruleZh: string;
  ruleEn: string;
  originalImgSrc?: string;
}

function buildAllGalleryEntries(): GalleryEntry[] {
  const entries: GalleryEntry[] = [];

  // 1. 4 Original AMIGO Wizards (Z) + 4 Original AMIGO Jesters (N)
  for (const suit of SUITS) {
    const meta = SUIT_META[suit];
    entries.push({
      key: `wiz-${suit}`,
      sectionId: 'coreSpecial',
      card: { id: `gallery-wiz-${suit}`, kind: 'wizard', variant: suit },
      titleZh: `巫师 · ${meta.raceZh}`,
      titleEn: `Wizard · ${meta.raceEn}`,
      subtitleEn: `Wizard (Zauberer · ${meta.raceEn})`,
      badgeText: 'Z / W',
      badgeTextEn: 'Z / W',
      ruleZh:
        '最高阶核心牌之一，可无视跟花限制于任意时机打出。压倒一切数字牌与王牌；若同墩出现多张巫师，最先打出者赢得该墩。',
      ruleEn:
        'Top-tier core card playable at any time regardless of led suit. Beats all number and trump cards; if multiple Wizards appear in a trick, the first played wins.',
      originalImgSrc: `./assets/original/wizard-${suit}.webp`,
    });
  }

  for (const suit of SUITS) {
    const meta = SUIT_META[suit];
    entries.push({
      key: `jes-${suit}`,
      sectionId: 'coreSpecial',
      card: { id: `gallery-jes-${suit}`, kind: 'jester', variant: suit },
      titleZh: `小丑 · ${meta.raceZh}`,
      titleEn: `Jester · ${meta.raceEn}`,
      subtitleEn: `Jester (Narr · ${meta.raceEn})`,
      badgeText: 'N / J',
      badgeTextEn: 'N / J',
      ruleZh:
        '零力弃墩牌，可于任意时机打出且不设定领出花色。通常必输；唯有整墩全部为小丑时，最先打出小丑者赢得该墩。',
      ruleEn:
        'Zero-power discard playable at any time without setting a led suit. Almost always loses — unless every card in the trick is a Jester, in which case the first Jester wins.',
      originalImgSrc: `./assets/original/jester-${suit}.webp`,
    });
  }

  // 2. All 52 Suit Number Cards
  for (const suit of SUITS) {
    const meta = SUIT_META[suit];
    const suitEn = getSuitName(suit, 'en');
    for (let rank = 1; rank <= 13; rank += 1) {
      entries.push({
        key: `num-${suit}-${rank}`,
        sectionId: suit,
        card: { id: `gallery-num-${suit}-${rank}`, kind: 'number', suit, rank },
        titleZh: `${meta.nameZh} ${rank}`,
        titleEn: `${suitEn} ${rank}`,
        subtitleEn: `${meta.raceEn} · Rank ${rank}`,
        badgeText: `${rank}`,
        badgeTextEn: `${rank}`,
        ruleZh:
          rank >= 11
            ? `${meta.raceZh}阵营高阶主力牌（${rank} 点）。当${meta.nameZh}为王牌或领出花色时拥有极强控墩能力。`
            : rank <= 3
              ? `${meta.raceZh}阵营低点数牌（${rank} 点）。在零墩或控墩局中常用于安全垫牌躲避意外赢墩。`
              : `${meta.raceZh}阵营标准花色牌（${rank} 点）。跟花时须优先打出与领出花色相同的手牌，点数大者胜出。`,
        ruleEn:
          rank >= 11
            ? `High-rank ${meta.raceEn} card (${rank}). Strong trick-winning anchor when ${suitEn} is trump or led.`
            : rank <= 3
              ? `Low-rank ${meta.raceEn} card (${rank}). Ideal for ducking tricks cleanly in zero-bid or precision rounds.`
              : `Mid-rank ${meta.raceEn} card (${rank}). Must follow led suit when holding it; highest card of trump or led suit wins.`,
        originalImgSrc: `./assets/original/num-${suit}-${rank}.webp`,
      });
    }
  }

  // 3. Classic AMIGO Card Back + 7 25th Anniversary Special Cards
  entries.push({
    key: 'card-back',
    sectionId: 'anniversary',
    faceDown: true,
    titleZh: 'AMIGO 经典原版卡背',
    titleEn: 'AMIGO Classic Card Back',
    subtitleEn: 'Original Cracked-Stone Back',
    badgeText: '卡背',
    badgeTextEn: 'Back',
    ruleZh:
      '1996 AMIGO 原版暗黑裂纹熔岩底纹卡背，镌刻金色 Wizard 标识与四族符文，在对手暗牌与首轮预见盲牌时展示。',
    ruleEn:
      '1996 AMIGO original dark cracked-stone lava card back with gilded Wizard insignia and four-realm runes, shown for hidden hands and Foresight blind cards.',
    originalImgSrc: './assets/original/card-back.webp',
  });

  for (const kind of ALL_SPECIAL_CARDS) {
    const meta = SPECIAL_CARD_META[kind];
    const enInfo = getSpecialCardInfo(kind, 'en');
    entries.push({
      key: `spc-${kind}`,
      sectionId: 'anniversary',
      card: { id: `gallery-spc-${kind}`, kind: 'special', special: kind },
      titleZh: `${meta.nameZh}（25周年）`,
      titleEn: `${enInfo.name} (25th)`,
      subtitleEn: `${meta.nameEn} · 25th Anniversary`,
      badgeText: meta.badge,
      badgeTextEn: enInfo.badge,
      ruleZh: meta.shortRuleZh,
      ruleEn: enInfo.detailedRule,
    });
  }

  return entries;
}

const SECTION_META: Record<
  Exclude<GalleryCategory, 'all'>,
  { titleZh: string; titleEn: string; subtitleZh: string; subtitleEn: string; suit?: Suit }
> = {
  coreSpecial: {
    titleZh: '核心特殊牌 · 4 张原版巫师 (Z) 与 4 张原版小丑 (N)',
    titleEn: 'Core Specials · 4 Original Wizards (Z) & 4 Jesters (N)',
    subtitleZh: 'AMIGO 原版四族独立绘制，每张巫师与小丑皆为不同角色原画',
    subtitleEn: 'Unique Franz Vohwinkel artwork across all four fantasy realms',
  },
  blue: {
    titleZh: '蓝 · 人类（Humans · 1–13）',
    titleEn: 'Blue · Humans (1–13)',
    subtitleZh: '圣杯与人类王国阵营全套 13 张原版卡面',
    subtitleEn: 'Complete 13-card Human realm suit (Chalice crest)',
    suit: 'blue',
  },
  green: {
    titleZh: '绿 · 精灵（Elves · 1–13）',
    titleEn: 'Green · Elves (1–13)',
    subtitleZh: '银叶与森林精灵阵营全套 13 张原版卡面',
    subtitleEn: 'Complete 13-card Elven realm suit (Leaf crest)',
    suit: 'green',
  },
  red: {
    titleZh: '红 · 矮人（Dwarves · 1–13）',
    titleEn: 'Red · Dwarves (1–13)',
    subtitleZh: '战斧与熔炉矮人阵营全套 13 张原版卡面',
    subtitleEn: 'Complete 13-card Dwarven realm suit (Axe crest)',
    suit: 'red',
  },
  yellow: {
    titleZh: '黄 · 巨人（Giants · 1–13）',
    titleEn: 'Yellow · Giants (1–13)',
    subtitleZh: '战锤与山岭巨人阵营全套 13 张原版卡面',
    subtitleEn: 'Complete 13-card Giant realm suit (Hammer crest)',
    suit: 'yellow',
  },
  anniversary: {
    titleZh: '原版卡背 & 25 周年纪念扩展（7 张秘法特殊牌）',
    titleEn: 'Classic Card Back & 25th Anniversary Expansion (7 Specials)',
    subtitleZh: 'AMIGO 经典裂纹熔岩卡背与 25 周年扩展全套特殊牌',
    subtitleEn: 'AMIGO cracked-stone card back plus all 7 25th Anniversary special cards',
  },
};

function entryTitle(entry: GalleryEntry, lang: Language): string {
  return lang === 'en' ? entry.titleEn : entry.titleZh;
}

const SECTION_ORDER: ReadonlyArray<Exclude<GalleryCategory, 'all'>> = [
  'coreSpecial',
  'blue',
  'green',
  'red',
  'yellow',
  'anniversary',
];

export const CardGalleryModal: React.FC<CardGalleryModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { lang, isEn } = useLanguage();
  const [category, setCategory] = useState<GalleryCategory>('all');
  const [previewStyle, setPreviewStyle] = useState<CardStyle>('original');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const allEntries = useMemo(() => buildAllGalleryEntries(), []);

  const visibleEntries = useMemo(
    () =>
      category === 'all'
        ? allEntries
        : allEntries.filter((entry) => entry.sectionId === category),
    [allEntries, category],
  );

  const selectedIndex = useMemo(
    () =>
      selectedKey
        ? visibleEntries.findIndex((e) => e.key === selectedKey)
        : -1,
    [visibleEntries, selectedKey],
  );

  const selectedEntry =
    selectedIndex >= 0 ? visibleEntries[selectedIndex] : null;

  // Reset lightbox if modal closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedKey(null);
    }
  }, [isOpen]);

  // Keyboard navigation: Esc closes lightbox first then modal; Left/Right flips zoomed card
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (selectedKey !== null) {
          setSelectedKey(null);
        } else {
          onClose();
        }
        return;
      }
      if (selectedIndex >= 0 && visibleEntries.length > 0) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          const prevIdx =
            (selectedIndex - 1 + visibleEntries.length) % visibleEntries.length;
          setSelectedKey(visibleEntries[prevIdx].key);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          const nextIdx = (selectedIndex + 1) % visibleEntries.length;
          setSelectedKey(visibleEntries[nextIdx].key);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, selectedKey, selectedIndex, visibleEntries, onClose]);

  if (!isOpen) return null;

  const groupedSections =
    category === 'all'
      ? SECTION_ORDER.map((secId) => ({
          id: secId,
          entries: allEntries.filter((e) => e.sectionId === secId),
        }))
      : [
          {
            id: category,
            entries: visibleEntries,
          },
        ];

  const filterButtons: ReadonlyArray<{
    id: GalleryCategory;
    label: string;
    count: number;
    suit?: Suit;
  }> = [
    { id: 'all', label: isEn ? 'All Cards' : '全部卡牌', count: allEntries.length },
    { id: 'coreSpecial', label: isEn ? 'Wizards & Jesters' : '巫师与小丑', count: 8 },
    { id: 'blue', label: getSuitName('blue', lang), count: 13, suit: 'blue' },
    { id: 'green', label: getSuitName('green', lang), count: 13, suit: 'green' },
    { id: 'red', label: getSuitName('red', lang), count: 13, suit: 'red' },
    { id: 'yellow', label: getSuitName('yellow', lang), count: 13, suit: 'yellow' },
    { id: 'anniversary', label: isEn ? 'Back & 25th' : '卡背与25周年', count: 8 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Collector Card Gallery' : '原版卡牌图鉴'}
      onClick={() => {
        if (selectedKey !== null) {
          setSelectedKey(null);
        } else {
          onClose();
        }
      }}
    >
      <div
        className="walnut-surface brass-frame relative flex max-h-[92vh] w-full max-w-[1220px] flex-col overflow-hidden rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.82)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#c99c4a]/45 bg-[#18100a]/95 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#e2be76]/60 bg-[#123328] text-[#f5dfab] shadow-inner">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f7e5b7]">
                {isEn ? 'Card Gallery · AMIGO Original Deck' : '卡牌图鉴 · AMIGO 原版全套卡面'}
              </h2>
              <p className="text-xs text-[#cbb894]">
                {isEn
                  ? 'All 60 Franz Vohwinkel 1996 originals, classic card back & 7 25th Anniversary specials (tap any card to zoom)'
                  : '完整收录 60 张 Franz Vohwinkel 原版实绘卡面、原版卡背与 7 张 25 周年纪念牌（点击任意卡牌可高清放大翻页）'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Style Preview Switcher inside Gallery (Defaults to AMIGO Original) */}
            <div className="flex items-center rounded-lg border border-[#c99c4a]/40 bg-[#110b07] p-0.5 text-[11px]">
              {(
                [
                  { id: 'original', label: isEn ? 'AMIGO Orig' : '原版 AMIGO', icon: Crown },
                  { id: 'illustrated', label: isEn ? 'Grimoire' : '典藏重绘', icon: Palette },
                  { id: 'bgaClassic', label: isEn ? 'BGA Pro' : 'BGA 极清', icon: LayoutGrid },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = previewStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreviewStyle(opt.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      active
                        ? 'bg-[#3b2912] text-[#fff2cc] shadow-sm'
                        : 'text-[#bfa984] hover:text-[#f5dfab]'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close card gallery' : '关闭卡牌图鉴'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#c99c4a]/45 bg-[#22170f] text-[#e2be76] transition-colors hover:border-[#f5dfab] hover:bg-[#332216]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Category Filter Bar */}
        <nav className="flex flex-wrap items-center gap-1.5 border-b border-[#c99c4a]/30 bg-[#112720]/95 px-5 py-2.5">
          {filterButtons.map((btn) => {
            const active = category === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => {
                  setCategory(btn.id);
                  setSelectedKey(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#f5dfab] bg-[#3b2912] text-[#fff4d4] shadow-sm'
                    : 'border-[#c99c4a]/30 bg-[#0b1f19]/85 text-[#d1c5ad] hover:border-[#c99c4a]/65 hover:bg-[#133329] hover:text-[#f5dfab]'
                }`}
              >
                {btn.suit && <SuitCrest suit={btn.suit} size={13} />}
                {btn.id === 'coreSpecial' && (
                  <Sparkles className="h-3.5 w-3.5 text-[#fde68a]" />
                )}
                {btn.id === 'anniversary' && (
                  <Wand2 className="h-3.5 w-3.5 text-[#c084fc]" />
                )}
                <span>{btn.label}</span>
                <span
                  className={`rounded px-1 py-[1px] font-mono-num text-[10px] ${
                    active
                      ? 'bg-[#f5dfab]/20 text-[#fde68a]'
                      : 'bg-black/30 text-[#b7a789]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Main Scrollable Card Binder Grid */}
        <div className="baize-surface flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {groupedSections.map((group) => {
            const meta = SECTION_META[group.id];
            return (
              <section key={group.id} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#c99c4a]/30 pb-1.5">
                  <div className="flex items-center gap-2">
                    {meta.suit ? (
                      <SuitCrest suit={meta.suit} size={16} />
                    ) : group.id === 'coreSpecial' ? (
                      <Sparkles className="h-4 w-4 text-[#fde68a]" />
                    ) : (
                      <Wand2 className="h-4 w-4 text-[#c084fc]" />
                    )}
                    <h3 className="font-display text-sm font-bold text-[#f5dfab]">
                      {isEn ? meta.titleEn : meta.titleZh}
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#b9c7bf]">
                    {isEn ? meta.subtitleEn : meta.subtitleZh}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8">
                  {group.entries.map((entry) => (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => setSelectedKey(entry.key)}
                      className="group flex flex-col items-center gap-1.5 rounded-xl border border-[#c99c4a]/22 bg-[#0a201a]/75 p-2 transition-all duration-150 hover:-translate-y-0.5 hover:border-[#e2be76]/85 hover:bg-[#103027]/95 hover:shadow-[0_10px_22px_rgba(0,0,0,0.48)] focus-visible:outline-none"
                    >
                      <div className="relative">
                        <PlayingCard
                          card={entry.card}
                          faceDown={entry.faceDown}
                          styleMode={previewStyle}
                          size="md"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-1 bottom-1 inline-flex h-5 w-5 items-center justify-center rounded-full border border-[#f5dfab]/75 bg-[#1a1109]/85 text-[#f5dfab] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
                        >
                          <ZoomIn className="h-3 w-3" />
                        </span>
                      </div>
                      <span className="w-full truncate text-center text-[11px] font-semibold text-[#eee2c6] group-hover:text-[#fff6dc]">
                        {entryTitle(entry, lang)}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {/* Interactive High-Res Lightbox Zoom Overlay */}
        {selectedEntry && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/82 p-4 backdrop-blur-[3px]"
            onClick={() => setSelectedKey(null)}
          >
            <div
              className="walnut-surface brass-frame relative flex w-full max-w-[660px] flex-col items-center gap-5 rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] sm:flex-row sm:items-stretch sm:p-6"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Lightbox */}
              <button
                type="button"
                onClick={() => setSelectedKey(null)}
                aria-label={isEn ? 'Exit zoom preview' : '退出放大预览'}
                className="absolute top-3 right-3 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#c99c4a]/45 bg-[#1b120c] text-[#e2be76] hover:border-[#f5dfab] hover:bg-[#2d1e14]"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Native-Resolution Enlarged Card Showcase */}
              <div className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[#c99c4a]/35 bg-[#0b231d]/90 p-4 shadow-inner">
                {previewStyle === 'original' && selectedEntry.originalImgSrc ? (
                  <div className="h-[312px] w-[190px] overflow-hidden rounded-[12px] bg-[#181410] ring-2 ring-[#e2be76]/80 shadow-[0_14px_34px_rgba(0,0,0,0.72)]">
                    <img
                      src={selectedEntry.originalImgSrc}
                      alt={entryTitle(selectedEntry, lang)}
                      draggable={false}
                      className="h-full w-full object-fill"
                    />
                  </div>
                ) : (
                  <div className="scale-[1.28] my-6">
                    <PlayingCard
                      card={selectedEntry.card}
                      faceDown={selectedEntry.faceDown}
                      styleMode={previewStyle}
                      size="xl"
                    />
                  </div>
                )}
              </div>

              {/* Card Lore, Metadata & Binder Flip Controls */}
              <div className="flex flex-1 flex-col justify-between gap-4 pr-2">
                <div className="space-y-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedEntry.card?.kind === 'number' && (
                        <SuitCrest suit={selectedEntry.card.suit} size={18} />
                      )}
                      {selectedEntry.card?.kind === 'wizard' && (
                        <SpecialCrest kind="wizard" size={18} className="text-[#fde68a]" />
                      )}
                      {selectedEntry.card?.kind === 'jester' && (
                        <SpecialCrest kind="jester" size={18} className="text-[#a5f3fc]" />
                      )}
                      {selectedEntry.card?.kind === 'special' && (
                        <SpecialCrest kind={selectedEntry.card.special} size={18} />
                      )}
                      <h3 className="font-display text-xl font-bold text-[#f7e5b7]">
                        {entryTitle(selectedEntry, lang)}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#cbb894]">
                      {selectedEntry.subtitleEn}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-[#e2be76]/55 bg-[#35240e] px-2 py-0.5 font-mono-num text-xs font-bold text-[#fde68a]">
                      {isEn ? 'Index: ' : '角标：'}
                      {isEn ? selectedEntry.badgeTextEn : selectedEntry.badgeText}
                    </span>
                    <span className="rounded-md border border-[#c99c4a]/35 bg-[#122b23] px-2 py-0.5 text-xs font-semibold text-[#c9e6d8]">
                      {selectedEntry.sectionId === 'anniversary' && !selectedEntry.faceDown
                        ? isEn ? '25th Anniversary' : '25 周年纪念扩展'
                        : isEn ? 'AMIGO 1996 Original' : 'AMIGO 1996 原版'}
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/85 p-3.5 text-xs leading-relaxed text-[#eadfc6]">
                    {isEn ? selectedEntry.ruleEn : selectedEntry.ruleZh}
                  </div>
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between border-t border-[#c99c4a]/30 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      const prevIdx =
                        (selectedIndex - 1 + visibleEntries.length) %
                        visibleEntries.length;
                      setSelectedKey(visibleEntries[prevIdx].key);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#c99c4a]/45 bg-[#20150d] px-3 py-1.5 text-xs font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#312115]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>{isEn ? 'Prev' : '上一张'}</span>
                  </button>

                  <span className="font-mono-num text-xs font-semibold text-[#cbb894]">
                    {selectedIndex + 1} / {visibleEntries.length}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx =
                        (selectedIndex + 1) % visibleEntries.length;
                      setSelectedKey(visibleEntries[nextIdx].key);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#c99c4a]/45 bg-[#20150d] px-3 py-1.5 text-xs font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#312115]"
                  >
                    <span>{isEn ? 'Next' : '下一张'}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
