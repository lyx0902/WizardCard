import { SPECIAL_CARD_META } from '../engine/deck';
import { computeLedSuit, isCardAlwaysPlayable } from '../engine/rules';
import {
  SUIT_META,
  type AiPersonaId,
  type AiPersonaProfile,
  type Card,
  type CardPlayOptions,
  type GameConfig,
  type GameLengthMode,
  type Player,
  type PlayedCard,
  type SpecialCardKind,
  type Suit,
} from '../engine/types';
import type { AchievementDefinition } from '../storage/persistence';
import type { Language } from './types';

// ============================================================================
// Suits, Cards & Special Cards Localization
// ============================================================================

const SUIT_COLOR_EN: Record<Suit, string> = {
  blue: 'Blue',
  green: 'Green',
  red: 'Red',
  yellow: 'Yellow',
};

const SUIT_SHORT_ZH: Record<Suit, string> = {
  blue: '蓝',
  green: '绿',
  red: '红',
  yellow: '黄',
};

export function getSuitName(suit: Suit, lang: Language): string {
  return lang === 'en'
    ? `${SUIT_COLOR_EN[suit]} · ${SUIT_META[suit].raceEn}`
    : SUIT_META[suit].nameZh;
}

export function getSuitRace(suit: Suit, lang: Language): string {
  return lang === 'en' ? SUIT_META[suit].raceEn : SUIT_META[suit].raceZh;
}

export function getSuitShort(suit: Suit, lang: Language): string {
  return lang === 'en' ? SUIT_COLOR_EN[suit] : SUIT_SHORT_ZH[suit];
}

export function formatTrumpSuit(trumpSuit: Suit | null, lang: Language): string {
  if (!trumpSuit) return lang === 'en' ? 'No Trump' : '无王牌';
  return getSuitName(trumpSuit, lang);
}

export interface SpecialCardLocalized {
  name: string;
  altName: string;
  badge: string;
  shortRule: string;
  detailedRule: string;
}

export const SPECIAL_CARD_EN: Record<
  SpecialCardKind,
  {
    nameEn: string;
    badgeEn: string;
    shortRuleEn: string;
    detailedRuleEn: string;
  }
> = {
  dragon: {
    nameEn: 'Dragon',
    badgeEn: 'DR',
    shortRuleEn: 'Highest card, beats Wizards; loses only to Fairy in the same trick',
    detailedRuleEn:
      'Playable at any time. Beats all Wizards and number cards; however, if the Fairy is played in the same trick, the Fairy slays the Dragon and wins.',
  },
  fairy: {
    nameEn: 'Fairy',
    badgeEn: 'FA',
    shortRuleEn: 'Lowest card (below Jesters); wins only if Dragon is in the same trick',
    detailedRuleEn:
      'Playable at any time without setting a led suit. Normally loses to every card including Jesters, unless the Dragon is in the same trick — then the Fairy wins.',
  },
  bomb: {
    nameEn: 'Bomb',
    badgeEn: 'BM',
    shortRuleEn: 'Cancels the trick (0 tricks won); would-be winner still leads next',
    detailedRuleEn:
      'Playable at any time without setting a led suit. Destroys the trick so nobody wins it (also negates Cloud, though Juggler passing still triggers). The would-be winner leads the next trick.',
  },
  werewolf: {
    nameEn: 'Werewolf',
    badgeEn: 'WW',
    shortRuleEn: 'Swaps with turned-up trump before bidding; holder chooses trump or No Trump',
    detailedRuleEn:
      'After dealing, if a player holds Werewolf and a trump card was turned up, immediately swap them and let the former Werewolf holder choose the trump suit or No Trump.',
  },
  juggler: {
    nameEn: 'Juggler',
    badgeEn: '7.5',
    shortRuleEn: 'Declare any suit as 7.5; after the trick everyone passes 1 card left',
    detailedRuleEn:
      'Playable at any time; declare a suit and play as 7.5 of that suit. After the trick (even if Bombed), if hands are non-empty, every player passes 1 card face-down to the left.',
  },
  cloud: {
    nameEn: 'Cloud',
    badgeEn: '9.75',
    shortRuleEn: 'Declare any suit as 9.75; trick winner must adjust their bid +1 or -1',
    detailedRuleEn:
      'Playable at any time; declare a suit and play as 9.75 of that suit. The trick winner must immediately adjust their bid by +1 or -1 within legal bounds (negated if Bombed).',
  },
  shapeshifter: {
    nameEn: 'Shapeshifter',
    badgeEn: 'SH',
    shortRuleEn: 'Play as either a Wizard or a Jester when played',
    detailedRuleEn:
      'Playable at any time. At the moment of play, declare whether it acts as a standard Wizard or a standard Jester, following all matching lead and trick rules.',
  },
};

export function getSpecialCardInfo(
  kind: SpecialCardKind,
  lang: Language,
): SpecialCardLocalized {
  const base = SPECIAL_CARD_META[kind];
  const en = SPECIAL_CARD_EN[kind];
  if (lang === 'en') {
    return {
      name: en.nameEn,
      altName: base.nameZh,
      badge: en.badgeEn,
      shortRule: en.shortRuleEn,
      detailedRule: en.detailedRuleEn,
    };
  }
  return {
    name: base.nameZh,
    altName: en.nameEn,
    badge: base.badge,
    shortRule: base.shortRuleZh,
    detailedRule: base.detailedRuleZh,
  };
}

