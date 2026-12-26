import { describe, expect, it } from 'vitest';
import {
  ALL_SPECIAL_CARDS,
  Card,
  CardPlayOptions,
  DEFAULT_GAME_CONFIG,
  GameConfig,
  GameState,
  PlayedCard,
  Suit,
  applyGameAction,
  buildRoundSchedule,
  calculateRoundDelta,
  computeLedSuit,
  createDeck,
  createNewGame,
  createRng,
  evaluateTrick,
  formatCardNameZh,
  getForbiddenBid,
  getIllegalCardReasonZh,
  getLegalBids,
  getLegalCards,
  getSortedStandings,
  getSpecialCardMeta,
  getVisibleStateForPlayer,
  isCardAlwaysPlayable,
  isForesightRoundActive,
  shuffleDeck,
  sortHand,
  startRound,
} from '../index';

const NUM = (suit: Suit, rank: number): Card => ({
  id: `num-${suit}-${rank}`,
  kind: 'number',
  suit,
  rank,
});
const WIZ = (variant: Suit = 'blue'): Card => ({
  id: `wiz-${variant}`,
  kind: 'wizard',
  variant,
});
const JES = (variant: Suit = 'blue'): Card => ({
  id: `jes-${variant}`,
  kind: 'jester',
  variant,
});
const SPC = (special: (typeof ALL_SPECIAL_CARDS)[number]): Card => ({
  id: `spc-${special}`,
  kind: 'special',
  special,
});

const SAMPLE_AI_PLAYERS = [
  { personaId: 'viktor' as const, name: '维克多', avatarPath: '/a1.png', accentColor: '#2563eb' },
  { personaId: 'camilla' as const, name: '卡米拉', avatarPath: '/a2.png', accentColor: '#dc2626' },
  { personaId: 'elene' as const, name: '埃琳娜', avatarPath: '/a3.png', accentColor: '#15803d' },
  { personaId: 'merlin' as const, name: '梅林', avatarPath: '/a4.png', accentColor: '#7c3aed' },
  { personaId: 'felix' as const, name: '菲利克斯', avatarPath: '/a5.png', accentColor: '#f59e0b' },
];

function makeTestGame(overrides: Partial<GameConfig> = {}, seed = 42): GameState {
  const config: GameConfig = {
    ...DEFAULT_GAME_CONFIG,
    ...overrides,
  };
  return createNewGame({
    config,
    humanName: '测试玩家',
    humanAvatarPath: '/human.png',
    aiPlayers: SAMPLE_AI_PLAYERS,
    seed,
  });
}

describe('deck & utilities', () => {
  it('builds 60-card standard deck and 67-card anniversary deck accurately', () => {
    const standardDeck = createDeck({ ...DEFAULT_GAME_CONFIG, enableAnniversaryCards: false });
    expect(standardDeck).toHaveLength(60);
    expect(new Set(standardDeck.map((c) => c.id)).size).toBe(60);
    expect(standardDeck.filter((c) => c.kind === 'number')).toHaveLength(52);
    expect(standardDeck.filter((c) => c.kind === 'wizard')).toHaveLength(4);
    expect(standardDeck.filter((c) => c.kind === 'jester')).toHaveLength(4);

    const annDeck = createDeck({
      ...DEFAULT_GAME_CONFIG,
      enableAnniversaryCards: true,
      enabledSpecialCards: [...ALL_SPECIAL_CARDS],
    });
    expect(annDeck).toHaveLength(67);
    expect(new Set(annDeck.map((c) => c.id)).size).toBe(67);
    expect(annDeck.filter((c) => c.kind === 'special')).toHaveLength(7);

    // Subset + deduplication
    const subDeck = createDeck({
      ...DEFAULT_GAME_CONFIG,
      enableAnniversaryCards: true,
      enabledSpecialCards: ['dragon', 'fairy', 'dragon'],
    });
    expect(subDeck).toHaveLength(62);
  });

  it('produces deterministic RNG and non-mutating shuffle', () => {
    const r1 = createRng(12345);
    const r2 = createRng(12345);
    const seq1 = [r1(), r1(), r1(), r1()];
    const seq2 = [r2(), r2(), r2(), r2()];
    expect(seq1).toEqual(seq2);

    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const s1 = shuffleDeck(items, createRng(99));
    const s2 = shuffleDeck(items, createRng(99));
    expect(s1).toEqual(s2);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('sorts hands cleanly: trump suit first, then other suits 1..13, then Jesters, Specials, Wizards', () => {
    const hand: Card[] = [
      WIZ('red'),
      NUM('blue', 12),
      SPC('dragon'),
      NUM('red', 9),
      JES('green'),
      NUM('red', 2),
      NUM('blue', 3),
      SPC('fairy'),
      WIZ('blue'),
    ];
    const sorted = sortHand(hand, 'red');
    expect(sorted.map((c) => c.id)).toEqual([
      'num-red-2',
      'num-red-9',
      'num-blue-3',
      'num-blue-12',
      'jes-green',
      'spc-fairy',
      'spc-dragon',
      'wiz-blue',
      'wiz-red',
    ]);
  });

  it('formats Chinese card names and exposes metadata for all 7 special cards', () => {
    expect(formatCardNameZh(NUM('red', 13))).toBe('红 13');
    expect(formatCardNameZh(WIZ('blue'))).toBe('巫师');
    expect(formatCardNameZh(JES('yellow'))).toBe('小丑');
    expect(formatCardNameZh(SPC('juggler'), { declaredSuit: 'green' })).toBe('杂耍者(绿 7.5)');
    expect(formatCardNameZh(SPC('cloud'), { declaredSuit: 'blue' })).toBe('云朵(蓝 9.75)');
    expect(formatCardNameZh(SPC('shapeshifter'), { shapeshifterAs: 'wizard' })).toBe(
      '变形怪(化形巫师)',
    );
    for (const kind of ALL_SPECIAL_CARDS) {
      const meta = getSpecialCardMeta(kind);
      expect(meta.nameZh.length).toBeGreaterThan(0);
      expect(meta.shortRuleZh.length).toBeGreaterThan(0);
    }
  });
});

describe('round schedules (variants.ts)', () => {
  it('computes standard schedules for 60-card and 67-card decks across 3-6 players', () => {
    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 3 })).toHaveLength(20);
    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 4 })).toHaveLength(15);
    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 5 })).toHaveLength(12);
    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 6 })).toHaveLength(10);

    const ann = { ...DEFAULT_GAME_CONFIG, enableAnniversaryCards: true };
    expect(buildRoundSchedule({ ...ann, playerCount: 3 })).toHaveLength(22);
    expect(buildRoundSchedule({ ...ann, playerCount: 4 })).toHaveLength(16);
    expect(buildRoundSchedule({ ...ann, playerCount: 5 })).toHaveLength(13);
    expect(buildRoundSchedule({ ...ann, playerCount: 6 })).toHaveLength(11);
  });

  it('computes Amigo Tournament, Special 6, First 5, First 7, and Custom schedules', () => {
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 3, lengthMode: 'amigoTournament' }),
    ).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 4, lengthMode: 'amigoTournament' }),
    ).toEqual([1, 3, 5, 7, 9, 11, 12, 13, 14, 15]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 5, lengthMode: 'amigoTournament' }),
    ).toEqual([2, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 6, lengthMode: 'amigoTournament' }),
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 3, lengthMode: 'special6' }),
    ).toEqual([3, 7, 11, 14, 17, 20]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 4, lengthMode: 'special6' }),
    ).toEqual([2, 5, 8, 10, 13, 15]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 5, lengthMode: 'special6' }),
    ).toEqual([2, 4, 6, 8, 10, 12]);
    expect(
      buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, playerCount: 6, lengthMode: 'special6' }),
    ).toEqual([2, 4, 5, 7, 8, 10]);

    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, lengthMode: 'first5' })).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(buildRoundSchedule({ ...DEFAULT_GAME_CONFIG, lengthMode: 'first7' })).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);

    expect(
      buildRoundSchedule({
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'custom',
        customRounds: [0, 3, 99, 7],
      }),
    ).toEqual([1, 3, 15, 7]);

    // Empty custom falls back to standard
    expect(
      buildRoundSchedule({
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'custom',
        customRounds: [],
      }),
    ).toHaveLength(15);
  });
});

