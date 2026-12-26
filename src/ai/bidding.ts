import {
  AiPersonaProfile,
  AiThoughtTrace,
  GameState,
  calculateRoundDelta,
  getLegalBids,
  isForesightRoundActive,
} from '../engine';
import { analyzeTableKnowledge, sampleDeterminizedHands } from './cardTracker';
import { simulateFastRound } from './cardPlay';
import {
  evaluateForesightCardOutcome,
  evaluateHandExpectedTricks,
} from './handEvaluator';

const MC_BID_TIME_BUDGET_MS = 24;

export interface BidDecision {
  bid: number;
  thought: AiThoughtTrace;
}

/**
 * Computes exact Wizard expected round score for candidate bid `b` under PMF `dist`:
 * EV(b) = P(T=b) * (20 + 10*b) - 10 * sum_{k != b} P(T=k) * |k - b|
 */
function computeWizardBidEv(bid: number, dist: readonly number[]): number {
  let ev = 0;
  for (let k = 0; k < dist.length; k += 1) {
    const p = dist[k];
    if (p <= 0) continue;
    ev += p * calculateRoundDelta(bid, k).delta;
  }
  return ev;
}

/**
 * Gently shifts a discrete trick probability distribution by `shift` tricks
 * (positive = expect slightly more tricks, negative = expect slightly fewer tricks).
 */
function shiftDistribution(dist: readonly number[], shift: number): number[] {
  const n = dist.length;
  if (Math.abs(shift) < 0.01 || n <= 1) return [...dist];

  const clamped = Math.max(-1.25, Math.min(1.25, shift));
  const out = new Array<number>(n).fill(0);

  for (let k = 0; k < n; k += 1) {
    const p = dist[k];
    if (p <= 0) continue;
    const target = Math.max(0, Math.min(n - 1, k + clamped));
    const lo = Math.floor(target);
    const hi = Math.ceil(target);
    if (lo === hi) {
      out[lo] += p;
    } else {
      const frac = target - lo;
      out[lo] += p * (1 - frac);
      out[hi] += p * frac;
    }
  }

  const sum = out.reduce((a, b) => a + b, 0);
  if (sum > 0) {
    for (let k = 0; k < n; k += 1) out[k] /= sum;
  }
  return out;
}

/**
 * Chooses the optimal legal bid for `playerId` according to persona strength:
 * - Foresight Round 1: exact enumeration over every unseen card vs visible opponent cards!
 * - Casual (`mcBidRollouts === 0`): fast analytical expected tricks + persona bias + light table-sum nudge.
 * - Tactical / Master (`mcBidRollouts > 0`): blends analytical PMF with empirical Monte Carlo
 *   round rollouts (incorporating known earlier open bids!) and maximizes exact Wizard EV
 *   adjusted by persona `biddingBias` and `tableSumSensitivity`.
 */
