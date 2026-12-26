import {
  ALL_SPECIAL_CARDS,
  Card,
  CardPlayOptions,
  GameConfig,
  SUITS,
  SUIT_META,
  SpecialCardKind,
  Suit,
} from './types';

export interface SpecialCardMeta {
  kind: SpecialCardKind;
  nameZh: string;
  nameEn: string;
  badge: string;
  shortRuleZh: string;
  detailedRuleZh: string;
  accentHex: string;
}

const SUIT_SHORT_ZH: Record<Suit, string> = {
  blue: '蓝',
  green: '绿',
  red: '红',
  yellow: '黄',
};

const SPECIAL_SORT_ORDER: readonly SpecialCardKind[] = [
  'fairy',
  'bomb',
  'werewolf',
  'juggler',
  'cloud',
  'shapeshifter',
  'dragon',
] as const;

export const SPECIAL_CARD_META: Record<SpecialCardKind, SpecialCardMeta> = {
  dragon: {
    kind: 'dragon',
    nameZh: '巨龙',
    nameEn: 'Dragon',
    badge: '龙',
    shortRuleZh: '最高牌，胜过巫师；仅负于同墩仙女',
    detailedRuleZh:
      '任意时机可打出。牌力高于所有巫师与数字牌；若同一墩中同时出现仙女，则仙女反杀获胜。',
    accentHex: '#dc2626',
  },
  fairy: {
    kind: 'fairy',
    nameZh: '仙女',
    nameEn: 'Fairy',
    badge: '仙',
    shortRuleZh: '最低牌（弱于小丑）；仅当同墩出现巨龙时反杀获胜',
    detailedRuleZh:
      '任意时机可打出，不指定领出花色。通常弱于包括小丑在内的所有牌；若同一墩中有巨龙，则仙女赢得该墩。',
    accentHex: '#ec4899',
  },
  bomb: {
    kind: 'bomb',
    nameZh: '炸弹',
    nameEn: 'Bomb',
    badge: '爆',
    shortRuleZh: '取消本墩得分，原本应胜者仍领出下一墩',
    detailedRuleZh:
      '任意时机可打出，不指定领出花色。本墩作废无人获得赢墩计数（同时使云朵失效，但不阻止杂耍者传牌），由本应赢下该墩的玩家领出下一墩。',
    accentHex: '#f97316',
  },
  werewolf: {
    kind: 'werewolf',
    nameZh: '狼人',
    nameEn: 'Werewolf',
    badge: '狼',
    shortRuleZh: '叫分前与翻开王牌互换，由持有者指定王牌或无王牌',
    detailedRuleZh:
      '发牌后若某玩家手中有狼人且牌堆有翻开的王牌，立即将狼人与该王牌互换，并由狼人原持有者指定本轮王牌花色或无王牌。',
    accentHex: '#7c3aed',
  },
  juggler: {
    kind: 'juggler',
    nameZh: '杂耍者',
    nameEn: 'Juggler',
    badge: '7.5',
    shortRuleZh: '声明任意花色的 7.5 点；墩后全员向左传 1 张牌',
    detailedRuleZh:
      '任意时机可打出，出牌时声明一种花色并作为该花色的 7.5 点参与比大小。本墩结束后（即使被炸弹取消），只要手牌未空，所有玩家同时选 1 张牌传给左手边玩家。',
    accentHex: '#0ea5e9',
  },
  cloud: {
    kind: 'cloud',
    nameZh: '云朵',
    nameEn: 'Cloud',
    badge: '9.75',
    shortRuleZh: '声明任意花色的 9.75 点；本墩胜者须将预测 +1 或 -1',
    detailedRuleZh:
      '任意时机可打出，出牌时声明一种花色并作为该花色的 9.75 点参与比大小。本墩胜者必须在合法范围内将自己的预测墩数 +1 或 -1（若本墩被炸弹取消则不触发）。',
    accentHex: '#38bdf8',
  },
  shapeshifter: {
    kind: 'shapeshifter',
    nameZh: '变形怪',
    nameEn: 'Shapeshifter',
    badge: '变',
    shortRuleZh: '出牌时自由选择作为巫师或小丑打出',
    detailedRuleZh:
      '任意时机可打出，由出牌者在打出瞬间决定其化形为普通巫师或普通小丑，并遵循对应规则参与领花与胜负判定。',
    accentHex: '#10b981',
  },
};

/**
 * Deterministic seeded PRNG (Mulberry32) yielding floats in [0, 1).
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Non-mutating Fisher-Yates shuffle driven by a deterministic PRNG.
 */