describe('follow-suit rules & led suit calculation', () => {
  it('computes led suit for standard leads, wizard leads, jester leads, and jester+wizard setting', () => {
    expect(computeLedSuit([], true)).toBeNull();
    expect(computeLedSuit([{ playerId: 'p1', card: NUM('green', 5) }], true)).toBe('green');
    expect(
      computeLedSuit(
        [
          { playerId: 'p1', card: WIZ('blue') },
          { playerId: 'p2', card: NUM('red', 10) },
        ],
        true,
      ),
    ).toBeNull();

    // Jester then number sets suit
    expect(
      computeLedSuit(
        [
          { playerId: 'p1', card: JES('blue') },
          { playerId: 'p2', card: NUM('yellow', 4) },
        ],
        true,
      ),
    ).toBe('yellow');

    // Jester then Wizard then number: depends on jesterThenWizardSetsSuit!
    const jesWizNum: PlayedCard[] = [
      { playerId: 'p1', card: JES('blue') },
      { playerId: 'p2', card: WIZ('red') },
      { playerId: 'p3', card: NUM('blue', 8) },
    ];
    expect(computeLedSuit(jesWizNum, true)).toBe('blue');
    expect(computeLedSuit(jesWizNum, false)).toBeNull();

    // Dragon led -> no suit; Shapeshifter(jester) then Juggler(red) -> red
    expect(
      computeLedSuit(
        [
          { playerId: 'p1', card: SPC('dragon') },
          { playerId: 'p2', card: NUM('blue', 9) },
        ],
        true,
      ),
    ).toBeNull();
    expect(
      computeLedSuit(
        [
          { playerId: 'p1', card: SPC('shapeshifter'), options: { shapeshifterAs: 'jester' } },
          { playerId: 'p2', card: SPC('juggler'), options: { declaredSuit: 'red' } },
        ],
        true,
      ),
    ).toBe('red');
  });

  it('enforces follow-suit while always permitting Wizards, Jesters, and all 7 Special cards', () => {
    const hand: Card[] = [
      NUM('blue', 4),
      NUM('red', 12),
      WIZ('green'),
      JES('yellow'),
      SPC('dragon'),
      SPC('juggler'),
      SPC('cloud'),
      SPC('bomb'),
    ];
    const trick: PlayedCard[] = [{ playerId: 'p1', card: NUM('blue', 9) }];

    const legal = getLegalCards(hand, trick, DEFAULT_GAME_CONFIG);
    expect(legal.map((c) => c.id)).toEqual([
      'num-blue-4',
      'wiz-green',
      'jes-yellow',
      'spc-dragon',
      'spc-juggler',
      'spc-cloud',
      'spc-bomb',
    ]);
    expect(getIllegalCardReasonZh(NUM('red', 12), hand, trick, DEFAULT_GAME_CONFIG)).toBeTruthy();
    expect(getIllegalCardReasonZh(WIZ('green'), hand, trick, DEFAULT_GAME_CONFIG)).toBeNull();
    expect(isCardAlwaysPlayable(SPC('cloud'))).toBe(true);
    expect(isCardAlwaysPlayable(NUM('blue', 4))).toBe(false);

    // Void in led suit -> all cards legal
    const voidHand: Card[] = [NUM('red', 12), NUM('green', 3)];
    expect(getLegalCards(voidHand, trick, DEFAULT_GAME_CONFIG)).toHaveLength(2);
  });
});

