import {
  AiPersonaProfile,
  Card,
  GameState,
  calculateRoundDelta,
  formatCardNameZh,
} from '../engine';
import { TableKnowledge, sampleDeterminizedHands } from './cardTracker';
import {
  CandidateMove,
  PlayDecision,
  ScoreMoveContext,
  chooseHeuristicPlay,
  getCandidateMoves,
  scoreCandidateMove,
  simulateFastRound,
} from './cardPlay';
import { estimateCardWinProbability } from './handEvaluator';

const TIME_BUDGET_MS = 38;
const UCB_EXPLORATION = 22;
const MAX_ROOT_CANDIDATES = 10;

/**
 * Estimates a smooth Wizard round score when a horizon-limited rollout stops early
 * with remaining cards still in hand.
 */
function estimateHorizonScore(
  bid: number,
  tricksSoFar: number,
  remainingExpected: number,
): number {
  if (remainingExpected <= 0.001) {
    return calculateRoundDelta(bid, tricksSoFar).delta;
  }
  const projected = tricksSoFar + remainingExpected;
  const lo = Math.floor(projected);
  const hi = Math.ceil(projected);
  if (lo === hi) {
    return calculateRoundDelta(bid, lo).delta;
  }
  const frac = projected - lo;
  // Blend adjacent integer trick outcomes plus small uncertainty tails
  const sLo = calculateRoundDelta(bid, lo).delta;
  const sHi = calculateRoundDelta(bid, hi).delta;
  const sBelow = lo > tricksSoFar ? calculateRoundDelta(bid, lo - 1).delta : sLo;
  const sAbove = calculateRoundDelta(bid, hi + 1).delta;
  return 0.72 * ((1 - frac) * sLo + frac * sHi) + 0.14 * sBelow + 0.14 * sAbove;
}

/**
 * Infers a plausible bid for an opponent in `secret` bidding mode given their sampled hand
 * and tricks already won, so rollouts remain realistic even with hidden opponent bids.
 */
function inferHiddenOpponentBid(
  hand: readonly Card[],
  tricksWon: number,
  trumpSuit: GameState['trumpSuit'],
  playerCount: number,
  cardsDealt: number,
): number {
  let remExp = 0;
  for (let i = 0; i < hand.length; i += 1) {
    remExp += estimateCardWinProbability(
      hand[i],
      hand,
      trumpSuit,
      playerCount,
      Math.max(1, hand.length),
      1,
    );
  }
  return Math.max(0, Math.min(cardsDealt, Math.round(tricksWon + remExp)));
}

/**
 * Fast Determinized Information Set Monte Carlo Tree Search (root UCB1 + void-constrained
 * determinization + horizon-capped tactical rollouts).
 *
 * Strictly time-budgeted (< 45ms hard guard) so UI never stutters even on 20-card rounds.
 */