export function formatCardName(
  card: Card,
  lang: Language,
  options?: CardPlayOptions,
): string {
  if (lang === 'zh') {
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
          return options?.declaredSuit
            ? `${meta.nameZh}(${SUIT_SHORT_ZH[options.declaredSuit]} 7.5)`
            : `${meta.nameZh}(7.5)`;
        }
        if (card.special === 'cloud') {
          return options?.declaredSuit
            ? `${meta.nameZh}(${SUIT_SHORT_ZH[options.declaredSuit]} 9.75)`
            : `${meta.nameZh}(9.75)`;
        }
        if (card.special === 'shapeshifter') {
          if (options?.shapeshifterAs === 'wizard') return `${meta.nameZh}(化形巫师)`;
          if (options?.shapeshifterAs === 'jester') return `${meta.nameZh}(化形小丑)`;
          return meta.nameZh;
        }
        return meta.nameZh;
      }
    }
  }

  switch (card.kind) {
    case 'number':
      return `${SUIT_COLOR_EN[card.suit]} ${card.rank}`;
    case 'wizard':
      return 'Wizard';
    case 'jester':
      return 'Jester';
    case 'special': {
      const en = SPECIAL_CARD_EN[card.special];
      if (card.special === 'juggler') {
        return options?.declaredSuit
          ? `${en.nameEn} (${SUIT_COLOR_EN[options.declaredSuit]} 7.5)`
          : `${en.nameEn} (7.5)`;
      }
      if (card.special === 'cloud') {
        return options?.declaredSuit
          ? `${en.nameEn} (${SUIT_COLOR_EN[options.declaredSuit]} 9.75)`
          : `${en.nameEn} (9.75)`;
      }
      if (card.special === 'shapeshifter') {
        if (options?.shapeshifterAs === 'wizard') return `${en.nameEn} (Wizard)`;
        if (options?.shapeshifterAs === 'jester') return `${en.nameEn} (Jester)`;
        return en.nameEn;
      }
      return en.nameEn;
    }
  }
}

export function getIllegalCardReason(
  card: Card,
  hand: readonly Card[],
  currentTrick: readonly PlayedCard[],
  config: GameConfig,
  lang: Language,
): string | null {
  if (!hand.some((c) => c.id === card.id)) {
    return lang === 'en' ? 'Card not found in your hand' : '手牌中不存在这张牌';
  }
  const ledSuit = computeLedSuit(currentTrick, config.jesterThenWizardSetsSuit);
  if (ledSuit === null || isCardAlwaysPlayable(card)) {
    return null;
  }
  if (card.kind === 'number' && card.suit === ledSuit) {
    return null;
  }
  const hasLedSuitNumber = hand.some((c) => c.kind === 'number' && c.suit === ledSuit);
  if (!hasLedSuitNumber) {
    return null;
  }
  return lang === 'en'
    ? `Must follow led suit (${getSuitName(ledSuit, 'en')}), or play a Wizard, Jester, or Special card`
    : `当前必须跟出领出花色（${SUIT_META[ledSuit].nameZh}），或打出巫师、小丑及特殊牌`;
}

// ============================================================================
// Game Length Modes & AI Personas Localization
// ============================================================================

export const LENGTH_SHORT_NAMES_EN: Record<GameLengthMode, string> = {
  standard: 'Standard',
  amigoTournament: 'Tournament',
  special6: 'Special 6',
  first5: 'First 5',
  first7: 'First 7',
  custom: 'Custom',
};

export interface AiPersonaEnglish {
  nameEn: string;
  titleEn: string;
  difficultyLabelEn: string;
  tableLabelEn: string;
  summaryEn: string;
  strategyTagsEn: string[];
  catchphrasesEn: AiPersonaProfile['catchphrases'];
}