describe('trick evaluation (standard + all 7 Anniversary Special cards)', () => {
  it('resolves first wizard, trump beats led, led high card, and all-jesters', () => {
    // First wizard wins over second wizard
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('red', 13) },
          { playerId: 'p2', card: WIZ('blue') },
          { playerId: 'p3', card: WIZ('red') },
          { playerId: 'p4', card: NUM('green', 13) },
        ],
        'green',
        true,
      ).winnerId,
    ).toBe('p2');

    // Trump beats led suit
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('blue', 13) },
          { playerId: 'p2', card: NUM('red', 1) },
          { playerId: 'p3', card: NUM('blue', 12) },
        ],
        'red',
        true,
      ).winnerId,
    ).toBe('p2');

    // Led suit highest wins when no trump
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('blue', 6) },
          { playerId: 'p2', card: NUM('green', 13) },
          { playerId: 'p3', card: NUM('blue', 10) },
        ],
        'red',
        true,
      ).winnerId,
    ).toBe('p3');

    // All jesters -> first jester wins
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: JES('blue') },
          { playerId: 'p2', card: JES('red') },
          { playerId: 'p3', card: JES('green') },
        ],
        'red',
        true,
      ).winnerId,
    ).toBe('p1');
  });

  it('handles Dragon, Fairy, Dragon+Fairy inversion, and Fairy vs Jester', () => {
    // Dragon beats Wizard
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: WIZ('blue') },
          { playerId: 'p2', card: SPC('dragon') },
          { playerId: 'p3', card: WIZ('red') },
        ],
        'red',
        true,
      ),
    ).toMatchObject({ winnerId: 'p2', hadDragonFairyInversion: false });

    // Dragon + Fairy -> Fairy wins!
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: SPC('dragon') },
          { playerId: 'p2', card: WIZ('blue') },
          { playerId: 'p3', card: SPC('fairy') },
        ],
        'blue',
        true,
      ),
    ).toMatchObject({ winnerId: 'p3', nextLeaderId: 'p3', hadDragonFairyInversion: true });

    // Fairy loses to Jester (Fairy is strictly lowest card in the game)
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: SPC('fairy') },
          { playerId: 'p2', card: JES('blue') },
          { playerId: 'p3', card: JES('red') },
        ],
        null,
        true,
      ).winnerId,
    ).toBe('p2');
  });

  it('handles Bomb cancelling trick, suppressing Cloud, keeping Juggler, and preserving nextLeader', () => {
    const res = evaluateTrick(
      [
        { playerId: 'p1', card: SPC('cloud'), options: { declaredSuit: 'red' } },
        { playerId: 'p2', card: WIZ('blue') },
        { playerId: 'p3', card: SPC('bomb') },
        { playerId: 'p4', card: SPC('juggler'), options: { declaredSuit: 'red' } },
      ],
      'red',
      true,
    );
    expect(res.wasBombed).toBe(true);
    expect(res.winnerId).toBeNull();
    expect(res.nextLeaderId).toBe('p2'); // Wizard was would-be winner
    expect(res.triggeredCloud).toBe(false); // Negated by Bomb!
    expect(res.triggeredJuggler).toBe(true); // Triggers even if Bombed!
  });

  it('handles Juggler (7.5), Cloud (9.75), and Shapeshifter (Wizard / Jester)', () => {
    // Juggler 7.5 beats 7, loses to 8
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('blue', 7) },
          { playerId: 'p2', card: SPC('juggler'), options: { declaredSuit: 'blue' } },
          { playerId: 'p3', card: NUM('blue', 6) },
        ],
        null,
        true,
      ),
    ).toMatchObject({ winnerId: 'p2', triggeredJuggler: true });

    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('blue', 8) },
          { playerId: 'p2', card: SPC('juggler'), options: { declaredSuit: 'blue' } },
        ],
        null,
        true,
      ).winnerId,
    ).toBe('p1');

    // Cloud 9.75 beats 9 and Juggler 7.5, loses to 10
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('green', 9) },
          { playerId: 'p2', card: SPC('cloud'), options: { declaredSuit: 'green' } },
          { playerId: 'p3', card: SPC('juggler'), options: { declaredSuit: 'green' } },
        ],
        null,
        true,
      ),
    ).toMatchObject({ winnerId: 'p2', triggeredCloud: true, triggeredJuggler: true });

    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: NUM('green', 10) },
          { playerId: 'p2', card: SPC('cloud'), options: { declaredSuit: 'green' } },
        ],
        null,
        true,
      ).winnerId,
    ).toBe('p1');

    // Shapeshifter as Wizard played first beats regular Wizard
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: SPC('shapeshifter'), options: { shapeshifterAs: 'wizard' } },
          { playerId: 'p2', card: WIZ('blue') },
        ],
        'red',
        true,
      ).winnerId,
    ).toBe('p1');

    // Shapeshifter as Jester loses to number card, beats Fairy
    expect(
      evaluateTrick(
        [
          { playerId: 'p1', card: SPC('fairy') },
          { playerId: 'p2', card: SPC('shapeshifter'), options: { shapeshifterAs: 'jester' } },
          { playerId: 'p3', card: JES('blue') },
        ],
        null,
        true,
      ).winnerId,
    ).toBe('p2');
  });
});

