import {
  AiPersonaProfile,
  AiThoughtTrace,
  Card,
  CardPlayOptions,
  GameState,
  PlayedCard,
  SUITS,
  SUIT_META,
  Suit,
  evaluateTrick,
  formatTrumpSuitZh,
  isForesightRoundActive,
} from '../engine';
import { TableKnowledge, analyzeTableKnowledge } from './cardTracker';

export interface HandEvaluationResult {
  expectedTricks: number;
  trickDistribution: number[];
  breakdownZh: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Crisp domain-tuned single-card trick-win probability estimator.
 * Accounts for Wizards, 25th Anniversary Specials, Trump rank & length,
 * Off-suit rank & suit-length protection, player count, cards dealt, and seating position.
 */
export function estimateCardWinProbability(
  card: Card,
  hand: readonly Card[],
  trumpSuit: Suit | null,
  playerCount: number,
  cardsDealt: number,
  positionFromLeader: number,
  knowledge?: TableKnowledge,
): number {
  const opponents = Math.max(1, playerCount - 1);
  // Later seats gain slight tactical control; earlier seats face slightly more uncertainty
  const posFactor =
    playerCount > 1
      ? 1 + ((positionFromLeader / (playerCount - 1)) - 0.5) * 0.08
      : 1;

  if (card.kind === 'wizard') {
    const hasDragonOut = knowledge ? knowledge.unseenDragon : false;
    const base = cardsDealt <= 3 ? 0.96 : 0.93;
    const dragonPenalty = hasDragonOut ? 0.06 : 0;
    // Holding multiple wizards increases overall control slightly
    const wizCount = hand.filter((c) => c.kind === 'wizard').length;
    const multiPenalty = wizCount >= 3 ? 0.02 : 0;
    return clamp((base - dragonPenalty - multiPenalty) * posFactor, 0.72, 0.98);
  }

  if (card.kind === 'jester') {
    // Only wins in the rare all-Jester trick when leading
    return cardsDealt === 1 && positionFromLeader === 0 ? 0.02 : 0.005;
  }

  if (card.kind === 'special') {
    switch (card.special) {
      case 'dragon': {
        const fairyOut = knowledge ? knowledge.unseenFairy : true;
        return clamp(fairyOut ? 0.91 : 0.985, 0.85, 0.99);
      }
      case 'fairy': {
        const dragonOut = knowledge ? knowledge.unseenDragon : false;
        // Fairy only wins if Dragon is in the same trick
        return dragonOut ? clamp(0.06 + 0.006 * cardsDealt, 0.04, 0.16) : 0.0;
      }
      case 'bomb':
        // Cancels the trick; never scores a trick directly
        return 0.0;
      case 'werewolf':
        // Acts as Jester if still in hand on final round
        return 0.0;
      case 'shapeshifter':
        // Can act as Wizard (~0.90) or Jester (0.0); default expected natural contribution ~0.82
        return clamp(0.82 * posFactor, 0.7, 0.92);
      case 'cloud': {
        // 9.75 of any chosen suit (usually declared as trump if trump exists)
        if (trumpSuit !== null) {
          const base = 0.64 - (opponents - 2) * 0.055 - Math.min(cardsDealt, 14) * 0.012;
          return clamp(base * posFactor, 0.32, 0.82);
        }
        const ntBase = 0.48 - (opponents - 2) * 0.06;
        return clamp(ntBase * posFactor, 0.2, 0.72);
      }
      case 'juggler': {
        // 7.5 of any chosen suit
        if (trumpSuit !== null) {
          const base = 0.46 - (opponents - 2) * 0.05 - Math.min(cardsDealt, 14) * 0.01;
          return clamp(base * posFactor, 0.2, 0.68);
        }
        const ntBase = 0.3 - (opponents - 2) * 0.05;
        return clamp(ntBase * posFactor, 0.12, 0.55);
      }
    }
  }

  // Number cards
  const { suit, rank } = card;
  const sameSuitCards = hand.filter((c) => c.kind === 'number' && c.suit === suit);
  const suitLen = sameSuitCards.length;
  const higherInHand = sameSuitCards.filter((c) => c.kind === 'number' && c.rank > rank).length;

  // How many cards of this suit strictly outrank `rank` and are NOT in our hand (and not already played)
  let higherOut = 13 - rank - higherInHand;
  if (knowledge) {
    higherOut = 0;
    for (const c of knowledge.unseenCards) {
      if (c.kind === 'number' && c.suit === suit && c.rank > rank) {
        higherOut += 1;
      }
    }
    for (const oppId of Object.keys(knowledge.knownOpponentCards)) {
      for (const c of knowledge.knownOpponentCards[oppId]) {
        if (c.kind === 'number' && c.suit === suit && c.rank > rank) {
          higherOut += 1;
        }
      }
    }
  }

  // Fraction of deck actually in play this round
  const inPlayFrac = clamp((cardsDealt * playerCount) / 60, 0.06, 1.0);
  const expectedHigherActive = higherOut * inPlayFrac;

  if (trumpSuit !== null && suit === trumpSuit) {
    // Trump number card!
    // Base probability from expected higher active trumps
    const rankScore = Math.exp(-0.52 * expectedHigherActive);
    // Trump length bonus: holding 3+ trumps lets lower trumps survive after top trumps fall
    const lengthBonus =
      suitLen >= 4 ? 0.18 : suitLen === 3 ? 0.1 : suitLen === 2 ? 0.03 : -0.02;
    // In very small rounds (1-2 cards), ANY trump beats all off-suit cards!
    const smallRoundBoost =
      cardsDealt <= 2 ? 0.26 * (1 - expectedHigherActive * 0.35) : cardsDealt <= 4 ? 0.1 : 0;
    // Wizard dilution: more cards dealt => more wizards in play competing against top trumps
    const wizardDilution = 1 - Math.min(0.18, inPlayFrac * 0.14);

    // Extra ruffing potential for low trumps if we are void/singleton in non-trump suits
    let ruffBoost = 0;
    if (cardsDealt >= 4 && rank <= 9) {
      let shortOffSuits = 0;
      for (const s of SUITS) {
        if (s === trumpSuit) continue;
        const cnt = hand.filter((c) => c.kind === 'number' && c.suit === s).length;
        if (cnt === 0) shortOffSuits += 1.0;
        else if (cnt === 1) shortOffSuits += 0.45;
      }
      ruffBoost = Math.min(0.24, shortOffSuits * 0.085);
    }

    const raw = (rankScore * 0.84 + lengthBonus + smallRoundBoost + ruffBoost) * wizardDilution;
    return clamp(raw * posFactor, 0.05, 0.94);
  }

  // Off-suit number card (or No-Trump round)
  if (trumpSuit === null) {
    // No-Trump round: high cards of every suit are strong!
    const rankScore = Math.exp(-0.62 * expectedHigherActive);
    // In No-Trump, player count matters strongly (more players -> more chance someone leads another suit or holds higher)
    const oppScale = 1 - (opponents - 2) * 0.08;
    // Suit length: having 2-4 cards gives control/guards; having 1 low card rarely wins
    const guardBonus =
      rank >= 11 && suitLen >= 2 ? 0.06 : rank <= 7 && suitLen >= 4 ? 0.05 : 0;
    const raw = (rankScore * 0.78 + guardBonus) * clamp(oppScale, 0.65, 1.12);
    // Low cards (<= 6) almost never win in no-trump unless tiny round
    const floorCap = rank <= 5 && cardsDealt >= 4 ? Math.min(raw, 0.08) : raw;
    return clamp(floorCap * posFactor, 0.01, 0.88);
  }

  // Off-suit card in a Trump round:
  // Can win if no higher card of the suit beats it AND no opponent is void and ruffs it!
  if (rank <= 8 && higherOut >= 3) {
    // Low/mid off-suit cards in trump rounds almost never win (only slight chance in 1-2 card rounds)
    return cardsDealt <= 2 ? clamp(0.18 * Math.exp(-0.55 * expectedHigherActive), 0.02, 0.25) : 0.02;
  }

  const rankScore = Math.exp(-0.68 * expectedHigherActive);
  // Probability an opponent ruffs this suit rises with cardsDealt and our own suit length!
  // (If we hold 5 Reds in a 10-card round, opponents hold fewer Reds and are far more likely void!)
  const ruffRisk = clamp(
    0.08 + 0.024 * Math.min(cardsDealt, 14) + Math.max(0, suitLen - 2) * 0.09 + (opponents - 2) * 0.06,
    0.08,
    0.68,
  );
  // Guard penalty: an unguarded 12 (singleton 12) can get caught by 13; guarded 12 is safer
  const guardAdj = rank === 12 && suitLen === 1 && cardsDealt >= 5 ? -0.08 : 0;

  const raw = rankScore * (1 - ruffRisk) * 0.85 + guardAdj;
  return clamp(raw * posFactor, 0.01, 0.78);
}

/**
 * Convolves independent Bernoulli probabilities into an exact Poisson-binomial PMF.
 */
function convolveProbabilities(probs: readonly number[], maxTricks: number): number[] {
  let dist = [1.0];
  for (const rawP of probs) {
    const p = clamp(rawP, 0, 1);
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let k = 0; k < dist.length; k += 1) {
      next[k] += dist[k] * (1 - p);
      next[k + 1] += dist[k] * p;
    }
    dist = next;
  }