export const AI_PERSONAS_EN: Record<AiPersonaId, AiPersonaEnglish> = {
  viktor: {
    nameEn: 'Viktor',
    titleEn: 'Olympian Actuary',
    difficultyLabelEn: 'Master',
    tableLabelEn: 'Grandmaster · Card Counter',
    summaryEn:
      'Combines void inference, Monte Carlo bidding EV, and ISMCTS tree search for surgical trick control and opponent sabotage.',
    strategyTagsEn: ['ISMCTS Search', 'Void Tracking', 'EV Bidding', 'Sabotage'],
    catchphrasesEn: {
      bidZero: [
        'Zero tricks is the optimal equilibrium.',
        'The probabilities agree — hands off this round.',
        'Zero bid locked in. Please do not force a trick on me.',
      ],
      bidHigh: [
        'Variance has converged in my favor.',
        'The numbers do not lie — high bid confirmed.',
        'Hand structure verified. Taking command of the table.',
      ],
      winTrick: [
        'Right on model projection.',
        'Trick secured according to plan.',
        'Calculated to the decimal. Next.',
      ],
      wizardPlayed: [
        'Truth descends — this trick is settled.',
        'Wizard deployed. Zero margin of error.',
        'High-order variable introduced. Trick closed.',
      ],
      roundHit: [
        'Exact hit. Not a single trick off.',
        'Model converged cleanly.',
        'The elegance of pure calculation.',
      ],
      roundMiss: [
        'Minor perturbation — recalibrating weights.',
        'Interesting variance. Noted.',
        'Well played. Updating the prior.',
      ],
    },
  },
  camilla: {
    nameEn: 'Camilla',
    titleEn: 'Crimson Gambler',
    difficultyLabelEn: 'Hard',
    tableLabelEn: 'Crimson Lord · Aggressive Lead',
    summaryEn:
      'Bold high-bidding aggressor who drains trumps early and pressures the table with decisive Wizard plays.',
    strategyTagsEn: ['Bold High Bids', 'Trump Drain', 'Wizard Pressure'],
    catchphrasesEn: {
      bidZero: [
        'Lying low for a turn — do not get comfortable.',
        'Taking a breather before raising the stakes.',
        'Zero tricks? Consider it a mercy round.',
      ],
      bidHigh: [
        'No risk, no crown — I am taking them all!',
        'Turn up the heat! This round is mine!',
        'Big bid on the table — try to keep up!',
      ],
      winTrick: [
        'Ha! Clean sweep — mine!',
        'Out of my way!',
        'Unstoppable! Keep them coming!',
      ],
      wizardPlayed: [
        'Crimson Wizard enters — clear the table!',
        'That settles it. Now we are playing!',
        'Trying to steal my trick? Meet my Wizard!',
      ],
      roundHit: [
        'Fortune favors the bold — nailed it!',
        'Bid high, win big!',
        'The crimson flame never fades!',
      ],
      roundMiss: [
        'Tch, one trick shy of glory!',
        'Can not win every gamble — double or nothing next!',
        'Lucky break for you all this time.',
      ],
    },
  },
  elene: {
    nameEn: 'Elene',
    titleEn: 'Emerald Guardian',
    difficultyLabelEn: 'Hard',
    tableLabelEn: 'Silver Tactician · Zero-Bid Ace',
    summaryEn:
      'Disciplined control specialist excelling at bulletproof zero bids and timely dangerous-card sloughing.',
    strategyTagsEn: ['Zero-Bid Ace', 'Safe Discards', 'Risk Control'],
    catchphrasesEn: {
      bidZero: [
        'Quietly holding zero — unmoved by the noise.',
        'Stepping back to stay ahead. Zero tricks.',
        'Like wind over emerald felt — not a single trick.',
      ],
      bidHigh: [
        'A rare hand of grace — I will claim my share.',
        'With odds this firm, I shall bid boldly.',
        'Guided by the emerald, this round is ours.',
      ],
      winTrick: [
        'Precisely the trick I needed.',
        'Steady progress, never rushed.',
        'Right on schedule.',
      ],
      wizardPlayed: [
        'Arcane poise to steady the board.',
        'When the moment calls, I do not hesitate.',
        "By the Wizard's grace, keeping tempo.",
      ],
      roundHit: [
        'Measured and exact — every trick accounted for.',
        'Patience and discipline rewarded.',
        'Spot-on. Just as planned.',
      ],
      roundMiss: [
        'A slight slip — I will be sharper next round.',
        'The winds shifted unexpectedly. Well played.',
        'No matter — consistency wins the long match.',
      ],
    },
  },
  merlin: {
    nameEn: 'Merlin',
    titleEn: 'Astral Oracle',
    difficultyLabelEn: 'Adept',
    tableLabelEn: 'Astral Sage · Table Reader',
    summaryEn:
      'Reads overbid and underbid table dynamics keenly, adapting bids and endgame tempo to total table pressure.',
    strategyTagsEn: ['Table Reading', 'Over/Under-Bid', 'Endgame Control'],
    catchphrasesEn: {
      bidZero: [
        'The stars advise caution — zero for me.',
        'While all others clash, zero is the wisest path.',
        'Watching the constellations collide.',
      ],
      bidHigh: [
        'The table leaves tricks unclaimed — I shall gather them.',
        'The heavens align. A high bid is written.',
        'Victory glimmers across the astral chart.',
      ],
      winTrick: [
        'The orbit shifts smoothly into my grasp.',
        'Following the current of the table.',
        'This turn was already charted in the stars.',
      ],
      wizardPlayed: [
        'By astral decree, this trick is sealed.',
        'Prophecy fulfilled — the Wizard arrives.',
        'Let starlight decide this trick.',
      ],
      roundHit: [
        'Prophecy fulfilled to the letter.',
        'Everything unfolded as foretold.',
        'Read the table, reap the reward.',
      ],
      roundMiss: [
        'A sudden twist in the stars — intriguing.',
        'Mortal intuition can still surprise an oracle.',
        'An unexpected omen. I shall remember it.',
      ],
    },
  },
  felix: {
    nameEn: 'Felix',
    titleEn: 'Chaos Jester',
    difficultyLabelEn: 'Medium',
    tableLabelEn: 'Violet Trickster · Chaos Ambush',
    summaryEn:
      'Mischievous disruptor who loves Jester traps, Bomb ambushes, Fairy Dragon-slays, and Juggler card swaps.',
    strategyTagsEn: ['Chaos Disruptor', 'Special Ambush', 'Jester Traps'],
    catchphrasesEn: {
      bidZero: [
        'Hehe, zero tricks? Wait till you see my surprise!',
        'Do not let my zero fool you — the show is just starting!',
        'Empty-handed mischief is the best kind!',
      ],
      bidHigh: [
        'Bahaha, spicy hand — count me in!',
        'Time to stir up some glorious chaos!',
        'Higher bids, wilder twists — bring it on!',
      ],
      winTrick: [
        'Oops, accidentally scooped that one too!',
        'Surprise! That trick belongs to me!',
        'Magic trick time!',
      ],
      wizardPlayed: [
        'Ta-da! A Wizard straight out of the hat!',
        'Guess what I was hiding? Wizard time!',
        'Maximum chaos — catch this!',
      ],
      roundHit: [
        'Hehe, even chaos hits the bullseye!',
        "Never underestimate a Jester's math!",
        'Perfect finale — hold your applause!',
      ],
      roundMiss: [
        'Whoops, fumbled the stunt — what a show though!',
        "Haha, at least I scrambled everyone else's plans!",
        'Wait till you see my next trick!',
      ],
    },
  },
  luna: {
    nameEn: 'Luna',
    titleEn: 'Starlight Apprentice',
    difficultyLabelEn: 'Casual',
    tableLabelEn: 'Starlight Novice · Friendly Play',
    summaryEn:
      'Warm, approachable apprentice using clean intuitive heuristics — ideal for learning rules and relaxed games.',
    strategyTagsEn: ['Relaxed Pace', 'Intuitive AI', 'Beginner Friendly'],
    catchphrasesEn: {
      bidZero: [
        'My cards look tiny — I will try bidding 0!',
        'Hmm... I probably will not win any tricks here.',
        'Playing it safe with a 0 bid!',
      ],
      bidHigh: [
        'Ooh, shiny cards! Going for a big bid!',
        'Feeling lucky this round!',
        "Let's go — I am aiming for these tricks!",
      ],
      winTrick: [
        'Yay, got one trick!',
        'Nice, just the trick I wanted!',
        'I am getting the hang of this!',
      ],
      wizardPlayed: [
        'Help me out, Mr. Wizard!',
        'I have a Wizard too — here goes!',
        'Shine bright, my Wizard!',
      ],
      roundHit: [
        'Whoa! I actually guessed right!',
        'So happy — exact match!',
        'Getting better every round!',
      ],
      roundMiss: [
        'Aww, just one off...',
        'Oops, I will count more carefully next time!',
        'Everyone plays so well!',
      ],
    },
  },
};