describe('scoring & standings', () => {
  it('computes exact match (+20 + 10k), zero bid (+20), and misses (-10*|diff|)', () => {
    expect(calculateRoundDelta(0, 0)).toEqual({ delta: 20, hit: true });
    expect(calculateRoundDelta(3, 3)).toEqual({ delta: 50, hit: true });
    expect(calculateRoundDelta(4, 2)).toEqual({ delta: -20, hit: false });
    expect(calculateRoundDelta(0, 1)).toEqual({ delta: -10, hit: false });
  });

  it('sorts standings by score desc, then exact bids desc, then seatIndex asc', () => {
    const g = makeTestGame();
    const modified = g.players.map((p, idx) => ({
      ...p,
      score: idx === 0 ? 100 : idx === 1 ? 100 : idx === 2 ? 120 : 50,
      totalExactBids: idx === 0 ? 3 : idx === 1 ? 5 : 4,
    }));
    const standings = getSortedStandings(modified);
    expect(standings.map((p) => p.seatIndex)).toEqual([2, 1, 0, 3]);
  });
});

describe('bidding restrictions (+/-1, Canadian, Hidden, Secret, Foresight)', () => {
  it('enforces plusMinus1 on the dealer in open bidding only', () => {
    let state = makeTestGame({ evenBidRestriction: 'plusMinus1', lengthMode: 'custom', customRounds: [3] });
    if (state.phase === 'dealer_trump') {
      state = applyGameAction(state, {
        type: 'CHOOSE_TRUMP',
        playerId: state.players[state.dealerIndex].id,
        suit: 'blue',
      });
    }
    const [b0, b1, b2, dealerId] = state.biddingOrder;
    state = applyGameAction(state, { type: 'SUBMIT_BID', playerId: b0, bid: 1 });
    state = applyGameAction(state, { type: 'SUBMIT_BID', playerId: b1, bid: 1 });
    state = applyGameAction(state, { type: 'SUBMIT_BID', playerId: b2, bid: 0 });

    // Total so far = 2, cardsDealt = 3 -> dealer cannot bid 1!
    expect(getForbiddenBid(state, dealerId)).toBe(1);
    expect(getLegalBids(state, dealerId)).toEqual([0, 2, 3]);
    expect(() =>
      applyGameAction(state, { type: 'SUBMIT_BID', playerId: dealerId, bid: 1 }),
    ).toThrow();
    state = applyGameAction(state, { type: 'SUBMIT_BID', playerId: dealerId, bid: 2 });
    expect(state.phase).toBe('playing');
  });

  it('enforces Canadian rule only for strict sole 1st-place dealer and always allows 0', () => {
    let base = makeTestGame({ evenBidRestriction: 'canadian', lengthMode: 'custom', customRounds: [3] });
    if (base.phase === 'dealer_trump') {
      base = applyGameAction(base, {
        type: 'CHOOSE_TRUMP',
        playerId: base.players[base.dealerIndex].id,
        suit: 'blue',
      });
    }
    const [b0, b1, b2, dealerId] = base.biddingOrder;
    base = applyGameAction(base, { type: 'SUBMIT_BID', playerId: b0, bid: 1 });
    base = applyGameAction(base, { type: 'SUBMIT_BID', playerId: b1, bid: 1 });
    base = applyGameAction(base, { type: 'SUBMIT_BID', playerId: b2, bid: 0 });
    // Forbidden sum would be 1.

    // Round 1 tied at 0 -> NOT restricted!
    expect(getForbiddenBid(base, dealerId)).toBeNull();

    // Tied for 1st place (60 vs 60) -> NOT restricted!
    const tiedLeader: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === dealerId || p.id === b0 ? { ...p, score: 60 } : { ...p, score: 20 },
      ),
    };
    expect(getForbiddenBid(tiedLeader, dealerId)).toBeNull();

    // Sole 1st place (80 vs 60) -> restricted from bidding 1!
    const soleLeader: GameState = {
      ...base,
      players: base.players.map((p) =>
        p.id === dealerId ? { ...p, score: 80 } : { ...p, score: 60 },
      ),
    };
    expect(getForbiddenBid(soleLeader, dealerId)).toBe(1);

    // Sole 1st place, but sum already equals 3 (forbidden would be 0) -> 0 is ALWAYS legal!
    const zeroCase: GameState = {
      ...soleLeader,
      bidsSubmitted: { [b0]: 1, [b1]: 1, [b2]: 1 },
    };
    expect(getForbiddenBid(zeroCase, dealerId)).toBeNull();
  });

  it('supports hidden & secret simultaneous bidding and masks opponent bids properly', () => {
    // Hidden bidding: revealed once all players bid
    let hidden = makeTestGame({ biddingVisibility: 'hidden', lengthMode: 'first5' }, 11);
    if (hidden.phase === 'dealer_trump') {
      hidden = applyGameAction(hidden, {
        type: 'CHOOSE_TRUMP',
        playerId: hidden.players[hidden.dealerIndex].id,
        suit: 'red',
      });
    }
    // Submit out of clockwise order (human bids first even if not first bidder)
    hidden = applyGameAction(hidden, { type: 'SUBMIT_BID', playerId: 'human', bid: 1 });
    const ai1 = hidden.players[1].id;
    const visBefore = getVisibleStateForPlayer(hidden, ai1);
    expect(visBefore.bidsSubmitted['human']).toBeUndefined();
    expect(visBefore.players[0].bid).toBeNull();

    for (const p of hidden.players.slice(1)) {
      hidden = applyGameAction(hidden, { type: 'SUBMIT_BID', playerId: p.id, bid: 0 });
    }
    expect(hidden.phase).toBe('playing');
    expect(hidden.bidsRevealed).toBe(true);
    expect(getVisibleStateForPlayer(hidden, ai1).players[0].bid).toBe(1);

    // Secret bidding: stays unrevealed during play, reveals at round_summary
    let secret = makeTestGame({ biddingVisibility: 'secret', lengthMode: 'first5' }, 11);
    if (secret.phase === 'dealer_trump') {
      secret = applyGameAction(secret, {
        type: 'CHOOSE_TRUMP',
        playerId: secret.players[secret.dealerIndex].id,
        suit: 'red',
      });
    }
    for (const p of secret.players) {
      secret = applyGameAction(secret, { type: 'SUBMIT_BID', playerId: p.id, bid: 0 });
    }
    expect(secret.phase).toBe('playing');
    expect(secret.bidsRevealed).toBe(false);
    const visSecret = getVisibleStateForPlayer(secret, 'human');
    expect(visSecret.players[0].bid).toBe(0);
    expect(visSecret.players[1].bid).toBeNull();
  });

  it('masks own hand and exposes opponent hands during Foresight Round 1', () => {
    let state = makeTestGame({ foresightRound1: true, lengthMode: 'first5' }, 7);
    if (state.phase === 'dealer_trump') {
      state = applyGameAction(state, {
        type: 'CHOOSE_TRUMP',
        playerId: state.players[state.dealerIndex].id,
        suit: 'blue',
      });
    }
    expect(isForesightRoundActive(state)).toBe(true);

    const visHuman = getVisibleStateForPlayer(state, 'human');
    expect(visHuman.players[0].hand).toHaveLength(0); // Own card hidden!
    expect(visHuman.players[1].hand).toHaveLength(1); // Opponents visible!
    expect(visHuman.players[2].hand).toHaveLength(1);
    expect(visHuman.players[3].hand).toHaveLength(1);
  });
});