export function searchBestCardPlay(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
  knowledge: TableKnowledge,
  rng: () => number,
): PlayDecision {
  const player = visibleState.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`Player "${playerId}" not found in visibleState`);
  }

  const allCandidates = getCandidateMoves(
    player.hand,
    visibleState.currentTrick,
    visibleState.config,
    visibleState.trumpSuit,
    player.hand.length > 4,
  );

  // Fast exit when only 1 legal move or persona has 0 ISMCTS budget
  if (allCandidates.length <= 1 || persona.ismctsIterations <= 0) {
    return chooseHeuristicPlay(visibleState, playerId, persona, rng, knowledge);
  }

  const myBid = player.bid ?? visibleState.bidsSubmitted[playerId] ?? 0;
  const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? player.hand.length;
  const playerIds = visibleState.players.map((p) => p.id);
  const playerCount = playerIds.length;

  // Score all candidates with the domain heuristic to get priors & prune huge branching factors
  const heurCtx: ScoreMoveContext = {
    playerId,
    hand: player.hand,
    currentTrick: visibleState.currentTrick,
    trumpSuit: visibleState.trumpSuit,
    config: visibleState.config,
    playerCount,
    bid: myBid,
    tricksWon: player.tricksWon,
    persona,
    knowledge,
    players: visibleState.players,
    bidsRevealed: visibleState.bidsRevealed,
  };

  const scoredAll = allCandidates.map((move) => ({
    move,
    heur: scoreCandidateMove(move, heurCtx),
  }));
  scoredAll.sort((a, b) => b.heur - a.heur);

  // Keep top MAX_ROOT_CANDIDATES diverse moves (always preserving top specials if present)
  let candidates: Array<{ move: CandidateMove; heur: number }>;
  if (scoredAll.length <= MAX_ROOT_CANDIDATES) {
    candidates = scoredAll;
  } else {
    const picked = scoredAll.slice(0, MAX_ROOT_CANDIDATES - 2);
    const pickedSet = new Set(picked);
    for (let i = MAX_ROOT_CANDIDATES - 2; i < scoredAll.length && picked.length < MAX_ROOT_CANDIDATES; i += 1) {
      const item = scoredAll[i];
      if (item.move.card.kind !== 'number' && !pickedSet.has(item)) {
        picked.push(item);
        pickedSet.add(item);
      }
    }
    for (let i = MAX_ROOT_CANDIDATES - 2; i < scoredAll.length && picked.length < MAX_ROOT_CANDIDATES; i += 1) {
      if (!pickedSet.has(scoredAll[i])) {
        picked.push(scoredAll[i]);
        pickedSet.add(scoredAll[i]);
      }
    }
    candidates = picked;
  }

  const k = candidates.length;
  const visits = new Int32Array(k);
  const totalRewards = new Float64Array(k);

  // Normalize heuristic priors into [-1, 1] for gentle tiebreaking & early UCB guidance
  const maxH = candidates[0].heur;
  const minH = candidates[k - 1].heur;
  const hSpan = Math.max(1, maxH - minH);
  const normPriors = candidates.map((c) => ((c.heur - minH) / hSpan) * 2 - 1);

  // Identify top-scoring opponent(s) for sabotage weighting
  const oppCurrentScores: Record<string, number> = {};
  let topOppScore = -99999;
  for (const p of visibleState.players) {
    if (p.id !== playerId) {
      oppCurrentScores[p.id] = p.score;
      if (p.score > topOppScore) topOppScore = p.score;
    }
  }

  const baseTricksWon: Record<string, number> = {};
  for (const p of visibleState.players) {
    baseTricksWon[p.id] = p.tricksWon;
  }

  const maxTricksHorizon = player.hand.length >= 12 ? 6 : undefined;
  const maxIterations = Math.max(k, persona.ismctsIterations);
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let completedIters = 0;

  // Neutral rollout persona (fast & clean, no casual noise)
  const rolloutPersona: AiPersonaProfile = {
    ...persona,
    difficulty: 'hard',
  };

  for (let iter = 0; iter < maxIterations; iter += 1) {
    // Periodic time-budget guard (< 45ms)
    if (iter >= k && (iter & 7) === 0) {
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;
      if (elapsed >= TIME_BUDGET_MS) {
        break;
      }
    }

    // UCB1 root candidate selection (first k iterations explore every candidate once)
    let chosenIdx = iter;
    if (iter >= k) {
      const logN = Math.log(iter + 1);
      let bestUcb = -Infinity;
      chosenIdx = 0;
      for (let i = 0; i < k; i += 1) {
        const mean = totalRewards[i] / visits[i];
        const explore = UCB_EXPLORATION * Math.sqrt(logN / visits[i]);
        const priorNudge = (normPriors[i] * 4.0) / (visits[i] + 1);
        const ucb = mean + explore + priorNudge;
        if (ucb > bestUcb) {
          bestUcb = ucb;
          chosenIdx = i;
        }
      }
    }

    // 1) Sample void-constrained determinized hands for opponents
    const detHands = sampleDeterminizedHands(visibleState, playerId, knowledge, rng);

    // 2) Assemble bids (exact when revealed; inferred for secret opponents)
    const simBids: Record<string, number | null> = {};
    for (const p of visibleState.players) {
      if (p.id === playerId) {
        simBids[p.id] = myBid;
      } else if (visibleState.bidsRevealed && p.bid !== null) {
        simBids[p.id] = p.bid;
      } else {
        simBids[p.id] = inferHiddenOpponentBid(
          detHands[p.id] ?? [],
          p.tricksWon,
          visibleState.trumpSuit,
          playerCount,
          cardsDealt,
        );
      }
    }

    // 3) Run fast tactical rollout from this candidate move
    const simOut = simulateFastRound({
      playerIds,
      hands: detHands,
      bids: simBids,
      tricksWon: baseTricksWon,
      currentTrick: visibleState.currentTrick,
      currentTurnIndex: visibleState.currentTurnIndex,
      trumpSuit: visibleState.trumpSuit,
      config: visibleState.config,
      cardsDealt,
      rolloutPersona,
      forcedFirstMove: { playerId, move: candidates[chosenIdx].move },
      maxTricksHorizon,
    });

    // 4) Evaluate exact Wizard round score delta minus weighted top-opponent delta
    const myFinalBid = simOut.finalBids[playerId] ?? myBid;
    const myDelta = estimateHorizonScore(
      myFinalBid,
      simOut.tricksWon[playerId] ?? player.tricksWon,
      simOut.remainingExpected[playerId] ?? 0,
    );

    let weightedOppDeltaSum = 0;
    let oppWeightSum = 0;
    for (const p of visibleState.players) {
      if (p.id === playerId) continue;
      const oBid = simOut.finalBids[p.id] ?? simBids[p.id] ?? 0;
      const oDelta = estimateHorizonScore(
        oBid,
        simOut.tricksWon[p.id] ?? p.tricksWon,
        simOut.remainingExpected[p.id] ?? 0,
      );
      // Weight front-running opponents higher
      const weight = oppCurrentScores[p.id] >= topOppScore - 15 ? 1.6 : 0.85;
      weightedOppDeltaSum += oDelta * weight;
      oppWeightSum += weight;
    }

    const avgTopOppDelta = oppWeightSum > 0 ? weightedOppDeltaSum / oppWeightSum : 0;
    // Reward = my round delta - sabotageWeight * 0.22 * avg(topOpponentDelta) + tiny tactical tiebreak
    const reward =
      myDelta -
      persona.sabotageWeight * 0.22 * avgTopOppDelta +
      normPriors[chosenIdx] * 0.35;

    visits[chosenIdx] += 1;
    totalRewards[chosenIdx] += reward;
    completedIters += 1;
  }

  // Rank candidates by simulated mean EV (with gentle heuristic blend if very few visits)
  const ranked = candidates.map((c, idx) => {
    const v = visits[idx];
    const meanEv = v > 0 ? totalRewards[idx] / v : normPriors[idx] * 10;
    return {
      move: c.move,
      meanEv,
      visits: v,
      label: formatCardNameZh(c.move.card, c.move.options),
    };
  });

  ranked.sort((a, b) => b.meanEv - a.meanEv);
  const best = ranked[0];

  const stanceZh =
    player.tricksWon < myBid
      ? `还差 ${myBid - player.tricksWon} 墩`
      : player.tricksWon === myBid
        ? '已达标控墩'
        : '已超墩止损';

  const evSign = best.meanEv >= 0 ? `+${best.meanEv.toFixed(1)}` : best.meanEv.toFixed(1);

  return {
    move: best.move,
    thought: {
      playerId,
      phase: 'playing',
      summaryZh: `ISMCTS(${completedIters}次推演) · ${stanceZh}；打出 ${best.label} 综合期望最高 (${evSign})`,
      candidateScores: ranked.slice(0, 4).map((x) => ({
        label: x.label,
        score: Number(x.meanEv.toFixed(1)),
      })),
      timestamp: Date.now(),
    },
  };
}