export function getPersonaLocalized(persona: AiPersonaProfile, lang: Language) {
  if (lang === 'en') {
    const en = AI_PERSONAS_EN[persona.id];
    return {
      name: en.nameEn,
      title: en.titleEn,
      difficultyLabel: en.difficultyLabelEn,
      tableLabel: en.tableLabelEn,
      summary: en.summaryEn,
      strategyTags: en.strategyTagsEn,
      catchphrases: en.catchphrasesEn,
    };
  }
  return {
    name: persona.nameZh,
    title: persona.titleZh,
    difficultyLabel: persona.difficultyLabelZh,
    tableLabel: `${persona.titleZh} · ${persona.difficultyLabelZh}`,
    summary: persona.summaryZh,
    strategyTags: persona.strategyTagsZh,
    catchphrases: persona.catchphrases,
  };
}

export function getPlayerDisplayName(
  player: Pick<Player, 'name' | 'isHuman' | 'personaId'>,
  lang: Language,
): string {
  if (!player.isHuman && player.personaId && AI_PERSONAS_EN[player.personaId]) {
    const enName = AI_PERSONAS_EN[player.personaId].nameEn;
    if (lang === 'en') {
      // Translate standard ZH persona names (including optional suffix like "(2)")
      const zhNames: Record<AiPersonaId, string> = {
        viktor: '维克多',
        camilla: '卡米拉',
        elene: '艾琳',
        merlin: '梅林',
        felix: '菲利克斯',
        luna: '露娜',
      };
      const zh = zhNames[player.personaId];
      if (player.name === zh) return enName;
      if (player.name.startsWith(zh)) {
        return enName + player.name.slice(zh.length);
      }
      return enName;
    }
    return player.name;
  }
  return localizeSeatName(player.name, lang);
}