describe('reducer special card flows (Werewolf, Cloud, Juggler, Bomb)', () => {
  it('triggers Werewolf swap on deal and allows choosing No Trump', () => {
    // Search deterministic seed where a player gets Werewolf on round 1 with 5 cards
    let found: GameState | null = null;
    for (let seed = 1; seed <= 200; seed += 1) {
      const g = makeTestGame(
        {
          enableAnniversaryCards: true,
          enabledSpecialCards: ['werewolf'],
          lengthMode: 'custom',
          customRounds: [5],
        },
        seed,
      );
      if (g.phase === 'werewolf_trump') {
        found = g;
        break;
      }
    }
    expect(found).not.toBeNull();
    let state = found!;
    expect(state.trumpCard).toEqual(SPC('werewolf'));
    expect(state.werewolfHolderId).toBeTruthy();
    expect(state.werewolfSwappedCard).toBeTruthy();

    const holder = state.players.find((p) => p.id === state.werewolfHolderId)!;
    expect(holder.hand.some((c) => c.id === state.werewolfSwappedCard!.id)).toBe(true);
    expect(holder.hand.some((c) => c.id === 'spc-werewolf')).toBe(false);

    // Werewolf holder may always pick No Trump (even when dealerWizardAllowNoTrump is false)
    state = applyGameAction(state, {
      type: 'CHOOSE_TRUMP',
      playerId: holder.id,
      suit: null,
    });
    expect(state.phase).toBe('bidding');
    expect(state.trumpSuit).toBeNull();
    expect(state.trumpChosenByPlayerId).toBe(holder.id);
  });

  it('chains Cloud ±1 bid adjustment and Juggler simultaneous clockwise card pass cleanly', () => {
    const base = makeTestGame({
      enableAnniversaryCards: true,
      enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      lengthMode: 'custom',
      customRounds: [2],
    });

    // Construct a controlled playing state with 2 cards per player:
    // P0 leads Cloud(blue), P1 plays Juggler(blue), P2 plays Blue 9, P3 plays Blue 2.
    // Cloud (9.75) wins! Both Cloud AND Juggler trigger!
    const p0 = base.players[0];
    const p1 = base.players[1];
    const p2 = base.players[2];
    const p3 = base.players[3];

    let state: GameState = {
      ...base,
      phase: 'playing',
      trumpSuit: null,
      bidsRevealed: true,
      bidsSubmitted: { [p0.id]: 1, [p1.id]: 0, [p2.id]: 1, [p3.id]: 0 },
      currentLeaderIndex: 0,
      currentTurnIndex: 0,
      currentTrick: [],
      ledSuit: null,
      trickNumber: 1,
      players: [
        { ...p0, bid: 1, tricksWon: 0, hand: [SPC('cloud'), NUM('red', 13)] },
        { ...p1, bid: 0, tricksWon: 0, hand: [SPC('juggler'), NUM('green', 12)] },
        { ...p2, bid: 1, tricksWon: 0, hand: [NUM('blue', 9), NUM('yellow', 11)] },
        { ...p3, bid: 0, tricksWon: 0, hand: [NUM('blue', 2), NUM('red', 5)] },
      ],
    };

    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p0.id,
      cardId: 'spc-cloud',
      options: { declaredSuit: 'blue' },
    });
    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p1.id,
      cardId: 'spc-juggler',
      options: { declaredSuit: 'blue' },
    });
    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p2.id,
      cardId: 'num-blue-9',
    });
    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p3.id,
      cardId: 'num-blue-2',
    });

    expect(state.phase).toBe('trick_resolve');
    expect(state.lastCompletedTrick?.winnerId).toBe(p0.id);
    expect(state.lastCompletedTrick?.triggeredCloud).toBe(true);
    expect(state.lastCompletedTrick?.triggeredJuggler).toBe(true);

    // Finish resolve -> enters cloud_adjust first!
    state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
    expect(state.phase).toBe('cloud_adjust');
    expect(state.pendingCloudAdjust).toEqual({
      winnerId: p0.id,
      currentBid: 1,
      canDecrease: true,
      canIncrease: true,
    });

    // Winner increases bid from 1 to 2 -> chains immediately into juggler_pass!
    state = applyGameAction(state, { type: 'ADJUST_CLOUD_BID', playerId: p0.id, delta: 1 });
    expect(state.players[0].bid).toBe(2);
    expect(state.bidsSubmitted[p0.id]).toBe(2);
    expect(state.phase).toBe('juggler_pass');
    expect(state.pendingJugglerPass?.pendingPlayerIds).toHaveLength(4);

    // Each player selects their remaining card to pass clockwise (i -> (i+1)%4)
    state = applyGameAction(state, { type: 'SELECT_JUGGLER_CARD', playerId: p0.id, cardId: 'num-red-13' });
    state = applyGameAction(state, { type: 'SELECT_JUGGLER_CARD', playerId: p1.id, cardId: 'num-green-12' });
    state = applyGameAction(state, { type: 'SELECT_JUGGLER_CARD', playerId: p2.id, cardId: 'num-yellow-11' });
    state = applyGameAction(state, { type: 'SELECT_JUGGLER_CARD', playerId: p3.id, cardId: 'num-red-5' });

    expect(state.phase).toBe('playing');
    expect(state.trickNumber).toBe(2);
    // Verify clockwise rotation: p0 got p3's red-5, p1 got p0's red-13, p2 got p1's green-12, p3 got p2's yellow-11
    expect(state.players[0].hand.map((c) => c.id)).toEqual(['num-red-5']);
    expect(state.players[1].hand.map((c) => c.id)).toEqual(['num-red-13']);
    expect(state.players[2].hand.map((c) => c.id)).toEqual(['num-green-12']);
    expect(state.players[3].hand.map((c) => c.id)).toEqual(['num-yellow-11']);

    // Finish trick 2 and verify originalBid vs finalBid in RoundSummary!
    for (let i = 0; i < 4; i += 1) {
      const turnPlayer = state.players[state.currentTurnIndex];
      state = applyGameAction(state, {
        type: 'PLAY_CARD',
        playerId: turnPlayer.id,
        cardId: turnPlayer.hand[0].id,
      });
    }
    state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
    expect(state.phase).toBe('round_summary');
    const p0Result = state.roundHistory[0].results.find((r) => r.playerId === p0.id)!;
    expect(p0Result.originalBid).toBe(1);
    expect(p0Result.bid).toBe(2);
  });

  it('respects dealerWizardAllowNoTrump setting strictly', () => {
    const strictGame = makeTestGame({ dealerWizardAllowNoTrump: false });
    const dealerId = strictGame.players[strictGame.dealerIndex].id;
    const forcedDealerTrump: GameState = {
      ...strictGame,
      phase: 'dealer_trump',
      trumpCard: WIZ('blue'),
      trumpSuit: null,
    };
    expect(() =>
      applyGameAction(forcedDealerTrump, { type: 'CHOOSE_TRUMP', playerId: dealerId, suit: null }),
    ).toThrow();

    const flexibleGame: GameState = {
      ...forcedDealerTrump,
      config: { ...forcedDealerTrump.config, dealerWizardAllowNoTrump: true },
    };
    const next = applyGameAction(flexibleGame, {
      type: 'CHOOSE_TRUMP',
      playerId: dealerId,
      suit: null,
    });
    expect(next.phase).toBe('bidding');
    expect(next.trumpSuit).toBeNull();
  });

  it('handles Bomb + Cloud + Juggler in the same trick via reducer: cancels trick, skips Cloud, still runs Juggler pass', () => {
    const base = makeTestGame({
      enableAnniversaryCards: true,
      enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      lengthMode: 'custom',
      customRounds: [2],
    });
    const [p0, p1, p2, p3] = base.players;

    let state: GameState = {
      ...base,
      phase: 'playing',
      trumpSuit: 'red',
      bidsRevealed: true,
      bidsSubmitted: { [p0.id]: 1, [p1.id]: 1, [p2.id]: 0, [p3.id]: 0 },
      currentLeaderIndex: 0,
      currentTurnIndex: 0,
      currentTrick: [],
      ledSuit: null,
      trickNumber: 1,
      players: [
        { ...p0, bid: 1, tricksWon: 0, hand: [SPC('cloud'), NUM('blue', 3)] },
        { ...p1, bid: 1, tricksWon: 0, hand: [WIZ('blue'), NUM('green', 4)] },
        { ...p2, bid: 0, tricksWon: 0, hand: [SPC('bomb'), NUM('red', 5)] },
        { ...p3, bid: 0, tricksWon: 0, hand: [SPC('juggler'), NUM('yellow', 6)] },
      ],
    };

    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p0.id,
      cardId: 'spc-cloud',
      options: { declaredSuit: 'red' },
    });
    state = applyGameAction(state, { type: 'PLAY_CARD', playerId: p1.id, cardId: 'wiz-blue' });
    state = applyGameAction(state, { type: 'PLAY_CARD', playerId: p2.id, cardId: 'spc-bomb' });
    state = applyGameAction(state, {
      type: 'PLAY_CARD',
      playerId: p3.id,
      cardId: 'spc-juggler',
      options: { declaredSuit: 'blue' },
    });

    expect(state.phase).toBe('trick_resolve');
    expect(state.lastCompletedTrick?.wasBombed).toBe(true);
    expect(state.lastCompletedTrick?.winnerId).toBeNull();
    expect(state.lastCompletedTrick?.nextLeaderId).toBe(p1.id); // Wizard would-be winner
    expect(state.players.every((p) => p.tricksWon === 0)).toBe(true);

    // FINISH_TRICK_RESOLVE skips cloud_adjust (negated by Bomb) and enters juggler_pass!
    state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
    expect(state.phase).toBe('juggler_pass');

    // Complete Juggler pass -> trick 2 led by p1!
    for (const p of state.players) {
      state = applyGameAction(state, {
        type: 'SELECT_JUGGLER_CARD',
        playerId: p.id,
        cardId: p.hand[0].id,
      });
    }
    expect(state.phase).toBe('playing');
    expect(state.currentLeaderIndex).toBe(1);
    expect(state.currentTurnIndex).toBe(1);
  });

  it('allows dealer to pick No Trump when Werewolf itself is flipped on top of talon', () => {
    const strictGame = makeTestGame({
      dealerWizardAllowNoTrump: false,
      enableAnniversaryCards: true,
      enabledSpecialCards: ['werewolf'],
    });
    const dealerId = strictGame.players[strictGame.dealerIndex].id;
    const turnedUpWerewolf: GameState = {
      ...strictGame,
      phase: 'dealer_trump',
      trumpCard: SPC('werewolf'),
      trumpSuit: null,
    };

    const next = applyGameAction(turnedUpWerewolf, {
      type: 'CHOOSE_TRUMP',
      playerId: dealerId,
      suit: null,
    });
    expect(next.phase).toBe('bidding');
    expect(next.trumpSuit).toBeNull();
  });

  it('handles startRound final round with 60 cards (no trump card left)', () => {
    const g = makeTestGame({ playerCount: 4, lengthMode: 'standard' }, 5);
    const finalRound = startRound(g, 14); // 15 cards * 4 players = 60 cards
    expect(finalRound.trumpCard).toBeNull();
    expect(finalRound.trumpSuit).toBeNull();
    expect(finalRound.phase).toBe('bidding');
    expect(finalRound.players.every((p) => p.hand.length === 15)).toBe(true);
  });
});