export function chooseBid(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
  rng: () => number,
): BidDecision {
  const legalBids = getLegalBids(visibleState, playerId);
  if (legalBids.length === 0) {
    throw new Error(`No legal bids available for player "${playerId}"`);
  }
  if (legalBids.length === 1) {
    const only = legalBids[0];
    return {
      bid: only,
      thought: {
        playerId,
        phase: 'bidding',
        summaryZh: `受叫分规则限制，唯一合法预测为 ${only} 墩`,
        expectedTricks: only,
        candidateScores: [{ label: `${only} 墩`, score: 0 }],
        timestamp: Date.now(),
      },
    };
  }

  const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? 0;
  const playerCount = visibleState.players.length;
  const knowledge = analyzeTableKnowledge(visibleState, playerId);
  const player = visibleState.players.find((p) => p.id === playerId);

  // =========================================================================
  // 1) FORESIGHT ROUND 1: Exact unseen-card enumeration!
  // =========================================================================
  if (isForesightRoundActive(visibleState) && cardsDealt === 1) {
    const pool = knowledge.unseenCards;
    let pWin0 = 0; // prob of winning if we bid 0 (trying to lose with option cards)
    let pWin1 = 0; // prob of winning if we bid 1 (trying to win with option cards)

    if (pool.length > 0) {
      let winIfBid0 = 0;
      let winIfBid1 = 0;
      for (const card of pool) {
        const outcome = evaluateForesightCardOutcome(visibleState, playerId, card);
        if (!outcome.canLose && outcome.canWin) winIfBid0 += 1;
        if (outcome.canWin) winIfBid1 += 1;
      }
      pWin0 = winIfBid0 / pool.length;
      pWin1 = winIfBid1 / pool.length;
    }

    const scored = legalBids.map((b) => {
      let ev: number;
      if (b === 0) {
        ev = (1 - pWin0) * 20 - pWin0 * 10;
      } else {
        ev = pWin1 * 30 - (1 - pWin1) * 10;
      }
      const adj = ev + persona.biddingBias * (b - 0.5) * 10;
      return { bid: b, score: adj, ev };
    });

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
    const pWinAvg = (pWin0 + pWin1) * 0.5;
    const evSign = best.ev >= 0 ? `+${best.ev.toFixed(1)}` : best.ev.toFixed(1);

    return {
      bid: best.bid,
      thought: {
        playerId,
        phase: 'bidding',
        summaryZh: `先见第1轮遍历 ${pool.length} 张未知牌，对阵明牌胜率 ${(pWinAvg * 100).toFixed(0)}%，叫 ${best.bid} 墩期望最高 (${evSign})`,
        expectedTricks: Number(pWinAvg.toFixed(2)),
        candidateScores: scored.map((x) => ({
          label: `${x.bid} 墩`,
          score: Number(x.ev.toFixed(1)),
        })),
        timestamp: Date.now(),
      },
    };
  }

  // =========================================================================
  // 2) Compute open-bidding table pressure (overbid vs underbid)
  // =========================================================================
  let earlierBidCount = 0;
  let earlierBidSum = 0;
  if (visibleState.bidsRevealed) {
    for (const [pid, b] of Object.entries(visibleState.bidsSubmitted)) {
      if (pid !== playerId && typeof b === 'number') {
        earlierBidCount += 1;
        earlierBidSum += b;
      }
    }
  }

  const expectedEarlierShare =
    earlierBidCount > 0 ? cardsDealt * (earlierBidCount / playerCount) : 0;
  // Positive => table is OVERBID (opponents fighting hard -> fewer marginal wins for us)
  // Negative => table is UNDERBID (opponents ducking -> more orphan tricks fall to us!)
  const tableSurplus = earlierBidCount > 0 ? earlierBidSum - expectedEarlierShare : 0;
  const isLastBidder = earlierBidCount === playerCount - 1;

  // Analytical hand evaluation
  const handEval = evaluateHandExpectedTricks(visibleState, playerId, persona);

  // =========================================================================
  // 3) CASUAL PERSONA (mcBidRollouts === 0): Transparent heuristic bidding
  // =========================================================================
  if (persona.mcBidRollouts <= 0) {
    const tableNudge = -tableSurplus * 0.12 * persona.tableSumSensitivity;
    // Slight friendly estimation jitter so casual play feels natural
    const jitter = (rng() - 0.5) * 0.55;
    const target = Math.max(
      0,
      Math.min(cardsDealt, handEval.expectedTricks + persona.biddingBias + tableNudge + jitter),
    );

    let bestBid = legalBids[0];
    let bestDist = Infinity;
    for (const b of legalBids) {
      const d = Math.abs(b - target);
      if (d < bestDist || (Math.abs(d - bestDist) < 1e-6 && b > bestBid)) {
        bestDist = d;
        bestBid = b;
      }
    }

    return {
      bid: bestBid,
      thought: {
        playerId,
        phase: 'bidding',
        summaryZh: `${handEval.breakdownZh}，直观选择预测 ${bestBid} 墩`,
        expectedTricks: Number(handEval.expectedTricks.toFixed(2)),
        candidateScores: legalBids
          .map((b) => ({
            label: `${b} 墩`,
            score: Number((10 - Math.abs(b - target) * 5).toFixed(1)),
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 4),
        timestamp: Date.now(),
      },
    };
  }

  // =========================================================================
  // 4) STRONG PERSONAS (mcBidRollouts > 0): MC Rollouts + Wizard EV + Table Sum
  // =========================================================================
  const playerIds = visibleState.players.map((p) => p.id);
  const firstLeaderIndex = (visibleState.dealerIndex + 1) % playerCount;
  const zeroTricks: Record<string, number> = {};
  const rolloutBids: Record<string, number | null> = {};
  for (const p of visibleState.players) {
    zeroTricks[p.id] = 0;
    // Known earlier open bids inform opponent ducking/fighting behavior in rollouts!
    if (visibleState.bidsRevealed && p.id !== playerId && p.id in visibleState.bidsSubmitted) {
      rolloutBids[p.id] = visibleState.bidsSubmitted[p.id];
    } else {
      rolloutBids[p.id] = null;
    }
  }

  const mcCounts = new Float64Array(cardsDealt + 1);
  let ranRollouts = 0;
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const rolloutPersona: AiPersonaProfile = {
    ...persona,
    difficulty: 'hard',
  };

  // For very large hands (13+ cards), cap horizon slightly if needed to keep bidding ultra-snappy
  const horizon = cardsDealt >= 14 ? 9 : undefined;

  for (let r = 0; r < persona.mcBidRollouts; r += 1) {
    if (r >= 16 && (r & 7) === 0) {
      const elapsed =
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime;
      if (elapsed >= MC_BID_TIME_BUDGET_MS) break;
    }

    const detHands = sampleDeterminizedHands(visibleState, playerId, knowledge, rng);
    const simOut = simulateFastRound({
      playerIds,
      hands: detHands,
      bids: rolloutBids,
      tricksWon: zeroTricks,
      currentTrick: [],
      currentTurnIndex: firstLeaderIndex,
      trumpSuit: visibleState.trumpSuit,
      config: visibleState.config,
      cardsDealt,
      rolloutPersona,
      maxTricksHorizon: horizon,
    });

    const projectedTricks =
      (simOut.tricksWon[playerId] ?? 0) + (simOut.remainingExpected[playerId] ?? 0);
    const lo = Math.max(0, Math.min(cardsDealt, Math.floor(projectedTricks)));
    const hi = Math.max(0, Math.min(cardsDealt, Math.ceil(projectedTricks)));
    if (lo === hi) {
      mcCounts[lo] += 1;
    } else {
      const frac = projectedTricks - lo;
      mcCounts[lo] += 1 - frac;
      mcCounts[hi] += frac;
    }
    ranRollouts += 1;
  }

  // Normalize empirical MC PMF and blend with analytical PMF for low-variance accuracy
  const blendedDist = new Array<number>(cardsDealt + 1).fill(0);
  const mcWeight = ranRollouts >= 20 ? 0.65 : ranRollouts > 0 ? 0.45 : 0.0;
  const anaWeight = 1 - mcWeight;

  for (let k = 0; k <= cardsDealt; k += 1) {
    const mcP = ranRollouts > 0 ? mcCounts[k] / ranRollouts : 0;
    const anaP = handEval.trickDistribution[k] ?? 0;
    blendedDist[k] = mcWeight * mcP + anaWeight * anaP;
  }

  // Apply open-bidding table pressure shift scaled by `tableSumSensitivity`
  // (Notice: MC rollouts already captured some earlier-bid pressure, so apply a calibrated residual shift!)
  const tableShiftFactor = isLastBidder ? 0.28 : 0.18;
  const tableShift = -tableSurplus * tableShiftFactor * persona.tableSumSensitivity;
  let finalDist = shiftDistribution(blendedDist, tableShift);

  // If holding Shapeshifter (Wizard OR Jester flexibility), exact-bid probability improves
  // slightly around adjacent trick counts — account for it when scoring EV!
  const hasShapeshifter =
    player?.hand.some((c) => c.kind === 'special' && c.special === 'shapeshifter') ?? false;
  const hasCloud =
    player?.hand.some((c) => c.kind === 'special' && c.special === 'cloud') ?? false;

  // Compute expected tricks of final distribution
  let expectedTricks = 0;
  for (let k = 0; k < finalDist.length; k += 1) {
    expectedTricks += k * finalDist[k];
  }

  const scored = legalBids.map((b) => {
    let ev = computeWizardBidEv(b, finalDist);

    // Shapeshifter lets us convert 1 borderline trick cleanly into exact hit
    if (hasShapeshifter) {
      const downHit = b > 0 ? (finalDist[b - 1] ?? 0) : 0;
      const upHit = b + 1 < finalDist.length ? (finalDist[b + 1] ?? 0) : 0;
      ev += 0.25 * (downHit + upHit) * (20 + 10 * b);
    }
    if (hasCloud && b >= 1 && b < cardsDealt) {
      ev += 2.2; // Cloud gives flexibility if we win it
    }

    // Persona bidding bias (e.g., Camilla +0.28 favors aggressive higher bids; Elene -0.22 favors safe/zero bids)
    const biasTerm = persona.biddingBias * (b - expectedTricks) * 10.5;
    // Extra zero-bid affinity for conservative precision personas when P(0) is strong
    const zeroAffinity =
      b === 0 && persona.biddingBias < -0.1 && (finalDist[0] ?? 0) >= 0.35
        ? Math.abs(persona.biddingBias) * 14
        : 0;

    return {
      bid: b,
      ev,
      totalScore: ev + biasTerm + zeroAffinity,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore);
  const best = scored[0];
  const evSign = best.ev >= 0 ? `+${best.ev.toFixed(1)}` : best.ev.toFixed(1);

  let tableNoteZh = '';
  if (visibleState.bidsRevealed && earlierBidCount > 0) {
    if (tableSurplus >= 0.75) {
      tableNoteZh = '，结合全场超叫态势微调';
    } else if (tableSurplus <= -0.75) {
      tableNoteZh = '，结合全场低叫空墩态势微调';
    }
  }

  return {
    bid: best.bid,
    thought: {
      playerId,
      phase: 'bidding',
      summaryZh: `预估可赢 ${expectedTricks.toFixed(1)} 墩（MC ${ranRollouts}次模拟）；${handEval.breakdownZh.replace(/^预估可赢 [\d.]+ 墩/, '')}${tableNoteZh}，叫 ${best.bid} 墩期望得分最高 (${evSign})`,
      expectedTricks: Number(expectedTricks.toFixed(2)),
      candidateScores: scored.slice(0, 4).map((x) => ({
        label: `${x.bid} 墩`,
        score: Number(x.ev.toFixed(1)),
      })),
      timestamp: Date.now(),
    },
  };
}