export function localizeSeatName(name: string, lang: Language): string {
  if (lang === 'zh') return name;
  if (name === '首席巫师') return 'Arch Wizard';
  if (name === '等待好友加入…') return 'Waiting for friend…';
  if (name === '房主') return 'Host';
  if (name === '联机牌友') return 'Guest Player';
  if (name === '你') return 'You';
  const matchFriend = /^牌友\s*(\d+)$/.exec(name);
  if (matchFriend) return `Player ${matchFriend[1]}`;
  const matchPlayer = /^玩家\s*(\d+)$/.exec(name);
  if (matchPlayer) return `Player ${matchPlayer[1]}`;
  const zhToEnPersona: Record<string, string> = {
    维克多: 'Viktor',
    卡米拉: 'Camilla',
    艾琳: 'Elene',
    梅林: 'Merlin',
    菲利克斯: 'Felix',
    露娜: 'Luna',
  };
  for (const [zh, en] of Object.entries(zhToEnPersona)) {
    if (name === zh) return en;
    if (name.startsWith(zh)) return en + name.slice(zh.length);
  }
  return name;
}

// ============================================================================
// Achievements Localization
// ============================================================================

export const ACHIEVEMENTS_EN: Record<string, { title: string; desc: string }> = {
  first_win: {
    title: 'First Victory',
    desc: 'Win your first full match of WizardCard',
  },
  exact_oracle: {
    title: 'Sharp Oracle',
    desc: 'Reach 80% or higher exact-bid accuracy in a single match',
  },
  perfect_game: {
    title: 'Flawless Prophet',
    desc: 'Hit every single bid across an entire match with zero misses',
  },
  zero_master: {
    title: 'Untouched',
    desc: 'Successfully complete 5 exact zero-trick bids across your career',
  },
  streak_5: {
    title: 'Five-in-a-Row',
    desc: 'Land 5 consecutive exact bids in a row',
  },
  beat_viktor: {
    title: 'Grandmaster Slayer',
    desc: 'Finish 1st in a match against Grandmaster Viktor',
  },
  high_score_400: {
    title: '400-Point Hall',
    desc: 'Finish a match with 400 or more total points',
  },
  anniversary_explorer: {
    title: '25th Anniversary Adept',
    desc: 'Complete a match with the 25th Anniversary Special Cards enabled',
  },
  canadian_champ: {
    title: 'Canadian Rule Champ',
    desc: 'Win a match played under the official Canadian Rule',
  },
  six_player_brawl: {
    title: 'Six-Player Sovereign',
    desc: 'Take 1st place in a full 6-player table',
  },
  veteran_10: {
    title: 'Seasoned Archmage',
    desc: 'Complete 10 full WizardCard matches',
  },
  dragon_slayer: {
    title: 'David & Goliath',
    desc: 'Witness the Fairy slay the Dragon in the same trick',
  },
};

export function getAchievementLocalized(
  ach: AchievementDefinition,
  lang: Language,
): { title: string; desc: string } {
  if (lang === 'en') {
    const en = ACHIEVEMENTS_EN[ach.id];
    if (en) return en;
  }
  return { title: ach.titleZh, desc: ach.descZh };
}

// ============================================================================
// Quick Chat Presets Localization
// ============================================================================

export const QUICK_CHAT_PRESETS_EN: readonly string[] = [
  'Locked in!',
  'Hands off my tricks!',
  'Wizard takes it!',
  'Nice play!',
  'Hold on, thinking…',
  'Whoa, close call!',
] as const;

export function getQuickChatPresets(lang: Language): readonly string[] {
  return lang === 'en'
    ? QUICK_CHAT_PRESETS_EN
    : [
        '这把稳了！',
        '别抢我墩！',
        '巫师压场！',
        '好牌！漂亮！',
        '等等，容我想想…',
        '差点翻车哈哈',
      ];
}

// ============================================================================
// Dynamic Translator for Engine Logs, AI Thoughts & Multiplayer Messages
// ============================================================================

function replaceCommonTermsToEn(text: string): string {
  return text
    .replace(/首席巫师/g, 'Arch Wizard')
    .replace(/维克多/g, 'Viktor')
    .replace(/卡米拉/g, 'Camilla')
    .replace(/艾琳/g, 'Elene')
    .replace(/梅林/g, 'Merlin')
    .replace(/菲利克斯/g, 'Felix')
    .replace(/露娜/g, 'Luna')
    .replace(/蓝\s*·\s*人类/g, 'Blue · Humans')
    .replace(/绿\s*·\s*精灵/g, 'Green · Elves')
    .replace(/红\s*·\s*矮人/g, 'Red · Dwarves')
    .replace(/黄\s*·\s*巨人/g, 'Yellow · Giants')
    .replace(/变形怪\(化形巫师\)/g, 'Shapeshifter (Wizard)')
    .replace(/变形怪\(化形小丑\)/g, 'Shapeshifter (Jester)')
    .replace(/杂耍者\((蓝|绿|红|黄)\s*7\.5\)/g, (_, s) => {
      const m: Record<string, string> = { 蓝: 'Blue', 绿: 'Green', 红: 'Red', 黄: 'Yellow' };
      return `Juggler (${m[s]} 7.5)`;
    })
    .replace(/云朵\((蓝|绿|红|黄)\s*9\.75\)/g, (_, s) => {
      const m: Record<string, string> = { 蓝: 'Blue', 绿: 'Green', 红: 'Red', 黄: 'Yellow' };
      return `Cloud (${m[s]} 9.75)`;
    })
    .replace(/杂耍者\(7\.5\)/g, 'Juggler (7.5)')
    .replace(/云朵\(9\.75\)/g, 'Cloud (9.75)')
    .replace(/\b(蓝|绿|红|黄)\s+(\d{1,2})\b/g, (_, s, r) => {
      const m: Record<string, string> = { 蓝: 'Blue', 绿: 'Green', 红: 'Red', 黄: 'Yellow' };
      return `${m[s]} ${r}`;
    })
    .replace(/(蓝|绿|红|黄)\s+(\d{1,2})/g, (_, s, r) => {
      const m: Record<string, string> = { 蓝: 'Blue', 绿: 'Green', 红: 'Red', 黄: 'Yellow' };
      return `${m[s]} ${r}`;
    })
    .replace(/无王牌/g, 'No Trump')
    .replace(/巨龙/g, 'Dragon')
    .replace(/仙女/g, 'Fairy')
    .replace(/炸弹/g, 'Bomb')
    .replace(/狼人/g, 'Werewolf')
    .replace(/杂耍者/g, 'Juggler')
    .replace(/云朵/g, 'Cloud')
    .replace(/变形怪/g, 'Shapeshifter')
    .replace(/巫师/g, 'Wizard')
    .replace(/小丑/g, 'Jester')
    .replace(/蓝/g, 'Blue')
    .replace(/绿/g, 'Green')
    .replace(/红/g, 'Red')
    .replace(/黄/g, 'Yellow');
}