  const result = new Array<number>(maxTricks + 1).fill(0);
  for (let k = 0; k < dist.length; k += 1) {
    const idx = Math.min(maxTricks, k);
    result[idx] += dist[k];
  }
  const sum = result.reduce((a, b) => a + b, 0);
  if (sum > 0) {
    for (let k = 0; k < result.length; k += 1) result[k] /= sum;
  } else {
    result[0] = 1;
  }
  return result;
}

/**
 * Evaluates a candidate card for `playerId` in Foresight Round 1 against exact visible opponent cards.
 * Returns { canWin, canLose } accounting for special-card choices (Shapeshifter / Juggler / Cloud).
 */
export function evaluateForesightCardOutcome(
  visibleState: GameState,
  playerId: string,
  candidateCard: Card,
): { winProbNormal: number; canWin: boolean; canLose: boolean } {
  const playerCount = visibleState.players.length;
  const firstLeaderIdx = (visibleState.dealerIndex + 1) % playerCount;
  const order: string[] = Array.from(
    { length: playerCount },
    (_, offset) => visibleState.players[(firstLeaderIdx + offset) % playerCount].id,
  );

  const playForOpponent = (oppId: string, card: Card): PlayedCard => {
    if (card.kind === 'special') {
      if (card.special === 'shapeshifter') {
        const oppBid = visibleState.bidsSubmitted[oppId];
        return {
          playerId: oppId,
          card,
          options: { shapeshifterAs: oppBid === 0 ? 'jester' : 'wizard' },
        };
      }
      if (card.special === 'juggler' || card.special === 'cloud') {
        const oppBid = visibleState.bidsSubmitted[oppId];
        const suit =
          oppBid === 0
            ? (SUITS.find((s) => s !== visibleState.trumpSuit) ?? 'blue')
            : (visibleState.trumpSuit ?? 'blue');
        return { playerId: oppId, card, options: { declaredSuit: suit } };
      }
    }
    return { playerId: oppId, card };
  };

  // Build candidate option variants for our own hypothetical card
  const selfOptionVariants: Array<CardPlayOptions | undefined> = [];
  if (candidateCard.kind === 'special' && candidateCard.special === 'shapeshifter') {
    selfOptionVariants.push({ shapeshifterAs: 'wizard' }, { shapeshifterAs: 'jester' });
  } else if (
    candidateCard.kind === 'special' &&
    (candidateCard.special === 'juggler' || candidateCard.special === 'cloud')
  ) {
    for (const s of SUITS) {
      selfOptionVariants.push({ declaredSuit: s });
    }
  } else {
    selfOptionVariants.push(undefined);
  }

  let canWin = false;
  let canLose = false;

  for (const opt of selfOptionVariants) {
    const plays: PlayedCard[] = [];
    for (const pid of order) {
      const already = visibleState.currentTrick.find((p) => p.playerId === pid);
      if (already) {
        plays.push(already);
      } else if (pid === playerId) {
        plays.push(opt ? { playerId: pid, card: candidateCard, options: opt } : { playerId: pid, card: candidateCard });
      } else {
        const opp = visibleState.players.find((p) => p.id === pid);
        const oppCard = opp?.hand[0];
        if (oppCard) {
          plays.push(playForOpponent(pid, oppCard));
        }
      }
    }
    if (plays.length === playerCount) {
      const evalRes = evaluateTrick(
        plays,
        visibleState.trumpSuit,
        visibleState.config.jesterThenWizardSetsSuit,
      );
      if (evalRes.winnerId === playerId) {
        canWin = true;
      } else {
        canLose = true;
      }
    }
  }

  const winProbNormal = canWin && !canLose ? 1 : !canWin && canLose ? 0 : 0.5;
  return { winProbNormal, canWin, canLose };
}

