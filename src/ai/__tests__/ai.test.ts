import { describe, expect, it } from 'vitest';
import {
  ALL_SPECIAL_CARDS,
  AiPersonaId,
  Card,
  DEFAULT_GAME_CONFIG,
  GameConfig,
  GameState,
  Player,
  applyGameAction,
  createNewGame,
  createRng,
  getForbiddenBid,
  getVisibleStateForPlayer,
} from '../../engine';
import {
  AI_PERSONAS,
  AI_PERSONA_LIST,
  analyzeTableKnowledge,
  chooseBestTrumpSuit,
  chooseBid,
  decideAiAction,
  getPersona,
  sampleDeterminizedHands,
} from '../index';

function num(suit: 'blue' | 'green' | 'red' | 'yellow', rank: number): Card {
  return { id: `num-${suit}-${rank}`, kind: 'number', suit, rank };
}

function wiz(variant: 'blue' | 'green' | 'red' | 'yellow' = 'blue'): Card {
  return { id: `wiz-${variant}`, kind: 'wizard', variant };
}

function jes(variant: 'blue' | 'green' | 'red' | 'yellow' = 'blue'): Card {
  return { id: `jes-${variant}`, kind: 'jester', variant };
}

function spc(
  special: 'dragon' | 'fairy' | 'bomb' | 'werewolf' | 'juggler' | 'cloud' | 'shapeshifter',
): Card {
  return { id: `spc-${special}`, kind: 'special', special };
}

/**
 * Creates a full AI-only game (reassigning seat 0 to an AI persona as well) so we can
 * drive entire matches deterministically through `decideAiAction` + `applyGameAction`.
 */
function createAllAiGame(
  config: GameConfig,
  personaIds: AiPersonaId[],
  seed: number,
): GameState {
  const aiPlayers = personaIds.slice(1).map((pid) => {
    const p = getPersona(pid);
    return {
      personaId: p.id,
      name: p.nameZh,
      avatarPath: p.avatarPath,
      accentColor: p.accentColor,
    };
  });

  const raw = createNewGame({
    config,
    humanName: getPersona(personaIds[0]).nameZh,
    humanAvatarPath: getPersona(personaIds[0]).avatarPath,
    aiPlayers,
    seed,
  });

  const p0 = getPersona(personaIds[0]);
  return {
    ...raw,
    players: raw.players.map((pl, idx) =>
      idx === 0
        ? {
            ...pl,
            isHuman: false,
            personaId: p0.id,
            name: `${p0.nameZh}-1`,
            accentColor: p0.accentColor,
          }
        : pl,
    ),
  };
}

/**
 * Advances a full game to `game_over` using strictly `decideAiAction` + `applyGameAction`.
 * Returns final state and telemetry (total decisions, max single decision latency).
 */