export function localizeLogMessage(msgZh: string, lang: Language): string {
  if (lang === 'zh') return msgZh;

  let m: RegExpExecArray | null;

  if ((m = /^第 (\d+) 轮开始：每人发 (\d+) 张牌，发牌人为 (.+?)。$/.exec(msgZh))) {
    return `Round ${m[1]} started: ${m[2]} cards dealt each, dealer is ${replaceCommonTermsToEn(m[3])}.`;
  }
  if ((m = /^(.+?) 抽到了狼人！将狼人与翻开的王牌（(.+?)）互换，由其指定本轮王牌。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} drew the Werewolf! Swapped with flipped trump (${replaceCommonTermsToEn(m[2])}) and will choose trump.`;
  }
  if (msgZh.includes('所有牌均已发完，本轮无王牌花色（手牌中的狼人视同小丑）。')) {
    return 'All cards dealt — No Trump this round (Werewolf in hand acts as a Jester).';
  }
  if (msgZh.includes('所有牌均已发完，本轮无王牌花色。')) {
    return 'All cards dealt — No Trump this round.';
  }
  if ((m = /^翻开王牌：(.+?)，本轮王牌花色为 (.+?)。$/.exec(msgZh))) {
    return `Flipped trump: ${replaceCommonTermsToEn(m[1])}. Trump suit is ${replaceCommonTermsToEn(m[2])}.`;
  }
  if ((m = /^翻开 (.+?)，本轮无王牌花色。$/.exec(msgZh))) {
    return `Flipped ${replaceCommonTermsToEn(m[1])} — No Trump this round.`;
  }
  if ((m = /^翻开 (.+?)！由发牌人 (.+?) 指定本轮王牌花色。$/.exec(msgZh))) {
    return `Flipped ${replaceCommonTermsToEn(m[1])}! Dealer ${replaceCommonTermsToEn(m[2])} chooses the trump suit.`;
  }
  if ((m = /^(.+?) 指定本轮王牌为：(.+?)。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} chose trump: ${replaceCommonTermsToEn(m[2])}.`;
  }
  if ((m = /^(.+?) 预测赢 (\d+) 墩。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} bid ${m[2]}.`;
  }
  if ((m = /^(.+?) 已秘密提交预测。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} submitted a secret bid.`;
  }
  if ((m = /^全员预测揭晓：(.+?)。$/.exec(msgZh))) {
    const inner = replaceCommonTermsToEn(m[1])
      .replace(/ (\d+) 墩/g, ': $1')
      .replace(/，/g, ', ');
    return `Bids revealed: ${inner}.`;
  }
  if (msgZh.includes('全员秘密预测已封存')) {
    return 'All secret bids locked in — revealed at round end.';
  }
  if ((m = /^(.+?) 打出了 (.+?)。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} played ${replaceCommonTermsToEn(m[2])}.`;
  }
  if ((m = /^炸弹引爆！第 (\d+) 墩作废无人得分墩，下一墩由 (.+?) 领出。$/.exec(msgZh))) {
    return `Bomb detonated! Trick ${m[1]} cancelled (0 tricks won); ${replaceCommonTermsToEn(m[2])} leads next.`;
  }
  if ((m = /^仙女反杀巨龙！(.+?) 赢得第 (\d+) 墩！$/.exec(msgZh))) {
    return `Fairy slew the Dragon! ${replaceCommonTermsToEn(m[1])} wins Trick ${m[2]}!`;
  }
  if ((m = /^(.+?) 赢得第 (\d+) 墩。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} won Trick ${m[2]}.`;
  }
  if ((m = /^(.+?) 触发云朵效果，预测墩数 ([+-]1)（(\d+) → (\d+)）。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} adjusted bid by ${m[2]} via Cloud (${m[3]} → ${m[4]}).`;
  }
  if ((m = /^(.+?) 触发云朵效果，已秘密调整预测墩数（([+-]1)）。$/.exec(msgZh))) {
    return `${replaceCommonTermsToEn(m[1])} secretly adjusted bid (${m[2]}) via Cloud.`;
  }
  if (msgZh.includes('杂耍者生效！')) {
    return 'Juggler triggered! Every player passed 1 card to the left.';
  }
  if ((m = /^第 (\d+) 轮结算：(.+)$/.exec(msgZh))) {
    const body = replaceCommonTermsToEn(m[2])
      .replace(/\(预测(\d+)\/赢(\d+) ([^)]+)\)/g, '(bid $1/won $2 $3)')
      .replace(/，/g, ', ');
    return `Round ${m[1]} scored: ${body}`;
  }
  if ((m = /^对局结束！冠军：(.+?)（(-?\d+) 分）。$/.exec(msgZh))) {
    return `Match over! Champion: ${replaceCommonTermsToEn(m[1])} (${m[2]} pts).`;
  }

  return replaceCommonTermsToEn(msgZh);
}

export function localizeCandidateLabel(label: string, lang: Language): string {
  if (lang === 'zh') return label;
  const bidM = /^(\d+) 墩$/.exec(label);
  if (bidM) return `Bid ${bidM[1]}`;
  const cloudM = /^调整为 (\d+) \(([+-]1)\)$/.exec(label);
  if (cloudM) return `Adjust to ${cloudM[1]} (${cloudM[2]})`;
  return replaceCommonTermsToEn(label);
}

export function localizeThoughtSummary(summaryZh: string, lang: Language): string {
  if (lang === 'zh') return summaryZh;

  let m: RegExpExecArray | null;
  if ((m = /^受叫分规则限制，唯一合法预测为 (\d+) 墩$/.exec(summaryZh))) {
    return `Restricted by bidding rules; only legal bid is ${m[1]}.`;
  }
  if ((m = /^唯一合法出牌：(.+)$/.exec(summaryZh))) {
    return `Only legal play: ${replaceCommonTermsToEn(m[1])}`;
  }
  if ((m = /^ISMCTS\((\d+)次推演\) · (.+?)；打出 (.+?) 综合期望最高 \((.+?)\)$/.exec(summaryZh))) {
    const stance = m[2]
      .replace(/还差 (\d+) 墩/, 'Needs $1 more')
      .replace('已达标控墩', 'On target — avoid tricks')
      .replace('已超墩止损', 'Overbid — minimize extra tricks');
    return `ISMCTS (${m[1]} rollouts) · ${stance}; ${replaceCommonTermsToEn(m[3])} yields highest EV (${m[4]})`;
  }
  if ((m = /^(.+?)；选择打出 (.+)$/.exec(summaryZh))) {
    const stance = m[1]
      .replace(/尚需 (\d+) 墩，积极争墩/, 'Needs $1 more trick(s), contesting actively')
      .replace('已达成预测墩数，转入精准避墩与安全垫牌', 'Bid met — dodging tricks & sloughing safely')
      .replace('已超墩，极力避让后续赢墩', 'Already over bid — avoiding further tricks');
    return `${stance}; chose ${replaceCommonTermsToEn(m[2])}`;
  }
  if ((m = /^预估可赢 ([\d.]+) 墩（MC (\d+)次模拟）；(.*)，叫 (\d+) 墩期望得分最高 \((.+?)\)$/.exec(summaryZh))) {
    const extra = m[3]
      .replace('，结合全场超叫态势微调', '; adjusted for overbid table')
      .replace('，结合全场低叫空墩态势微调', '; adjusted for underbid table')
      .replace(/（(.+?)）/, (_, inner) => ` (${replaceCommonTermsToEn(inner).replace(/王牌(\d+)张\(含高牌(\d+)\)/g, ' $1 trump ($2 high)').replace(/王牌(\d+)张/g, ' $1 trump').replace(/缺(.+?)王牌/g, 'Void in $1 trump').replace(/无王牌局/g, 'No Trump').replace(/、/g, ', ')})`);
    return `Est. ${m[1]} tricks (MC ${m[2]} rollouts)${extra} — bid ${m[4]} maximizes EV (${m[5]})`;
  }
  if ((m = /^(.+?)，直观选择预测 (\d+) 墩$/.exec(summaryZh))) {
    const pre = replaceCommonTermsToEn(m[1])
      .replace(/预估可赢 ([\d.]+) 墩/, 'Est. $1 tricks')
      .replace(/王牌(\d+)张\(含高牌(\d+)\)/g, ' $1 trump ($2 high)')
      .replace(/王牌(\d+)张/g, ' $1 trump')
      .replace(/缺(.+?)王牌/g, 'Void in $1 trump')
      .replace(/无王牌局/g, 'No Trump')
      .replace(/、/g, ', ');
    return `${pre} — intuitively bid ${m[2]}`;
  }
  if ((m = /^已赢 (\d+) 墩、剩余预估 ([\d.]+) 墩（总计约 ([\d.]+) 墩），云朵将预测调为 (\d+) 墩（([+-]1)）$/.exec(summaryZh))) {
    return `Won ${m[1]}, est. ${m[2]} more (~${m[3]} total) — Cloud adjusts bid to ${m[4]} (${m[5]})`;
  }
  if (summaryZh === '当前预测为 0 墩，云朵效果只能调整为 +1') {
    return 'Current bid is 0 — Cloud must adjust +1.';
  }
  if (summaryZh === '当前预测已达本轮上限，云朵效果只能调整为 -1') {
    return 'Current bid is at round max — Cloud must adjust -1.';
  }
  if ((m = /^仅剩 1 张手牌，传出 (.+)$/.exec(summaryZh))) {
    return `Only 1 card left; passing ${replaceCommonTermsToEn(m[1])}`;
  }
  if ((m = /^已达预测墩数，借杂耍者将高危牌 (.+?) 传给左手边玩家$/.exec(summaryZh))) {
    return `Bid already met; passing dangerous ${replaceCommonTermsToEn(m[1])} left via Juggler`;
  }
  if ((m = /^仍需 (\d+) 墩，借杂耍者传出较弱手牌 (.+?) 以保留赢墩战力$/.exec(summaryZh))) {
    return `Still needs ${m[1]} trick(s); passing weak ${replaceCommonTermsToEn(m[2])} left to keep winners`;
  }
  if ((m = /^综合花色长度与大牌密度，指定 (.+?) 作为本轮王牌$/.exec(summaryZh))) {
    return `Selected ${replaceCommonTermsToEn(m[1])} as trump based on length and high cards`;
  }
  if (summaryZh.includes('选择无王牌更利于精准控墩')) {
    return 'Balanced suits — chose No Trump for cleaner trick control';
  }
  if ((m = /^先见第1轮遍历 (\d+) 张未知牌，对阵明牌胜率 (\d+)%，叫 (\d+) 墩期望最高 \((.+?)\)$/.exec(summaryZh))) {
    return `Foresight R1: evaluated ${m[1]} unseen cards (${m[2]}% win chance) — bid ${m[3]} maximizes EV (${m[4]})`;
  }
  if ((m = /^先见第1轮盲打翻出唯一手牌：(.+)$/.exec(summaryZh))) {
    return `Foresight R1 blind play revealed: ${replaceCommonTermsToEn(m[1])}`;
  }
  if ((m = /^先见模式结合对手明牌分布，指定 (.+?) 胜率最优$/.exec(summaryZh))) {
    return `Foresight trump choice: ${replaceCommonTermsToEn(m[1])} maximizes win probability`;
  }

  return replaceCommonTermsToEn(summaryZh);
}

export function localizeMultiplayerText(msg: string | null, lang: Language): string | null {
  if (!msg || lang === 'zh') return msg;

  const exactMap: Record<string, string> = {
    '创建联机房间失败': 'Failed to create online room.',
    '正在连接房主牌桌…': 'Connecting to host table…',
    '连接房间通道失败': 'Failed to connect to room channel.',
    '未找到该房间或房主已离线，请核对 6 位房间码与联机通道。':
      'Room not found or host is offline. Check the 6-character code and transport channel.',
    '你已被房主请离房间。': 'You were removed from the room by the host.',
    '房主已关闭房间。': 'The host closed the room.',
    '身份校验失败，无法代他人执行操作。': 'Identity verification failed.',
    '联机协议版本不一致，请双方刷新至最新版本。':
      'Protocol version mismatch. Please refresh to the latest version.',
    '该房间对局已经开始，暂不可中途加入。': 'This match has already started.',
    '无权代其他玩家执行操作。': 'Cannot perform actions on behalf of another player.',
    '当前操作不合法': 'Invalid action.',
    '尚未配置 Supabase Realtime 连接参数（URL 与 Anon Key）。':
      'Supabase Realtime URL and Anon Key are not configured yet.',
    '连接 Supabase Realtime 超时（18s），请检查网络或核对项目 URL / Key。':
      'Timed out connecting to Supabase Realtime (18s). Check your network or Project URL / Key.',
    '实时通道握手超时，请检查网络状态或项目 Realtime 开关。':
      'Realtime channel handshake timed out. Check your network or Supabase Realtime settings.',
    '实时通道连接异常，请核对 Supabase URL（不含 /rest/v1）与 Publishable/Anon Key。':
      'Realtime channel error. Verify your Supabase URL (without /rest/v1) and Publishable/Anon Key.',
    '当前环境不支持 BroadcastChannel 本机多标签通道。':
      'BroadcastChannel local multi-tab transport is not supported in this browser.',
  };

  if (exactMap[msg]) return exactMap[msg];

  let m: RegExpExecArray | null;
  if ((m = /^房主已将对局人数调整为 (\d+) 人。$/.exec(msg))) {
    return `Host changed table size to ${m[1]} players.`;
  }
  if ((m = /^房间已满（当前 (\d+) 人桌）。$/.exec(msg))) {
    return `Room is full (${m[1]}-player table).`;
  }
  return msg;
}