/**
 * Estimates expected tricks and full trick-count probability distribution for `playerId`.
 * In Foresight Round 1, enumerates every unseen card in the deck against visible opponent cards!
 */
export function evaluateHandExpectedTricks(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
): HandEvaluationResult {
  const knowledge = analyzeTableKnowledge(visibleState, playerId);
  const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? 0;
  const playerCount = visibleState.players.length;
  const player = visibleState.players.find((p) => p.id === playerId);
  if (!player) {
    return {
      expectedTricks: 0,
      trickDistribution: [1],
      breakdownZh: '无手牌信息',
    };
  }

  // Special exact enumeration for Foresight Round 1
  if (isForesightRoundActive(visibleState) && cardsDealt === 1) {
    const pool = knowledge.unseenCards;
    if (pool.length === 0) {
      return {
        expectedTricks: 0,
        trickDistribution: [1, 0],
        breakdownZh: '先见模式：未知牌库为空，默认 0 墩',
      };
    }

    let winSum = 0;
    for (const hypotheticalCard of pool) {
      const outcome = evaluateForesightCardOutcome(visibleState, playerId, hypotheticalCard);
      winSum += outcome.winProbNormal;
    }
    const pWin = clamp(winSum / pool.length, 0, 1);
    return {
      expectedTricks: pWin,
      trickDistribution: [1 - pWin, pWin],
      breakdownZh: `先见第1轮精确枚举 ${pool.length} 张未知牌，对阵明面敌牌胜率 ${(pWin * 100).toFixed(0)}%`,
    };
  }

  const hand = player.hand;
  const firstLeaderIdx = (visibleState.dealerIndex + 1) % playerCount;
  const posFromLeader = (player.seatIndex - firstLeaderIdx + playerCount) % playerCount;

  const probs: number[] = [];
  let wizardCount = 0;
  let trumpCount = 0;
  let highTrumpCount = 0;
  let hasDragon = false;
  let hasShapeshifter = false;

  for (const card of hand) {
    const p = estimateCardWinProbability(
      card,
      hand,
      visibleState.trumpSuit,
      playerCount,
      cardsDealt,
      posFromLeader,
      knowledge,
    );
    probs.push(p);

    if (card.kind === 'wizard') wizardCount += 1;
    else if (card.kind === 'special' && card.special === 'dragon') hasDragon = true;
    else if (card.kind === 'special' && card.special === 'shapeshifter') hasShapeshifter = true;
    else if (card.kind === 'number' && card.suit === visibleState.trumpSuit) {
      trumpCount += 1;
      if (card.rank >= 10) highTrumpCount += 1;
    }
  }

  // Slight damping when expected tricks approaches cardsDealt (cannot win more than hand size)
  const rawExpected = probs.reduce((a, b) => a + b, 0);
  const trickDistribution = convolveProbabilities(probs, hand.length);

  // Compute true expected value of the convolved distribution
  let expectedTricks = 0;
  for (let k = 0; k < trickDistribution.length; k += 1) {
    expectedTricks += k * trickDistribution[k];
  }

  // Construct concise Chinese breakdown
  const notes: string[] = [];
  if (hasDragon) notes.push('巨龙(1)');
  if (wizardCount > 0) notes.push(`巫师(${wizardCount})`);
  if (hasShapeshifter) notes.push('变形怪(1)');
  if (visibleState.trumpSuit) {
    const suitLabel = SUIT_META[visibleState.trumpSuit].nameZh.slice(0, 1);
    if (trumpCount > 0) {
      notes.push(
        highTrumpCount > 0
          ? `${suitLabel}王牌${trumpCount}张(含高牌${highTrumpCount})`
          : `${suitLabel}王牌${trumpCount}张`,
      );
    } else {
      notes.push(`缺${suitLabel}王牌`);
    }
  } else {
    notes.push('无王牌局');
  }

  void rawExpected;
  void persona;

  return {
    expectedTricks,
    trickDistribution,
    breakdownZh: `预估可赢 ${expectedTricks.toFixed(2)} 墩（${notes.join('、')}）`,
  };
}