export function shuffleDeck<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

/**
 * Returns deduplicated, canonical special cards enabled by the game config.
 */
export function getEnabledSpecialCards(config: GameConfig): SpecialCardKind[] {
  if (!config.enableAnniversaryCards) {
    return [];
  }
  const allowed = new Set<SpecialCardKind>(ALL_SPECIAL_CARDS);
  const seen = new Set<SpecialCardKind>();
  const result: SpecialCardKind[] = [];
  for (const kind of config.enabledSpecialCards) {
    if (allowed.has(kind) && !seen.has(kind)) {
      seen.add(kind);
      result.push(kind);
    }
  }
  return result;
}

/**
 * Builds the 60-card standard Wizard deck plus any enabled 25th Anniversary special cards.
 */
export function createDeck(config: GameConfig): Card[] {
  const deck: Card[] = [];

  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank += 1) {
      deck.push({
        id: `num-${suit}-${rank}`,
        kind: 'number',
        suit,
        rank,
      });
    }
  }

  for (const suit of SUITS) {
    deck.push({
      id: `wiz-${suit}`,
      kind: 'wizard',
      variant: suit,
    });
  }

  for (const suit of SUITS) {
    deck.push({
      id: `jes-${suit}`,
      kind: 'jester',
      variant: suit,
    });
  }

  for (const special of getEnabledSpecialCards(config)) {
    deck.push({
      id: `spc-${special}`,
      kind: 'special',
      special,
    });
  }

  return deck;
}

/**
 * Sorts a hand cleanly for tabletop play:
 * 1. Trump suit number cards first (1..13 ascending), if a trump suit is active.
 * 2. Remaining suits in fixed order (blue, green, red, yellow), 1..13 ascending.
 * 3. Jesters, then 25th Anniversary Specials, then Wizards on the right end.
 */
export function sortHand(hand: readonly Card[], trumpSuit: Suit | null): Card[] {
  const suitOrder: readonly Suit[] = trumpSuit
    ? [trumpSuit, ...SUITS.filter((s) => s !== trumpSuit)]
    : SUITS;

  const getSortKey = (card: Card): [number, number] => {
    switch (card.kind) {
      case 'number':
        return [suitOrder.indexOf(card.suit), card.rank];
      case 'jester':
        return [4, SUITS.indexOf(card.variant)];
      case 'special':
        return [5, SPECIAL_SORT_ORDER.indexOf(card.special)];
      case 'wizard':
        return [6, SUITS.indexOf(card.variant)];
    }
  };

  return [...hand].sort((a, b) => {
    const [groupA, rankA] = getSortKey(a);
    const [groupB, rankB] = getSortKey(b);
    if (groupA !== groupB) return groupA - groupB;
    return rankA - rankB;
  });
}

export function getSpecialCardMeta(kind: SpecialCardKind): SpecialCardMeta {
  return SPECIAL_CARD_META[kind];
}

export function getSuitShortNameZh(suit: Suit): string {
  return SUIT_SHORT_ZH[suit];
}

export function formatCardNameZh(card: Card, options?: CardPlayOptions): string {
  switch (card.kind) {
    case 'number':
      return `${SUIT_SHORT_ZH[card.suit]} ${card.rank}`;
    case 'wizard':
      return '巫师';
    case 'jester':
      return '小丑';
    case 'special': {
      const meta = SPECIAL_CARD_META[card.special];
      if (card.special === 'juggler') {
        if (options?.declaredSuit) {
          return `${meta.nameZh}(${SUIT_SHORT_ZH[options.declaredSuit]} 7.5)`;
        }
        return `${meta.nameZh}(7.5)`;
      }
      if (card.special === 'cloud') {
        if (options?.declaredSuit) {
          return `${meta.nameZh}(${SUIT_SHORT_ZH[options.declaredSuit]} 9.75)`;
        }
        return `${meta.nameZh}(9.75)`;
      }
      if (card.special === 'shapeshifter') {
        if (options?.shapeshifterAs === 'wizard') {
          return `${meta.nameZh}(化形巫师)`;
        }
        if (options?.shapeshifterAs === 'jester') {
          return `${meta.nameZh}(化形小丑)`;
        }
        return meta.nameZh;
      }
      return meta.nameZh;
    }
  }
}

export function formatTrumpSuitZh(trumpSuit: Suit | null): string {
  return trumpSuit ? SUIT_META[trumpSuit].nameZh : '无王牌';
}