function runFullAiGame(initialState: GameState): {
  finalState: GameState;
  decisionCount: number;
  maxDecisionMs: number;
} {
  let state = initialState;
  let decisionCount = 0;
  let maxDecisionMs = 0;
  let safetySteps = 0;

  while (state.phase !== 'game_over') {
    safetySteps += 1;
    if (safetySteps > 10000) {
      throw new Error(`Game loop exceeded 10000 steps in phase "${state.phase}"`);
    }

    switch (state.phase) {
      case 'werewolf_trump': {
        const actorId = state.werewolfHolderId!;
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'dealer_trump': {
        const actorId = state.players[state.dealerIndex].id;
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'bidding': {
        let actorId: string;
        if (state.config.biddingVisibility === 'open') {
          actorId = state.biddingOrder[state.currentBidderIndex];
        } else {
          const nextUnbid = state.players.find((p) => !(p.id in state.bidsSubmitted));
          if (!nextUnbid) throw new Error('No unbid player found in simultaneous bidding');
          actorId = nextUnbid.id;
        }
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'playing': {
        const actorId = state.players[state.currentTurnIndex].id;
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'trick_resolve': {
        state = applyGameAction(state, { type: 'FINISH_TRICK_RESOLVE' });
        break;
      }

      case 'cloud_adjust': {
        const actorId = state.pendingCloudAdjust!.winnerId;
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'juggler_pass': {
        const actorId = state.pendingJugglerPass!.pendingPlayerIds[0];
        const t0 = performance.now();
        const { action } = decideAiAction(state, actorId);
        maxDecisionMs = Math.max(maxDecisionMs, performance.now() - t0);
        decisionCount += 1;
        state = applyGameAction(state, action);
        break;
      }

      case 'round_summary': {
        state = applyGameAction(state, { type: 'NEXT_ROUND' });
        break;
      }

      default:
        throw new Error(`Unexpected phase "${state.phase}"`);
    }
  }

  return { finalState: state, decisionCount, maxDecisionMs };
}

describe('WizardCard AI Engine', () => {
  it('defines all 6 distinct personas with complete metadata and Chinese catchphrases', () => {
    expect(AI_PERSONA_LIST).toHaveLength(6);
    expect(AI_PERSONAS.viktor.ismctsIterations).toBe(140);
    expect(AI_PERSONAS.viktor.mcBidRollouts).toBe(90);
    expect(AI_PERSONAS.camilla.biddingBias).toBe(0.28);
    expect(AI_PERSONAS.elene.biddingBias).toBe(-0.22);
    expect(AI_PERSONAS.merlin.tableSumSensitivity).toBe(0.95);
    expect(AI_PERSONAS.felix.sabotageWeight).toBe(0.9);
    expect(AI_PERSONAS.luna.ismctsIterations).toBe(0);
    expect(AI_PERSONAS.luna.mcBidRollouts).toBe(0);

    for (const p of AI_PERSONA_LIST) {
      expect(p.catchphrases.bidZero.length).toBeGreaterThanOrEqual(2);
      expect(p.catchphrases.bidHigh.length).toBeGreaterThanOrEqual(2);
      expect(p.catchphrases.winTrick.length).toBeGreaterThanOrEqual(2);
      expect(p.catchphrases.wizardPlayed.length).toBeGreaterThanOrEqual(2);
      expect(p.catchphrases.roundHit.length).toBeGreaterThanOrEqual(2);
      expect(p.catchphrases.roundMiss.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('never cheats: works identically on masked state and ignores hidden opponent hands/bids', () => {
    const baseState = createAllAiGame(
      { ...DEFAULT_GAME_CONFIG, lengthMode: 'custom', customRounds: [5], biddingVisibility: 'secret' },
      ['viktor', 'camilla', 'elene', 'merlin'],
      4242,
    );

    // Advance out of dealer_trump if needed
    let state = baseState;
    if (state.phase === 'dealer_trump' || state.phase === 'werewolf_trump') {
      const actor = state.phase === 'werewolf_trump' ? state.werewolfHolderId! : state.players[state.dealerIndex].id;
      state = applyGameAction(state, decideAiAction(state, actor, 100).action);
    }

    const aiId = state.players[0].id;
    const maskedState = getVisibleStateForPlayer(state, aiId);

    // Mutate hidden opponent hands & secret bids in a cloned full state
    const tamperedFull: GameState = {
      ...state,
      bidsSubmitted: { [state.players[1].id]: 5, [state.players[2].id]: 0 },
      players: state.players.map((p, idx) =>
        idx === 0 ? p : { ...p, hand: [wiz('red'), wiz('green'), wiz('blue'), wiz('yellow'), num('red', 13)], bid: 5 },
      ),
    };

    const resFromMasked = decideAiAction(maskedState, aiId, 777);
    const resFromOriginal = decideAiAction(state, aiId, 777);
    const resFromTampered = decideAiAction(tamperedFull, aiId, 777);

    expect(resFromOriginal.action).toEqual(resFromMasked.action);
    expect(resFromTampered.action).toEqual(resFromMasked.action);
  });

  it('obeys Canadian Rule and +/-1 Even Bid Restriction strictly', () => {
    // 1) +/-1 rule: dealer cannot make sum == cardsDealt
    let pmState = createAllAiGame(
      {
        ...DEFAULT_GAME_CONFIG,
        lengthMode: 'custom',
        customRounds: [3],
        evenBidRestriction: 'plusMinus1',
      },
      ['viktor', 'camilla', 'elene', 'merlin'],
      101,
    );
    if (pmState.phase === 'dealer_trump') {
      pmState = applyGameAction(pmState, {
        type: 'CHOOSE_TRUMP',
        playerId: pmState.players[pmState.dealerIndex].id,
        suit: 'red',
      });
    }
    const dealerId = pmState.biddingOrder[pmState.biddingOrder.length - 1];
    // Earlier 3 bidders bid 1, 1, 0 -> sum = 2 -> forbidden bid for dealer is 1!
    pmState = applyGameAction(pmState, { type: 'SUBMIT_BID', playerId: pmState.biddingOrder[0], bid: 1 });
    pmState = applyGameAction(pmState, { type: 'SUBMIT_BID', playerId: pmState.biddingOrder[1], bid: 1 });
    pmState = applyGameAction(pmState, { type: 'SUBMIT_BID', playerId: pmState.biddingOrder[2], bid: 0 });

    expect(getForbiddenBid(pmState, dealerId)).toBe(1);
    const pmDecision = decideAiAction(pmState, dealerId, 999);
    expect(pmDecision.action.type).toBe('SUBMIT_BID');
    if (pmDecision.action.type === 'SUBMIT_BID') {
      expect(pmDecision.action.bid).not.toBe(1);
    }
    expect(() => applyGameAction(pmState, pmDecision.action)).not.toThrow();

    // 2) Canadian Rule: dealer in clear sole 1st place cannot make sum == cardsDealt (unless 0)
    const canadianState: GameState = {
      ...pmState,
      config: { ...pmState.config, evenBidRestriction: 'canadian' },
      players: pmState.players.map((p) =>
        p.id === dealerId ? { ...p, score: 120 } : { ...p, score: 80 },
      ),
    };
    expect(getForbiddenBid(canadianState, dealerId)).toBe(1);
    const canDecision = decideAiAction(canadianState, dealerId, 999);
    if (canDecision.action.type === 'SUBMIT_BID') {
      expect(canDecision.action.bid).not.toBe(1);
    }
    expect(() => applyGameAction(canadianState, canDecision.action)).not.toThrow();

    // Canadian Rule: 0 is ALWAYS legal even when dealer is in clear 1st place!
    const canadianZeroState: GameState = {
      ...canadianState,
      bidsSubmitted: {
        [pmState.biddingOrder[0]]: 1,
        [pmState.biddingOrder[1]]: 1,
        [pmState.biddingOrder[2]]: 1,
      },
    };
    expect(getForbiddenBid(canadianZeroState, dealerId)).toBeNull();
  });

  it('evaluates Foresight Round 1 exactly against visible opponent cards', () => {
    const base = createAllAiGame(
      {
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'custom',
        customRounds: [1],
        foresightRound1: true,
        enableAnniversaryCards: true,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      },
      ['viktor', 'camilla', 'elene', 'merlin'],
      555,
    );

    // Construct a Foresight Round 1 where an opponent holds a Wizard and another holds Dragon!
    // Viktor cannot see his own card, sees Dragon + Wizard among opponents -> almost guaranteed to lose -> MUST bid 0!
    const viktorId = base.players[0].id;
    const losingForesight: GameState = {
      ...base,
      phase: 'bidding',
      trumpSuit: 'red',
      trumpCard: num('red', 5),
      biddingOrder: base.players.map((p) => p.id),
      currentBidderIndex: 0,
      bidsSubmitted: {},
      players: base.players.map((p, idx) => {
        if (idx === 0) return { ...p, hand: [num('blue', 7)] }; // hidden from Viktor
        if (idx === 1) return { ...p, hand: [spc('dragon')] };
        if (idx === 2) return { ...p, hand: [wiz('red')] };
        return { ...p, hand: [num('red', 13)] };
      }),
    };

    const bidRes = chooseBid(
      getVisibleStateForPlayer(losingForesight, viktorId),
      viktorId,
      AI_PERSONAS.viktor,
      createRng(42),
    );
    expect(bidRes.bid).toBe(0);
    expect(bidRes.thought.expectedTricks).toBeLessThan(0.1);

    // Now construct a Foresight Round 1 where all 3 opponents hold Jesters and Viktor leads!
    // Almost every unseen card in the deck wins -> MUST bid 1!
    const winningForesight: GameState = {
      ...losingForesight,
      dealerIndex: 3, // so seat 0 (Viktor) leads trick 1!
      players: base.players.map((p, idx) => {
        if (idx === 0) return { ...p, hand: [num('blue', 7)] };
        if (idx === 1) return { ...p, hand: [jes('blue')] };
        if (idx === 2) return { ...p, hand: [jes('red')] };
        return { ...p, hand: [jes('green')] };
      }),
    };

    const winBidRes = chooseBid(
      getVisibleStateForPlayer(winningForesight, viktorId),
      viktorId,
      AI_PERSONAS.viktor,
      createRng(42),
    );
    expect(winBidRes.bid).toBe(1);
    expect(winBidRes.thought.expectedTricks).toBeGreaterThan(0.85);
  });

  it('pro tactic: dumps spare Wizard safely underneath an earlier Wizard when ducking (tricksWon >= bid)', () => {
    const base = createAllAiGame(
      { ...DEFAULT_GAME_CONFIG, lengthMode: 'custom', customRounds: [5] },
      ['viktor', 'camilla', 'elene', 'merlin'],
      2026,
    );

    const viktorId = base.players[0].id;
    const opp1Id = base.players[1].id;
    const opp2Id = base.players[2].id;
    const opp3Id = base.players[3].id;

    // Viktor already met his bid (bid 1, tricksWon 1). Opponent 1 led a Wizard!
    // Viktor holds a dangerous spare Wizard alongside safe low cards [Blue 3, Green 4].
    // Playing Wizard onto an earlier Wizard ALWAYS LOSES and rids Viktor of a future forced-win bomb!
    const state: GameState = {
      ...base,
      phase: 'playing',
      trumpSuit: 'red',
      trumpCard: num('red', 9),
      bidsRevealed: true,
      bidsSubmitted: { [viktorId]: 1, [opp1Id]: 2, [opp2Id]: 1, [opp3Id]: 1 },
      trickNumber: 3,
      currentLeaderIndex: 1,
      currentTurnIndex: 0,
      ledSuit: null,
      currentTrick: [{ playerId: opp1Id, card: wiz('red') }],
      roundTricks: [
        {
          trickNumber: 1,
          leaderId: viktorId,
          ledSuit: 'blue',
          plays: [
            { playerId: viktorId, card: num('blue', 13) },
            { playerId: opp1Id, card: num('blue', 2) },
            { playerId: opp2Id, card: num('blue', 4) },
            { playerId: opp3Id, card: num('blue', 5) },
          ],
          winnerId: viktorId,
          nextLeaderId: viktorId,
          wasBombed: false,
          hadDragonFairyInversion: false,
          triggeredCloud: false,
          triggeredJuggler: false,
        },
        {
          trickNumber: 2,
          leaderId: viktorId,
          ledSuit: 'yellow',
          plays: [
            { playerId: viktorId, card: num('yellow', 2) },
            { playerId: opp1Id, card: num('yellow', 11) },
            { playerId: opp2Id, card: num('yellow', 6) },
            { playerId: opp3Id, card: num('yellow', 7) },
          ],
          winnerId: opp1Id,
          nextLeaderId: opp1Id,
          wasBombed: false,
          hadDragonFairyInversion: false,
          triggeredCloud: false,
          triggeredJuggler: false,
        },
      ],
      players: base.players.map((p, idx): Player => {
        if (idx === 0) {
          return {
            ...p,
            bid: 1,
            tricksWon: 1,
            hand: [wiz('blue'), num('blue', 3), num('green', 4)],
          };
        }
        return {
          ...p,
          bid: idx === 1 ? 2 : 1,
          tricksWon: idx === 1 ? 1 : 0,
          hand: idx === 1 ? [num('yellow', 8), num('green', 9)] : [num('yellow', 9), num('green', 8), num('red', 5)],
        };
      }),
    };

    const decision = decideAiAction(state, viktorId, 12345);
    expect(decision.action.type).toBe('PLAY_CARD');
    if (decision.action.type === 'PLAY_CARD') {
      expect(decision.action.cardId).toBe('wiz-blue');
    }
  });

  it('pro tactic: plays Fairy to slay opponent Dragon when needing a trick, and avoids it when ducking', () => {
    const base = createAllAiGame(
      {
        ...DEFAULT_GAME_CONFIG,
        lengthMode: 'custom',
        customRounds: [4],
        enableAnniversaryCards: true,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      },
      ['viktor', 'camilla', 'elene', 'merlin'],
      3030,
    );

    const viktorId = base.players[0].id;
    const opp1Id = base.players[1].id;
    const opp2Id = base.players[2].id;
    const opp3Id = base.players[3].id;

    // Opponent 1 played Dragon! Viktor needs 1 more trick (bid 2, tricksWon 1).
    const needTrickState: GameState = {
      ...base,
      phase: 'playing',
      trumpSuit: 'green',
      trumpCard: num('green', 7),
      bidsRevealed: true,
      bidsSubmitted: { [viktorId]: 2, [opp1Id]: 1, [opp2Id]: 1, [opp3Id]: 0 },
      trickNumber: 2,
      currentLeaderIndex: 1,
      currentTurnIndex: 0,
      ledSuit: null,
      currentTrick: [
        { playerId: opp1Id, card: spc('dragon') },
        { playerId: opp2Id, card: num('blue', 5) },
        { playerId: opp3Id, card: num('blue', 2) },
      ],
      roundTricks: [
        {
          trickNumber: 1,
          leaderId: viktorId,
          ledSuit: 'red',
          plays: [
            { playerId: viktorId, card: num('red', 13) },
            { playerId: opp1Id, card: num('red', 3) },
            { playerId: opp2Id, card: num('red', 4) },
            { playerId: opp3Id, card: num('red', 2) },
          ],
          winnerId: viktorId,
          nextLeaderId: viktorId,
          wasBombed: false,
          hadDragonFairyInversion: false,
          triggeredCloud: false,
          triggeredJuggler: false,
        },
      ],
      players: base.players.map((p, idx): Player => {
        if (idx === 0) {
          return {
            ...p,
            bid: 2,
            tricksWon: 1,
            hand: [spc('fairy'), num('green', 2), num('yellow', 4)],
          };
        }
        return {
          ...p,
          bid: idx === 3 ? 0 : 1,
          tricksWon: 0,
          hand: [num('yellow', 8), num('red', 8)],
        };
      }),
    };

    const slayDecision = decideAiAction(needTrickState, viktorId, 777);
    expect(slayDecision.action.type).toBe('PLAY_CARD');
    if (slayDecision.action.type === 'PLAY_CARD') {
      expect(slayDecision.action.cardId).toBe('spc-fairy');
    }

    // Conversely, if Viktor is ALREADY at quota (bid 1, tricksWon 1), do NOT play Fairy onto Dragon!
    const duckState: GameState = {
      ...needTrickState,
      bidsSubmitted: { ...needTrickState.bidsSubmitted, [viktorId]: 1 },
      players: needTrickState.players.map((p, idx) =>
        idx === 0 ? { ...p, bid: 1, tricksWon: 1, hand: [spc('fairy'), wiz('blue'), num('yellow', 4)] } : p,
      ),
    };
    const duckDecision = decideAiAction(duckState, viktorId, 777);
    expect(duckDecision.action.type).toBe('PLAY_CARD');
    if (duckDecision.action.type === 'PLAY_CARD') {
      expect(duckDecision.action.cardId).not.toBe('spc-fairy');
      expect(duckDecision.action.cardId).toBe('wiz-blue'); // Sheds spare Wizard under Dragon!
    }
  });

  it('tracks void suits accurately, resets voids on Juggler pass, and samples constrained hands', () => {
    const base = createAllAiGame(
      { ...DEFAULT_GAME_CONFIG, lengthMode: 'custom', customRounds: [5] },
      ['viktor', 'camilla', 'elene', 'merlin'],
      888,
    );
    const [p0, p1, p2, p3] = base.players;

    // Trick 1: p0 leads Blue 10; p1 plays Red 2 (VOID IN BLUE!); p2 plays Wizard (NOT void!); p3 plays Blue 4.
    const state: GameState = {
      ...base,
      phase: 'playing',
      trumpSuit: 'green',
      trumpCard: num('green', 6),
      trickNumber: 2,
      roundTricks: [
        {
          trickNumber: 1,
          leaderId: p0.id,
          ledSuit: 'blue',
          plays: [
            { playerId: p0.id, card: num('blue', 10) },
            { playerId: p1.id, card: num('red', 2) },
            { playerId: p2.id, card: wiz('blue') },
            { playerId: p3.id, card: num('blue', 4) },
          ],
          winnerId: p2.id,
          nextLeaderId: p2.id,
          wasBombed: false,
          hadDragonFairyInversion: false,
          triggeredCloud: false,
          triggeredJuggler: false,
        },
      ],
      currentTrick: [],
      players: base.players.map((p, idx) => ({
        ...p,
        hand: idx === 0 ? [num('blue', 9), num('red', 12), num('green', 11), jes('blue')] : [],
      })),
    };

    const knowledge = analyzeTableKnowledge(state, p0.id);
    expect(knowledge.voidSuits[p1.id].has('blue')).toBe(true);
    expect(knowledge.voidSuits[p2.id].has('blue')).toBe(false);
    expect(knowledge.voidSuits[p3.id].has('blue')).toBe(false);
    expect(knowledge.handSizes[p1.id]).toBe(4);

    // Determinized sampling should NEVER give p1 a Blue number card across 30 samples
    const rng = createRng(99);
    for (let i = 0; i < 30; i += 1) {
      const sample = sampleDeterminizedHands(state, p0.id, knowledge, rng);
      expect(sample[p1.id]).toHaveLength(4);
      expect(sample[p2.id]).toHaveLength(4);
      expect(sample[p3.id]).toHaveLength(4);
      const p1HasBlue = sample[p1.id].some((c) => c.kind === 'number' && c.suit === 'blue');
      expect(p1HasBlue).toBe(false);
    }

    // If a Juggler pass occurred in Trick 1, voidSuits must reset cleanly
    const jugglerState: GameState = {
      ...state,
      roundTricks: [{ ...state.roundTricks[0], triggeredJuggler: true }],
    };
    const jugglerKnowledge = analyzeTableKnowledge(jugglerState, p0.id);
    expect(jugglerKnowledge.voidSuits[p1.id].size).toBe(0);
  });

  it('respects dealerWizardAllowNoTrump when choosing trump suit', () => {
    const base = createAllAiGame(
      {
        ...DEFAULT_GAME_CONFIG,
        dealerWizardAllowNoTrump: false,
        lengthMode: 'custom',
        customRounds: [4],
      },
      ['elene', 'viktor', 'camilla', 'merlin'],
      404,
    );
    // Give Elene a scattered weak hand where she might prefer No Trump if allowed
    const eleneId = base.players[0].id;
    const weakHandState: GameState = {
      ...base,
      phase: 'dealer_trump',
      dealerIndex: 0,
      trumpCard: wiz('blue'),
      players: base.players.map((p, idx) =>
        idx === 0 ? { ...p, hand: [num('blue', 2), num('red', 3), num('green', 2), num('yellow', 4)] } : p,
      ),
    };

    const forcedSuit = chooseBestTrumpSuit(weakHandState, eleneId, AI_PERSONAS.elene, false);
    expect(forcedSuit.suit).not.toBeNull();

    const allowedNoTrump = chooseBestTrumpSuit(weakHandState, eleneId, AI_PERSONAS.elene, true);
    expect(allowedNoTrump.suit).toBeNull();
  });

  it('fuzz & stress suite: simulates 120 full games across 3-6 players and ALL variants with 0 errors', async () => {
    const playerCounts: Array<3 | 4 | 5 | 6> = [3, 4, 5, 6];
    const lengthModes: GameConfig['lengthMode'][] = [
      'standard',
      'amigoTournament',
      'special6',
      'first5',
      'first7',
    ];
    const bidVisibilities: GameConfig['biddingVisibility'][] = ['open', 'hidden', 'secret'];
    const evenRestrictions: GameConfig['evenBidRestriction'][] = ['none', 'plusMinus1', 'canadian'];
    const allPersonaIds: AiPersonaId[] = ['viktor', 'camilla', 'elene', 'merlin', 'felix', 'luna'];

    let totalGames = 0;
    let totalDecisions = 0;
    let totalRounds = 0;
    let anniversaryGames = 0;
    let foresightGames = 0;
    let peakDecisionMs = 0;

    for (let g = 0; g < 120; g += 1) {
      const playerCount = playerCounts[g % playerCounts.length];
      // Ensure broad coverage of standard, amigoTournament, special6, first5, first7
      const lengthMode = lengthModes[g % lengthModes.length];
      const biddingVisibility = bidVisibilities[Math.floor(g / 4) % bidVisibilities.length];
      const evenBidRestriction = evenRestrictions[Math.floor(g / 3) % evenRestrictions.length];
      const foresightRound1 = g % 3 === 0;
      const enableAnniversaryCards = g % 2 === 0; // 60 full games with ALL 7 special cards!
      const dealerWizardAllowNoTrump = g % 5 === 0;
      const jesterThenWizardSetsSuit = g % 7 !== 0;

      if (enableAnniversaryCards) anniversaryGames += 1;
      if (foresightRound1) foresightGames += 1;

      const config: GameConfig = {
        ...DEFAULT_GAME_CONFIG,
        playerCount,
        lengthMode,
        biddingVisibility,
        evenBidRestriction,
        foresightRound1,
        dealerWizardAllowNoTrump,
        jesterThenWizardSetsSuit,
        enableAnniversaryCards,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      };

      const seats: AiPersonaId[] = Array.from(
        { length: playerCount },
        (_, idx) => allPersonaIds[(g + idx) % allPersonaIds.length],
      );

      const game = createAllAiGame(config, seats, 10000 + g * 97);
      const { finalState, decisionCount, maxDecisionMs } = runFullAiGame(game);

      expect(finalState.phase).toBe('game_over');
      expect(finalState.roundHistory.length).toBe(finalState.roundSchedule.length);

      totalGames += 1;
      totalDecisions += decisionCount;
      totalRounds += finalState.roundHistory.length;
      peakDecisionMs = Math.max(peakDecisionMs, maxDecisionMs);

      // Yield briefly every 15 games so Vitest worker heartbeat never stalls
      if (g % 15 === 14) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    expect(totalGames).toBe(120);
    expect(anniversaryGames).toBe(60);
    expect(foresightGames).toBe(40);
    expect(totalDecisions).toBeGreaterThan(5000);

    console.info(
      `[AI Fuzz Stress] ${totalGames} games completed (0 errors) | ${totalRounds} rounds | ${totalDecisions} AI decisions | peak decision: ${peakDecisionMs.toFixed(1)}ms`,
    );
  }, 120_000);

  it('strength benchmark: Viktor (Master) decisively outperforms Luna (Casual) in 4-player series', () => {
    const gamesCount = 16;
    let viktorScoreSum = 0;
    let lunaScoreSum = 0;
    let viktorExactHits = 0;
    let viktorTotalBids = 0;
    let lunaExactHits = 0;
    let lunaTotalBids = 0;
    let viktorSeatCount = 0;
    let lunaSeatCount = 0;
    let viktorGameWins = 0;
    let lunaGameWins = 0;

    for (let g = 0; g < gamesCount; g += 1) {
      // Alternate seating symmetry (V-L-V-L and L-V-L-V) across 10-round Amigo Tournament games
      const seats: AiPersonaId[] =
        g % 2 === 0
          ? ['viktor', 'luna', 'viktor', 'luna']
          : ['luna', 'viktor', 'luna', 'viktor'];

      const config: GameConfig = {
        ...DEFAULT_GAME_CONFIG,
        playerCount: 4,
        lengthMode: 'amigoTournament',
        biddingVisibility: 'open',
        evenBidRestriction: g % 4 === 0 ? 'plusMinus1' : 'none',
        enableAnniversaryCards: g % 3 === 0,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      };

      const game = createAllAiGame(config, seats, 50000 + g * 313);
      const { finalState } = runFullAiGame(game);

      const topScore = Math.max(...finalState.players.map((p) => p.score));
      const winnerPersonas = new Set(
        finalState.players.filter((p) => p.score === topScore).map((p) => p.personaId),
      );
      if (winnerPersonas.has('viktor')) viktorGameWins += 1;
      if (winnerPersonas.has('luna')) lunaGameWins += 1;

      for (const p of finalState.players) {
        if (p.personaId === 'viktor') {
          viktorScoreSum += p.score;
          viktorExactHits += p.totalExactBids;
          viktorTotalBids += p.totalBidsMade;
          viktorSeatCount += 1;
        } else if (p.personaId === 'luna') {
          lunaScoreSum += p.score;
          lunaExactHits += p.totalExactBids;
          lunaTotalBids += p.totalBidsMade;
          lunaSeatCount += 1;
        }
      }
    }

    const viktorAvgScore = viktorScoreSum / viktorSeatCount;
    const lunaAvgScore = lunaScoreSum / lunaSeatCount;
    const viktorExactRate = viktorExactHits / viktorTotalBids;
    const lunaExactRate = lunaExactHits / lunaTotalBids;

    console.info(
      `[AI Strength Benchmark] 16 x 4P Amigo Tournament games (32 seats / 320 rounds each):\n` +
        `  Viktor (Master): avgScore=${viktorAvgScore.toFixed(1)}, exactBidRate=${(viktorExactRate * 100).toFixed(1)}%, gameWins=${viktorGameWins}/${gamesCount}\n` +
        `  Luna   (Casual): avgScore=${lunaAvgScore.toFixed(1)}, exactBidRate=${(lunaExactRate * 100).toFixed(1)}%, gameWins=${lunaGameWins}/${gamesCount}`,
    );

    expect(viktorAvgScore).toBeGreaterThan(lunaAvgScore);
    expect(viktorExactRate).toBeGreaterThan(lunaExactRate);
  }, 120_000);
});