/**
 * Evaluates and chooses the strongest trump suit (or No Trump when legal and optimal).
 * Works cleanly for both normal rounds and Foresight Round 1.
 */
export function chooseBestTrumpSuit(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
  allowNoTrump: boolean,
): { suit: Suit | null; thought: AiThoughtTrace } {
  const player = visibleState.players.find((p) => p.id === playerId);
  const hand = player?.hand ?? [];
  const foresight = isForesightRoundActive(visibleState);

  const candidates: Array<Suit | null> = allowNoTrump ? [...SUITS, null] : [...SUITS];
  const scored: Array<{ suit: Suit | null; score: number; label: string }> = [];

  if (foresight) {
    // In Foresight Round 1, we see OPPONENTS' cards, not our own!
    // Pick a suit that opponents do NOT hold high cards in (so our unseen card has best chance).
    const oppCards = visibleState.players
      .filter((p) => p.id !== playerId)
      .flatMap((p) => p.hand);

    for (const s of candidates) {
      let score = 0;
      if (s === null) {
        // No Trump is good if opponents hold low cards or scattered suits
        const oppHighNumbers = oppCards.filter((c) => c.kind === 'number' && c.rank >= 10).length;
        score = 5.5 - oppHighNumbers * 1.4;
      } else {
        // Penalize suits where opponents hold number cards (especially high ones!)
        let oppSuitPenalty = 0;
        for (const c of oppCards) {
          if (c.kind === 'number' && c.suit === s) {
            oppSuitPenalty += 4 + c.rank * 0.55;
          }
        }
        // Prefer suits where opponents hold ZERO cards of suit `s`!
        score = 12 - oppSuitPenalty;
      }
      scored.push({
        suit: s,
        score,
        label: formatTrumpSuitZh(s),
      });
    }
  } else {
    // Normal round: evaluate our hand under each candidate trump suit
    for (const s of candidates) {
      let score = 0;
      if (s === null) {
        // No Trump value: good when we have balanced high cards (12/13) across multiple suits,
        // OR when our hand is ultra-weak and we want a clean zero bid (especially Elene!)
        const highOffSuits = hand.filter((c) => c.kind === 'number' && c.rank >= 11).length;
        const maxSuitLen = Math.max(
          0,
          ...SUITS.map((su) => hand.filter((c) => c.kind === 'number' && c.suit === su).length),
        );
        const avgRank =
          hand.filter((c) => c.kind === 'number').reduce((acc, c) => acc + (c.kind === 'number' ? c.rank : 0), 0) /
          Math.max(1, hand.filter((c) => c.kind === 'number').length);

        // Favor No Trump when scattered (no long suit >= 3) or very weak hand for conservative persona
        score = highOffSuits * 3.8 + (maxSuitLen <= 1 ? 6.0 : maxSuitLen === 2 ? 2.5 : -2.5);
        if (avgRank <= 5.5 && persona.biddingBias <= 0) {
          score += 5.5 - persona.biddingBias * 10;
        }
        if (persona.biddingBias > 0.15) {
          score -= 2.5; // Aggressive personas prefer having a trump suit to control
        }
      } else {
        const suitCards = hand.filter((c) => c.kind === 'number' && c.suit === s);
        const len = suitCards.length;
        let rankWeight = 0;
        for (const c of suitCards) {
          if (c.kind === 'number') {
            // High cards (13, 12, 11, 10) carry disproportionately high trump value
            rankWeight += c.rank >= 11 ? c.rank * 1.15 : c.rank >= 8 ? c.rank * 0.72 : c.rank * 0.42;
          }
        }
        // Length synergy + off-suit void ruffing bonus
        let voidBonus = 0;
        if (len >= 2) {
          for (const other of SUITS) {
            if (other === s) continue;
            const otherLen = hand.filter((c) => c.kind === 'number' && c.suit === other).length;
            if (otherLen === 0) voidBonus += 2.2;
          }
        }
        // Slight preference for suits with Cloud/Juggler if we have few trumps
        const hasCloudOrJuggler = hand.some(
          (c) => c.kind === 'special' && (c.special === 'cloud' || c.special === 'juggler'),
        );
        score = len * 4.6 + rankWeight + voidBonus + (hasCloudOrJuggler && len >= 1 ? 1.0 : 0);

        // Conservative zero-bid guard: if hand has almost no winners and Elene wants 0, avoid empowering strong suits?
        // Actually choosing a suit we have 0 cards in isn't great because opponents get trumps and we might still have high off-suits,
        // whereas having our best suit gives predictable exact-bid control.
      }

      scored.push({
        suit: s,
        score: Number(score.toFixed(2)),
        label: formatTrumpSuitZh(s),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0] ?? { suit: 'blue' as Suit, score: 0, label: formatTrumpSuitZh('blue') };

  const summaryZh = foresight
    ? `先见模式结合对手明牌分布，指定 ${best.label} 胜率最优`
    : best.suit === null
      ? `手牌花色分散且高牌均衡，选择无王牌更利于精准控墩`
      : `综合花色长度与大牌密度，指定 ${best.label} 作为本轮王牌`;

  return {
    suit: best.suit,
    thought: {
      playerId,
      phase: 'trump',
      summaryZh,
      candidateScores: scored.slice(0, 4).map((x) => ({ label: x.label, score: x.score })),
      timestamp: Date.now(),
    },
  };
}