describe('end-to-end full game simulation', () => {
  it('completes a full 4-player game with all 7 Anniversary Special Cards from Round 1 to game_over', () => {
    let state = makeTestGame(
      {
        playerCount: 4,
        lengthMode: 'first5',
        enableAnniversaryCards: true,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
        evenBidRestriction: 'plusMinus1',
        biddingVisibility: 'open',
      },
      202604,
    );

    const rng = createRng(98765);
    let safetySteps = 0;

    while (state.phase !== 'game_over') {
      safetySteps += 1;
      expect(safetySteps).toBeLessThan(2000);

      switch (state.phase) {
        case 'werewolf_trump': {
          state = applyGameAction(state, {
            type: 'CHOOSE_TRUMP',
            playerId: state.werewolfHolderId!,
            suit: rng() < 0.25 ? null : (['blue', 'green', 'red', 'yellow'][Math.floor(rng() * 4)] as Suit),
          });
          break;
        }
        case 'dealer_trump': {
          const dealerId = state.players[state.dealerIndex].id;
          state = applyGameAction(state, {
            type: 'CHOOSE_TRUMP',
            playerId: dealerId,
            suit: ['blue', 'green', 'red', 'yellow'][Math.floor(rng() * 4)] as Suit,
          });
          break;
        }
        case 'bidding': {
          const bidderId = state.biddingOrder[state.currentBidderIndex];
          const legal = getLegalBids(state, bidderId);
          const pick = legal[Math.floor(rng() * legal.length)];
          state = applyGameAction(state, {
            type: 'SUBMIT_BID',
            playerId: bidderId,
            bid: pick,
          });
          break;
        }
        case 'playing': {
          const player = state.players[state.currentTurnIndex];
          const legal = getLegalCards(player.hand, state.currentTrick, state.config);
          expect(legal.length).toBeGreaterThan(0);
          const chosen = legal[Math.floor(rng() * legal.length)];
          let options: CardPlayOptions | undefined;
          if (chosen.kind === 'special') {
            if (chosen.special === 'juggler' || chosen.special === 'cloud') {
              options = {
                declaredSuit: ['blue', 'green', 'red', 'yellow'][Math.floor(rng() * 4)] as Suit,
              };
            } else if (chosen.special === 'shapeshifter') {
              options = { shapeshifterAs: rng() < 0.5 ? 'wizard' : 'jester' };
            }
          }
          state = applyGameAction(state, {
            type: 'PLAY_CARD',
            playerId: player.id,
            cardId: chosen.id,
            options,
          });
          break;
        }
        case 'trick_resolve': {
          state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
          break;
        }
        case 'cloud_adjust': {
          const pending = state.pendingCloudAdjust!;
          const delta: 1 | -1 = pending.canIncrease ? 1 : -1;
          state = applyGameAction(state, {
            type: 'ADJUST_CLOUD_BID',
            playerId: pending.winnerId,
            delta,
          });
          break;
        }
        case 'juggler_pass': {
          const nextId = state.pendingJugglerPass!.pendingPlayerIds[0];
          const player = state.players.find((p) => p.id === nextId)!;
          state = applyGameAction(state, {
            type: 'SELECT_JUGGLER_CARD',
            playerId: nextId,
            cardId: player.hand[0].id,
          });
          break;
        }
        case 'round_summary': {
          state = applyGameAction(state, { type: 'NEXT_ROUND' });
          break;
        }
        default:
          throw new Error(`Unexpected phase: ${state.phase}`);
      }
    }

    expect(state.phase).toBe('game_over');
    expect(state.finishedAt).not.toBeNull();
    expect(state.roundHistory).toHaveLength(5);
    for (const p of state.players) {
      expect(p.totalBidsMade).toBe(5);
    }
    const standings = getSortedStandings(state.players);
    expect(standings).toHaveLength(4);
    expect(standings[0].score).toBeGreaterThanOrEqual(standings[3].score);
  });

  it('completes full games across 3, 5, and 6 players with secret/hidden bidding, Canadian rule, and Foresight', () => {
    const scenarios: Array<Partial<GameConfig>> = [
      {
        playerCount: 3,
        lengthMode: 'special6',
        biddingVisibility: 'secret',
        foresightRound1: false,
        enableAnniversaryCards: true,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      },
      {
        playerCount: 5,
        lengthMode: 'first5',
        biddingVisibility: 'hidden',
        foresightRound1: true,
        enableAnniversaryCards: true,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      },
      {
        playerCount: 6,
        lengthMode: 'amigoTournament',
        biddingVisibility: 'open',
        evenBidRestriction: 'canadian',
        foresightRound1: true,
        enableAnniversaryCards: false,
      },
    ];

    for (let sIdx = 0; sIdx < scenarios.length; sIdx += 1) {
      let state = makeTestGame(scenarios[sIdx], 700 + sIdx * 37);
      const rng = createRng(1000 + sIdx);
      let steps = 0;

      while (state.phase !== 'game_over') {
        steps += 1;
        expect(steps).toBeLessThan(5000);

        if (state.phase === 'werewolf_trump') {
          state = applyGameAction(state, {
            type: 'CHOOSE_TRUMP',
            playerId: state.werewolfHolderId!,
            suit: 'red',
          });
        } else if (state.phase === 'dealer_trump') {
          state = applyGameAction(state, {
            type: 'CHOOSE_TRUMP',
            playerId: state.players[state.dealerIndex].id,
            suit: 'blue',
          });
        } else if (state.phase === 'bidding') {
          const bidderId =
            state.config.biddingVisibility === 'open'
              ? state.biddingOrder[state.currentBidderIndex]
              : state.players.find((p) => !(p.id in state.bidsSubmitted))!.id;
          const legal = getLegalBids(state, bidderId);
          state = applyGameAction(state, {
            type: 'SUBMIT_BID',
            playerId: bidderId,
            bid: legal[Math.floor(rng() * legal.length)],
          });
        } else if (state.phase === 'playing') {
          const player = state.players[state.currentTurnIndex];
          const legal = getLegalCards(player.hand, state.currentTrick, state.config);
          const chosen = legal[Math.floor(rng() * legal.length)];
          let options: CardPlayOptions | undefined;
          if (chosen.kind === 'special') {
            if (chosen.special === 'juggler' || chosen.special === 'cloud') {
              options = { declaredSuit: 'green' };
            } else if (chosen.special === 'shapeshifter') {
              options = { shapeshifterAs: 'wizard' };
            }
          }
          state = applyGameAction(state, {
            type: 'PLAY_CARD',
            playerId: player.id,
            cardId: chosen.id,
            options,
          });
        } else if (state.phase === 'trick_resolve') {
          state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
        } else if (state.phase === 'cloud_adjust') {
          const pending = state.pendingCloudAdjust!;
          state = applyGameAction(state, {
            type: 'ADJUST_CLOUD_BID',
            playerId: pending.winnerId,
            delta: pending.canDecrease ? -1 : 1,
          });
        } else if (state.phase === 'juggler_pass') {
          const nextId = state.pendingJugglerPass!.pendingPlayerIds[0];
          const player = state.players.find((p) => p.id === nextId)!;
          state = applyGameAction(state, {
            type: 'SELECT_JUGGLER_CARD',
            playerId: nextId,
            cardId: player.hand[0].id,
          });
        } else if (state.phase === 'round_summary') {
          expect(state.bidsRevealed).toBe(true);
          state = applyGameAction(state, { type: 'NEXT_ROUND' });
        }
      }

      expect(state.phase).toBe('game_over');
      expect(state.roundHistory).toHaveLength(state.roundSchedule.length);
    }
  });
});
