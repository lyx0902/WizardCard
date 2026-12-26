import {
  AiPersonaProfile,
  AiThoughtTrace,
  Card,
  CardPlayOptions,
  GameConfig,
  GameState,
  PlayedCard,
  SUITS,
  Suit,
  calculateRoundDelta,
  computeLedSuit,
  evaluateTrick,
  formatCardNameZh,
  getLegalCards,
  isEffectiveJester,
  isEffectiveWizard,
} from '../engine';
import { TableKnowledge, analyzeTableKnowledge } from './cardTracker';
import { estimateCardWinProbability } from './handEvaluator';

export interface CandidateMove {
  card: Card;
  options?: CardPlayOptions;
}

export interface PlayDecision {
  move: CandidateMove;
  thought: AiThoughtTrace;
}

/**
 * Generates all tactically distinct legal moves for `hand` into `currentTrick`.
 * Deduplicates redundant off-suit declarations for Juggler/Cloud when following a led suit.
 */
export function getCandidateMoves(
  hand: readonly Card[],
  currentTrick: readonly PlayedCard[],
  config: GameConfig,
  trumpSuit: Suit | null,
  pruneSpecialSuits = false,
): CandidateMove[] {
  const legalCards = getLegalCards(hand, currentTrick, config);
  const ledSuit = computeLedSuit(currentTrick, config.jesterThenWizardSetsSuit);
  const moves: CandidateMove[] = [];

  for (const card of legalCards) {
    if (card.kind === 'special') {
      if (card.special === 'shapeshifter') {
        moves.push({ card, options: { shapeshifterAs: 'wizard' } });
        moves.push({ card, options: { shapeshifterAs: 'jester' } });
        continue;
      }
      if (card.special === 'juggler' || card.special === 'cloud') {
        if (ledSuit !== null) {
          // Following an established suit: only trumpSuit, ledSuit, and one losing off-suit differ
          const suitsToTry: Suit[] = [];
          if (trumpSuit !== null) suitsToTry.push(trumpSuit);
          if (!suitsToTry.includes(ledSuit)) suitsToTry.push(ledSuit);
          const offSuit = SUITS.find((s) => s !== trumpSuit && s !== ledSuit);
          if (offSuit) suitsToTry.push(offSuit);
          for (const s of suitsToTry) {
            moves.push({ card, options: { declaredSuit: s } });
          }
        } else if (pruneSpecialSuits) {
          // Leading with pruning: trumpSuit + one non-trump suit (prefer shortest/longest contrast)
          const suitsToTry: Suit[] = [];
          if (trumpSuit !== null) suitsToTry.push(trumpSuit);
          const nonTrump = SUITS.find((s) => s !== trumpSuit) ?? 'blue';
          if (!suitsToTry.includes(nonTrump)) suitsToTry.push(nonTrump);
          for (const s of suitsToTry) {
            moves.push({ card, options: { declaredSuit: s } });
          }
        } else {
          for (const s of SUITS) {
            moves.push({ card, options: { declaredSuit: s } });
          }
        }
        continue;
      }
    }

    moves.push({ card });
  }

  return moves;
}

/**
 * Intrinsic trick-winning strength / future liability of a card in hand (0..100).
 * Used both to preserve strong winners when needing tricks and to shed dangerous
 * high losers when ducking (`tricksWon >= bid`).
 */
export function getCardDangerPower(
  card: Card,
  trumpSuit: Suit | null,
  knowledge?: TableKnowledge,
): number {
  switch (card.kind) {
    case 'wizard':
      return 92;
    case 'jester':
      return 4;
    case 'special':
      switch (card.special) {
        case 'dragon':
          return 100;
        case 'fairy':
          return 3;
        case 'bomb':
          return 18;
        case 'werewolf':
          return 4;
        case 'shapeshifter':
          // Flexible: low liability when ducking (can be Jester), high power when winning
          return 22;
        case 'cloud':
          return trumpSuit !== null ? 60 : 42;
        case 'juggler':
          return trumpSuit !== null ? 46 : 30;
      }
      break;
    case 'number': {
      const isBoss = knowledge ? card.rank > (knowledge.highestUnseenBySuit[card.suit] ?? 0) : card.rank === 13;
      if (trumpSuit !== null && card.suit === trumpSuit) {
        return 46 + card.rank * 2.9 + (isBoss ? 9 : 0);
      }
      if (trumpSuit === null) {
        return card.rank * 3.8 + (isBoss ? 12 : 0);
      }
      return card.rank * 2.4 + (isBoss ? 7 : 0);
    }
  }
  return 10;
}

/**
 * Estimates probability that a currently-winning play survives `playersAfterUs` remaining players.
 */
function estimateHoldProbability(
  move: CandidateMove,
  evalAfter: ReturnType<typeof evaluateTrick>,
  playersAfterUs: number,
  trumpSuit: Suit | null,
  knowledge?: TableKnowledge,
): number {
  if (playersAfterUs <= 0) return 1.0;

  const { card, options } = move;

  if (evalAfter.hadDragonFairyInversion) {
    // Fairy already killed Dragon; only an unseen Bomb can cancel it
    return knowledge && !knowledge.unseenBomb ? 1.0 : 0.94;
  }

  if (card.kind === 'special' && card.special === 'dragon') {
    const fairyThreat = knowledge ? (knowledge.unseenFairy ? 0.14 : 0.0) : 0.08;
    const bombThreat = knowledge ? (knowledge.unseenBomb ? 0.05 : 0.0) : 0.03;
    return Math.max(0.7, 1 - fairyThreat - bombThreat);
  }

  if (
    card.kind === 'wizard' ||
    (card.kind === 'special' && card.special === 'shapeshifter' && options?.shapeshifterAs === 'wizard')
  ) {
    const dragonThreat = knowledge ? (knowledge.unseenDragon ? 0.14 : 0.0) : 0.05;
    const bombThreat = knowledge ? (knowledge.unseenBomb ? 0.05 : 0.0) : 0.02;
    return Math.max(0.75, 1 - dragonThreat - bombThreat);
  }

  // Numeric or Juggler/Cloud value
  let effSuit: Suit | null = null;
  let effVal = 0;
  if (card.kind === 'number') {
    effSuit = card.suit;
    effVal = card.rank;
  } else if (card.kind === 'special' && (card.special === 'juggler' || card.special === 'cloud')) {
    effSuit = options?.declaredSuit ?? null;
    effVal = card.special === 'cloud' ? 9.75 : 7.5;
  } else {
    // Winning with a Jester/null card while players still follow: almost certainly overtaken
    return Math.max(0.02, 0.12 / playersAfterUs);
  }

  const unseenWizards = knowledge ? knowledge.unseenWizards : 2;
  const wizardRisk = Math.min(0.45, unseenWizards * 0.065 * playersAfterUs);

  if (trumpSuit !== null && effSuit === trumpSuit) {
    let higherTrumps = Math.max(0, 13 - Math.floor(effVal));
    if (knowledge) {
      higherTrumps = knowledge.unseenTrumps.filter(
        (c) => c.kind === 'number' && c.rank > effVal,
      ).length;
    }
    const trumpBeatRisk = 1 - Math.exp(-0.26 * higherTrumps * (playersAfterUs / 2));
    return Math.max(0.08, Math.min(0.96, (1 - trumpBeatRisk) * (1 - wizardRisk)));
  }

  // Non-trump led suit
  let higherSuit = Math.max(0, 13 - Math.floor(effVal));
  if (knowledge && effSuit) {
    higherSuit = knowledge.unseenCards.filter(
      (c) => c.kind === 'number' && c.suit === effSuit && c.rank > effVal,
    ).length;
  }
  const suitBeatRisk = 1 - Math.exp(-0.34 * higherSuit * (playersAfterUs / 2));
  const ruffRisk =
    trumpSuit !== null
      ? Math.min(0.45, (knowledge ? knowledge.unseenTrumps.length : 6) * 0.028 * playersAfterUs)
      : 0;
  return Math.max(0.05, Math.min(0.92, (1 - suitBeatRisk) * (1 - ruffRisk) * (1 - wizardRisk)));
}

export interface ScoreMoveContext {
  playerId: string;
  hand: readonly Card[];
  currentTrick: readonly PlayedCard[];
  trumpSuit: Suit | null;
  config: GameConfig;
  playerCount: number;
  bid: number | null; // null => natural trick-taking mode (used in MC bidding)
  tricksWon: number;
  persona: AiPersonaProfile;
  knowledge?: TableKnowledge;
  players?: ReadonlyArray<{
    id: string;
    bid: number | null;
    tricksWon: number;
    score: number;
  }>;
  bidsRevealed?: boolean;
}

/**
 * Scores a single candidate move with full tactical intelligence:
 * - Need-tricks mode (`tricksWon < bid`): cheap wins, boss cashing, Fairy-vs-Dragon ambush, trump control.
 * - Duck mode (`tricksWon >= bid`): shed highest losing card (including spare Wizard under Wizard!),
 *   safe Jester/Fairy/low leads, Bomb emergency cancellation, Cloud rescue.
 * - Natural mode (`bid === null`): balanced trick-taking for Monte Carlo bidding rollouts.
 * - Sabotage term weighted by `persona.sabotageWeight`.
 */
export function scoreCandidateMove(
  move: CandidateMove,
  ctx: ScoreMoveContext,
): number {
  const {
    playerId,
    hand,
    currentTrick,
    trumpSuit,
    config,
    playerCount,
    bid,
    tricksWon,
    persona,
    knowledge,
    players,
    bidsRevealed,
  } = ctx;

  const isCasual = persona.difficulty === 'casual';
  const effectiveKnowledge = isCasual ? undefined : knowledge;
  const remainingTricks = hand.length;
  const isLeading = currentTrick.length === 0;
  const playersAfterUs = Math.max(0, playerCount - 1 - currentTrick.length);
  const isLastToAct = playersAfterUs === 0;

  const played: PlayedCard = move.options
    ? { playerId, card: move.card, options: move.options }
    : { playerId, card: move.card };

  const trickWithPlay: PlayedCard[] = [...currentTrick, played];
  const evalAfter = evaluateTrick(trickWithPlay, trumpSuit, config.jesterThenWizardSetsSuit);
  const wouldWinSoFar = evalAfter.winnerId === playerId;
  const wasBombed = evalAfter.wasBombed;

  const hasDragonOnTable = currentTrick.some(
    (p) => p.card.kind === 'special' && p.card.special === 'dragon',
  );
  const hasFairyOnTable = currentTrick.some(
    (p) => p.card.kind === 'special' && p.card.special === 'fairy',
  );
  const hasWizardOnTable = currentTrick.some(isEffectiveWizard);
  const hasBombOnTable = currentTrick.some(
    (p) => p.card.kind === 'special' && p.card.special === 'bomb',
  );

  const cardPower = getCardDangerPower(move.card, trumpSuit, effectiveKnowledge);
  const holdProb = wouldWinSoFar
    ? estimateHoldProbability(move, evalAfter, playersAfterUs, trumpSuit, effectiveKnowledge)
    : 0;

  const isShapeshifter = move.card.kind === 'special' && move.card.special === 'shapeshifter';
  const isBomb = move.card.kind === 'special' && move.card.special === 'bomb';
  const isFairy = move.card.kind === 'special' && move.card.special === 'fairy';
  const isCloud = move.card.kind === 'special' && move.card.special === 'cloud';
  const isJuggler = move.card.kind === 'special' && move.card.special === 'juggler';
  const isJesterLike =
    move.card.kind === 'jester' ||
    (move.card.kind === 'special' && move.card.special === 'werewolf') ||
    (isShapeshifter && move.options?.shapeshifterAs === 'jester');

  // Helper: sabotage value based on who wins the trick if we don't (or if Bomb cancels it)
  const computeSabotageBonus = (): number => {
    if (isCasual || !bidsRevealed || !players || persona.sabotageWeight <= 0) return 0;
    const w = persona.sabotageWeight;

    // Leader score reference to prioritize disrupting front-runners
    let maxOppScore = -9999;
    for (const p of players) {
      if (p.id !== playerId && p.score > maxOppScore) maxOppScore = p.score;
    }

    if (wasBombed && !hasBombOnTable && currentTrick.length > 0) {
      const prevEval = evaluateTrick(currentTrick, trumpSuit, config.jesterThenWizardSetsSuit);
      const deniedWinner = players.find((p) => p.id === prevEval.winnerId);
      if (deniedWinner && deniedWinner.id !== playerId && deniedWinner.bid !== null) {
        const oppNeed = deniedWinner.bid - deniedWinner.tricksWon;
        const leaderMult = deniedWinner.score >= maxOppScore - 10 ? 1.3 : 1.0;
        if (oppNeed > 0) {
          // Denying a needed trick to an opponent (especially leader) is strong sabotage!
          return 24 * w * leaderMult;
        }
        // Bombing an opponent who was about to over-trick actually HELPS them -> penalize!
        return -18 * w;
      }
    }

    if (!wasBombed && evalAfter.winnerId && evalAfter.winnerId !== playerId) {
      const currWinner = players.find((p) => p.id === evalAfter.winnerId);
      if (currWinner && currWinner.bid !== null) {
        const oppNeed = currWinner.bid - currWinner.tricksWon;
        const leaderMult = currWinner.score >= maxOppScore - 10 ? 1.35 : 1.0;
        if (oppNeed <= 0) {
          // Feeding an over-trick to a quota-met opponent!
          const seatFactor = isLastToAct ? 1.0 : 0.45;
          return 22 * w * leaderMult * seatFactor;
        }
        if (oppNeed === 1 && remainingTricks <= 2) {
          // Helping an opponent clinch exact bid at the wire
          return -10 * w * leaderMult * (isLastToAct ? 1.0 : 0.4);
        }
      }
    }

    return 0;
  };

  // =========================================================================
  // NATURAL MODE (bid === null, used inside Monte Carlo bidding rollouts)
  // =========================================================================
  if (bid === null) {
    if (isLeading) {
      if (isBomb) return -15;
      if (isFairy) return -12;
      if (isJesterLike) return 2;
      if (move.card.kind === 'special' && move.card.special === 'dragon') return 72;
      if (move.card.kind === 'wizard' || (isShapeshifter && move.options?.shapeshifterAs === 'wizard')) {
        return 66;
      }
      if (move.card.kind === 'number') {
        const isTrump = trumpSuit !== null && move.card.suit === trumpSuit;
        if (isTrump) return 38 + move.card.rank * 2.1;
        return move.card.rank >= 11 ? 30 + move.card.rank * 2.0 : 12 - move.card.rank * 0.4;
      }
      if (isCloud || isJuggler) {
        return move.options?.declaredSuit === trumpSuit ? 48 : 22;
      }
      return 10;
    }

    if (hasBombOnTable) {
      return 40 - cardPower * 0.75;
    }
    if (isFairy && hasDragonOnTable) {
      return 110;
    }
    if (wouldWinSoFar && !wasBombed) {
      return holdProb * 68 - cardPower * 0.35;
    }
    if (isBomb) return -12;
    return 25 - cardPower * 0.55;
  }

  const tricksNeeded = bid - tricksWon;

  // =========================================================================
  // STANCE 1: NEED TRICKS (tricksWon < bid)
  // =========================================================================
  if (tricksNeeded > 0) {
    const urgency = tricksNeeded / Math.max(1, remainingTricks);
    let score = 0;

    if (isLeading) {
      if (isBomb) {
        // Canceling a trick shrinks remaining tricks without giving us a win!
        return urgency >= 0.8 ? -85 : -35;
      }
      if (isFairy) {
        // Leading Fairy almost never wins (no opponent will play Dragon into Fairy)
        return -30;
      }
      if (isJesterLike) {
        // Leading Jester forfeits the trick; acceptable only if low urgency & wanting to keep winners
        return urgency >= 0.75 ? -40 : 8 - urgency * 20;
      }

      if (move.card.kind === 'special' && move.card.special === 'dragon') {
        const fairyOut = effectiveKnowledge ? effectiveKnowledge.unseenFairy : false;
        const fairyPenalty = fairyOut ? -16 : 0;
        score = (urgency >= 0.65 ? 88 : 66) + fairyPenalty;
      } else if (
        move.card.kind === 'wizard' ||
        (isShapeshifter && move.options?.shapeshifterAs === 'wizard')
      ) {
        const shapePenalty = isShapeshifter ? -8 : 0;
        const camillaAggro = persona.id === 'camilla' ? 10 : 0;
        score = (urgency >= 0.6 ? 84 : 62) + shapePenalty + camillaAggro;
      } else if (move.card.kind === 'number') {
        const isTrump = trumpSuit !== null && move.card.suit === trumpSuit;
        const isBoss = effectiveKnowledge
          ? move.card.rank > (effectiveKnowledge.highestUnseenBySuit[move.card.suit] ?? 0)
          : move.card.rank === 13;
        if (isTrump) {
          const trumpCount = hand.filter(
            (c) => c.kind === 'number' && c.suit === trumpSuit,
          ).length;
          // Camilla loves aggressive trump extraction; others cash top trumps when strong
          const camillaTrumpPull = persona.id === 'camilla' && trumpCount >= 2 ? 12 : 0;
          if (isBoss || move.card.rank >= 11) {
            score = 54 + move.card.rank * 1.8 + camillaTrumpPull;
          } else {
            score = 26 + move.card.rank * 1.4 + (urgency >= 0.7 ? 8 : 0);
          }
        } else {
          // Off-suit lead: cashing a boss off-suit early (before opponents go void!) is strong!
          const anyOppVoid = effectiveKnowledge
            ? Object.entries(effectiveKnowledge.voidSuits).some(
                ([pid, vs]) => pid !== playerId && vs.has(move.card.kind === 'number' ? move.card.suit : 'blue'),
              )
            : false;
          if (isBoss && !anyOppVoid) {
            score = (trumpSuit === null ? 74 : 64) - (isCasual ? 10 : 0);
          } else if (move.card.rank >= 11 && !anyOppVoid) {
            score = 40 + move.card.rank * 1.3;
          } else {
            // Weak off-suit probe lead (okay if low urgency and trying to shed duds)
            score = urgency >= 0.75 ? 10 : 28 - move.card.rank * 1.2;
          }
        }
      } else if (isCloud) {
        const isTrumpDecl = trumpSuit !== null && move.options?.declaredSuit === trumpSuit;
        // Winning with Cloud forces a bid ±1 change; good if urgency > 1 (behind) or flexible
        const cloudFit = urgency > 1 ? 14 : -4;
        score = (isTrumpDecl ? 58 : 34) + cloudFit;
      } else if (isJuggler) {
        const isTrumpDecl = trumpSuit !== null && move.options?.declaredSuit === trumpSuit;
        const felixBonus = persona.id === 'felix' ? 14 : 0;
        score = (isTrumpDecl ? 46 : 26) + felixBonus;
      }

      return score;
    }

    // Following in NEED TRICKS mode
    if (hasBombOnTable) {
      // Trick is already cancelled; preserve our winners and dump our weakest dud!
      return 60 - cardPower * 0.9 - (isJesterLike ? 6 : 0);
    }

    // Fairy slays Dragon!
    if (isFairy && hasDragonOnTable) {
      return 125 + (persona.id === 'felix' ? 10 : 0);
    }

    if (wasBombed) {
      // We are playing Bomb ourselves while needing tricks
      if (urgency >= 0.9) return -70;
      return -20 + computeSabotageBonus();
    }

    if (wouldWinSoFar) {
      // We take the lead of this trick! Win as CHEAPLY as possible while holding!
      const cheapnessWeight = isCasual ? 0.18 : 0.48;
      // Extra preference to win cleanly when last to act (holdProb === 1.0)
      const sureWinBonus = isLastToAct ? 26 : 0;
      const urgencyBonus = urgency * 18;
      // Preserve Shapeshifter slightly unless needed
      const shapePreserve = isShapeshifter ? -9 : 0;
      // Avoid wasting Wizard/Dragon early if a cheap trump or boss suffices
      const overkillPenalty =
        isLastToAct && cardPower >= 90 ? -14 : !isLastToAct && cardPower >= 90 && urgency < 0.5 ? -6 : 0;
      // Cloud adjustment consideration: if winning Cloud forces us off an exact achievable bid, slight caution
      const cloudAdj = isCloud ? (tricksNeeded > remainingTricks ? 15 : -5) : 0;

      score =
        45 +
        holdProb * (64 + urgencyBonus) +
        sureWinBonus -
        cardPower * cheapnessWeight +
        shapePreserve +
        overkillPenalty +
        cloudAdj;

      return score + computeSabotageBonus() * 0.3;
    }

    // Cannot win this trick -> shed least valuable junk while keeping winners & Jesters!
    // Preserve Wizards, Dragon, high trumps, and Shapeshifter!
    const preserveJester = isJesterLike && !isCasual ? -7 : 0;
    const preserveFairy = isFairy && effectiveKnowledge?.unseenDragon ? -12 : 0;
    const preserveSpecial = isShapeshifter ? -18 : isBomb ? -8 : 0;

    // If close to quota (tricksNeeded === 1 and several tricks left), shedding awkward mid-high non-winning cards is nice,
    // otherwise dump lowest worthless card first so we keep potential winners.
    if (!isCasual && tricksNeeded === 1 && remainingTricks >= 3 && cardPower < 48) {
      score = 22 - cardPower * 0.25 + preserveJester + preserveFairy + preserveSpecial;
    } else {
      score = 24 - cardPower * 0.72 + preserveJester + preserveFairy + preserveSpecial;
    }

    return score + computeSabotageBonus();
  }

  // =========================================================================
  // STANCE 2: QUOTA MET / OVER-TRICKED (tricksWon >= bid) — DUCK MODE!
  // =========================================================================
  if (isLeading) {
    // Forced to lead while ducking: prefer guaranteed losers!
    if (isFairy) {
      // Fairy loses even to Jesters! Ultimate safe duck lead!
      return 118;
    }
    if (isJesterLike) {
      return isShapeshifter ? 104 : 112;
    }
    if (isBomb) {
      // Bomb guarantees nobody gets a trick (saves exact bid when hand has no safe duck lead!)
      return 96 + (persona.id === 'felix' ? 8 : 0);
    }
    if (move.card.kind === 'number') {
      const isTrump = trumpSuit !== null && move.card.suit === trumpSuit;
      const highestUnseen = effectiveKnowledge
        ? effectiveKnowledge.highestUnseenBySuit[move.card.suit] ?? 0
        : 13;
      const unseenInSuit = effectiveKnowledge
        ? effectiveKnowledge.unseenCountBySuit[move.card.suit] ?? 4
        : 4;
      const hasHigherUnseen = highestUnseen > move.card.rank;

      // Avoid leading a suit where opponents are void (they might dump losers and force us to win!)
      let oppsVoidCount = 0;
      if (effectiveKnowledge) {
        for (const [pid, vs] of Object.entries(effectiveKnowledge.voidSuits)) {
          if (pid !== playerId && vs.has(move.card.suit)) oppsVoidCount += 1;
        }
      }

      if (!isTrump) {
        // Prefer low card in a suit where higher unseen cards exist and opponents aren't all void
        const safety = hasHigherUnseen && unseenInSuit > 0 ? 55 : -15;
        const voidPenalty = oppsVoidCount * 14;
        return 35 + safety - move.card.rank * 3.1 - voidPenalty;
      }
      // Leading trump while ducking is risky unless higher trumps remain unseen
      const trumpSafety = hasHigherUnseen ? 20 : -35;
      return 10 + trumpSafety - move.card.rank * 3.4;
    }
    if (isJuggler || isCloud) {
      const isTrumpDecl = trumpSuit !== null && move.options?.declaredSuit === trumpSuit;
      return isTrumpDecl ? -18 : 26;
    }
    // Leading Wizard or Dragon while ducking is catastrophic (only if forced!)
    return -95 - cardPower * 0.2;
  }

  // Following in DUCK MODE!
  if (hasBombOnTable) {
    // Trick is already cancelled — FREE opportunity to shed our MOST DANGEROUS card (even Dragon/Wizard/High Trump)!
    const dumpBonus = isCasual ? cardPower * 0.35 : cardPower * 0.95;
    return 115 + dumpBonus;
  }

  if (wasBombed) {
    // Playing Bomb ourselves cancels the trick (winnerId = null -> we do NOT over-trick!)
    // Great emergency rescue if we'd otherwise be forced to win, and decent sabotage!
    return 86 + computeSabotageBonus() + (persona.id === 'felix' ? 8 : 0);
  }

  if (!wouldWinSoFar) {
    // SAFE LOSING PLAY!
    // Golden rule of trick-taking ducking: shed the HIGHEST-DANGER losing card!
    // (Save Jesters/Fairy/low cards for future leads or tight spots!)
    let shedScore = 100;

    if (isCasual) {
      // Casual Luna still dumps a Wizard under an earlier Wizard, otherwise sheds moderately
      if (move.card.kind === 'wizard' && (hasWizardOnTable || hasDragonOnTable)) {
        shedScore += 75;
      } else {
        shedScore += cardPower * 0.35;
      }
    } else {
      shedScore += cardPower * 0.92;

      // Pro tactic #1: Dumping a spare Wizard safely under an earlier Wizard or Dragon!
      if (move.card.kind === 'wizard' && (hasWizardOnTable || hasDragonOnTable)) {
        shedScore += 28;
      }

      // Pro tactic #2: Dumping Dragon safely onto an already-played Fairy!
      if (move.card.kind === 'special' && move.card.special === 'dragon' && hasFairyOnTable) {
        shedScore += 32;
      }

      // Preserve Jesters, Fairy, and Shapeshifter(jester) when we have dangerous cards to shed instead!
      if (move.card.kind === 'jester') {
        shedScore -= 14;
      } else if (isFairy) {
        shedScore -= 18;
      } else if (isShapeshifter && move.options?.shapeshifterAs === 'jester') {
        // Shapeshifter is already safe later as Jester, don't waste it when we can dump a high trump/off-suit!
        shedScore -= 16;
      }

      // Cloud played as a loser lets the trick winner adjust bid ±1:
      // Bonus if winner is currently exact-bid (forces them OFF exact!), penalty if winner is behind
      if (isCloud && bidsRevealed && players && evalAfter.winnerId) {
        const wPlayer = players.find((p) => p.id === evalAfter.winnerId);
        if (wPlayer && wPlayer.bid !== null) {
          const afterDiff = Math.abs(wPlayer.bid - (wPlayer.tricksWon + 1));
          shedScore += afterDiff === 0 ? 12 : -8;
        }
      }
    }

    return shedScore + computeSabotageBonus();
  }

  // wouldWinSoFar === true while ducking!
  // If last to act: we are FORCED to win an unwanted trick!
  if (isLastToAct) {
    // Cloud rescue! If forced to take +1 over-trick, winning with Cloud lets us adjust bid +1!
    if (isCloud && tricksWon === bid) {
      return 62;
    }
    // Otherwise minimize damage: shed our most dangerous winning card if we must win anyway
    return -55 + cardPower * 0.2;
  }

  // Middle seat: currently winning, hope a later player overtakes us!
  // Prefer plays with LOWEST holdProbability (most likely to be beaten by remaining players).
  const overtakeProb = 1 - holdProb;
  const cloudRescue = isCloud && tricksWon === bid ? 22 : 0;
  return -45 + overtakeProb * 72 - cardPower * 0.25 + cloudRescue;
}

/**
 * Fast, tactical heuristic card-play selector (used directly by `luna` and as the
 * baseline/fallback for search-enabled personas).
 */
export function chooseHeuristicPlay(
  state: GameState,
  playerId: string,
  persona: AiPersonaProfile,
  rng: () => number,
  providedKnowledge?: TableKnowledge,
): PlayDecision {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`Player "${playerId}" not found in state`);
  }

  const knowledge = providedKnowledge ?? analyzeTableKnowledge(state, playerId);
  const candidates = getCandidateMoves(
    player.hand,
    state.currentTrick,
    state.config,
    state.trumpSuit,
    false,
  );

  if (candidates.length === 0) {
    throw new Error(`No legal moves available for player "${playerId}"`);
  }

  if (candidates.length === 1) {
    const only = candidates[0];
    return {
      move: only,
      thought: {
        playerId,
        phase: 'playing',
        summaryZh: `唯一合法出牌：${formatCardNameZh(only.card, only.options)}`,
        candidateScores: [{ label: formatCardNameZh(only.card, only.options), score: 0 }],
        timestamp: Date.now(),
      },
    };
  }

  const ctx: ScoreMoveContext = {
    playerId,
    hand: player.hand,
    currentTrick: state.currentTrick,
    trumpSuit: state.trumpSuit,
    config: state.config,
    playerCount: state.players.length,
    bid: player.bid ?? state.bidsSubmitted[playerId] ?? 0,
    tricksWon: player.tricksWon,
    persona,
    knowledge,
    players: state.players,
    bidsRevealed: state.bidsRevealed,
  };

  // Casual Luna adds tiny harmless noise so she feels organic rather than robotic
  const noiseScale = persona.difficulty === 'casual' ? 4.0 : 0.25;

  const scored = candidates.map((move) => {
    const baseScore = scoreCandidateMove(move, ctx);
    const score = baseScore + (rng() - 0.5) * noiseScale;
    return {
      move,
      score,
      label: formatCardNameZh(move.card, move.options),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const myBid = ctx.bid ?? 0;
  const stanceZh =
    player.tricksWon < myBid
      ? `尚需 ${myBid - player.tricksWon} 墩，积极争墩`
      : player.tricksWon === myBid
        ? '已达成预测墩数，转入精准避墩与安全垫牌'
        : '已超墩，极力避让后续赢墩';

  return {
    move: best.move,
    thought: {
      playerId,
      phase: 'playing',
      summaryZh: `${stanceZh}；选择打出 ${best.label}`,
      candidateScores: scored.slice(0, 4).map((x) => ({
        label: x.label,
        score: Number(x.score.toFixed(1)),
      })),
      timestamp: Date.now(),
    },
  };
}

/**
 * Chooses optimal +1 or -1 Cloud bid adjustment respecting `canDecrease` and `canIncrease`.
 */
export function chooseCloudAdjustment(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
): { delta: 1 | -1; thought: AiThoughtTrace } {
  const pending = visibleState.pendingCloudAdjust;
  if (!pending) {
    throw new Error('chooseCloudAdjustment called without pendingCloudAdjust');
  }

  if (!pending.canDecrease) {
    return {
      delta: 1,
      thought: {
        playerId,
        phase: 'cloud',
        summaryZh: '当前预测为 0 墩，云朵效果只能调整为 +1',
        candidateScores: [{ label: '+1', score: 1 }],
        timestamp: Date.now(),
      },
    };
  }
  if (!pending.canIncrease) {
    return {
      delta: -1,
      thought: {
        playerId,
        phase: 'cloud',
        summaryZh: '当前预测已达本轮上限，云朵效果只能调整为 -1',
        candidateScores: [{ label: '-1', score: 1 }],
        timestamp: Date.now(),
      },
    };
  }

  const player = visibleState.players.find((p) => p.id === playerId);
  const tricksWon = player?.tricksWon ?? 0;
  const remainingHand = player?.hand ?? [];
  const knowledge = analyzeTableKnowledge(visibleState, playerId);
  const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? remainingHand.length;
  const playerCount = visibleState.players.length;

  // Estimate expected additional tricks from remaining hand
  let expectedRemaining = 0;
  for (const card of remainingHand) {
    expectedRemaining += estimateCardWinProbability(
      card,
      remainingHand,
      visibleState.trumpSuit,
      playerCount,
      Math.max(1, remainingHand.length),
      0,
      knowledge,
    );
  }

  const projectedTotal = tricksWon + expectedRemaining;
  const bidMinus = pending.currentBid - 1;
  const bidPlus = pending.currentBid + 1;

  // Exact evaluation if round has no cards left; otherwise smooth expected score over projected total
  let scoreMinus: number;
  let scorePlus: number;

  if (remainingHand.length === 0) {
    scoreMinus = calculateRoundDelta(bidMinus, tricksWon).delta;
    scorePlus = calculateRoundDelta(bidPlus, tricksWon).delta;
  } else {
    // Evaluate Gaussian/triangular spread around projectedTotal
    const evalCandidate = (targetBid: number): number => {
      if (targetBid < tricksWon) {
        // Already guaranteed busted below tricksWon!
        return -10 * (projectedTotal - targetBid);
      }
      const dist = Math.abs(projectedTotal - targetBid);
      const hitApprox = Math.max(0, 1 - dist * 0.65);
      return (
        hitApprox * (20 + 10 * targetBid) -
        (1 - hitApprox) * 10 * Math.max(0.7, dist) +
        persona.biddingBias * (targetBid - pending.currentBid) * 3
      );
    };
    scoreMinus = evalCandidate(bidMinus);
    scorePlus = evalCandidate(bidPlus);
  }

  void cardsDealt;
  const delta: 1 | -1 = scorePlus >= scoreMinus ? 1 : -1;
  const chosenBid = pending.currentBid + delta;

  return {
    delta,
    thought: {
      playerId,
      phase: 'cloud',
      summaryZh: `已赢 ${tricksWon} 墩、剩余预估 ${expectedRemaining.toFixed(1)} 墩（总计约 ${projectedTotal.toFixed(1)} 墩），云朵将预测调为 ${chosenBid} 墩（${delta > 0 ? '+1' : '-1'}）`,
      candidateScores: [
        { label: `调整为 ${bidPlus} (+1)`, score: Number(scorePlus.toFixed(1)) },
        { label: `调整为 ${bidMinus} (-1)`, score: Number(scoreMinus.toFixed(1)) },
      ],
      timestamp: Date.now(),
    },
  };
}

/**
 * Chooses the optimal card to pass to the left neighbor during `juggler_pass`.
 * Passes away unwanted winners when ducking (bonus for sabotaging a quota-met left neighbor!),
 * or passes weak deadwood when still needing tricks.
 */
export function chooseJugglerPassCard(
  visibleState: GameState,
  playerId: string,
  persona: AiPersonaProfile,
): { cardId: string; thought: AiThoughtTrace } {
  const playerIdx = visibleState.players.findIndex((p) => p.id === playerId);
  const player = visibleState.players[playerIdx];
  if (!player || player.hand.length === 0) {
    throw new Error(`Player "${playerId}" has no cards for Juggler pass`);
  }

  if (player.hand.length === 1) {
    const only = player.hand[0];
    return {
      cardId: only.id,
      thought: {
        playerId,
        phase: 'juggler',
        summaryZh: `仅剩 1 张手牌，传出 ${formatCardNameZh(only)}`,
        timestamp: Date.now(),
      },
    };
  }

  const knowledge = analyzeTableKnowledge(visibleState, playerId);
  const myBid = player.bid ?? visibleState.bidsSubmitted[playerId] ?? 0;
  const tricksNeeded = myBid - player.tricksWon;
  const remaining = player.hand.length;
  const leftNeighbor = visibleState.players[(playerIdx + 1) % visibleState.players.length];
  const neighborBidKnown = visibleState.bidsRevealed && leftNeighbor.bid !== null;
  const neighborNeed = neighborBidKnown ? (leftNeighbor.bid! - leftNeighbor.tricksWon) : null;

  // Estimate our current remaining expected tricks from hand
  const cardProbs = player.hand.map((c) => ({
    card: c,
    prob: estimateCardWinProbability(
      c,
      player.hand,
      visibleState.trumpSuit,
      visibleState.players.length,
      remaining,
      0,
      knowledge,
    ),
    power: getCardDangerPower(c, visibleState.trumpSuit, knowledge),
  }));

  const totalExpected = cardProbs.reduce((s, x) => s + x.prob, 0);
  // Compare how many tricks we have vs how many we still need
  const surplus = totalExpected - tricksNeeded;

  const scored = cardProbs.map(({ card, prob, power }) => {
    let passScore = 0;

    if (tricksNeeded <= 0) {
      // Ducking: pass away our MOST DANGEROUS trick-winner (Wizard/Dragon/high trump)!
      passScore = power * 1.15 + prob * 50;
      if (card.kind === 'jester' || (card.kind === 'special' && card.special === 'fairy')) {
        passScore -= 40; // Keep safe duck cards!
      }
    } else if (surplus > 0.65) {
      // Too many winners for our remaining quota: shed an excess winner or mid-high card
      passScore = power * 0.75 + prob * 35;
    } else {
      // Still need tricks (or tightly matched): pass away our weakest useless card!
      passScore = 100 - power * 1.05 - prob * 45;
      // Keep Jester slightly less than high winners, keep Fairy if Dragon unseen
      if (card.kind === 'special' && card.special === 'fairy' && knowledge.unseenDragon) {
        passScore -= 25;
      }
    }

    // Sabotage left neighbor!
    if (neighborNeed !== null && persona.sabotageWeight > 0) {
      const w = persona.sabotageWeight;
      if (neighborNeed <= 0) {
        // Left neighbor is ducking -> handing them a high winner / Wizard is a poison pill!
        passScore += power * 0.42 * w;
      } else {
        // Left neighbor needs tricks -> handing them a weak dud or Jester hurts them!
        passScore += (100 - power) * 0.25 * w;
      }
    }

    return {
      card,
      score: Number(passScore.toFixed(1)),
      label: formatCardNameZh(card),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];

  const reasonZh =
    tricksNeeded <= 0
      ? `已达预测墩数，借杂耍者将高危牌 ${best.label} 传给左手边玩家`
      : `仍需 ${tricksNeeded} 墩，借杂耍者传出较弱手牌 ${best.label} 以保留赢墩战力`;

  return {
    cardId: best.card.id,
    thought: {
      playerId,
      phase: 'juggler',
      summaryZh: reasonZh,
      candidateScores: scored.slice(0, 4).map((x) => ({ label: x.label, score: x.score })),
      timestamp: Date.now(),
    },
  };
}

// ============================================================================
// Ultra-Fast Lightweight Round Simulator (used by MC Bidding & ISMCTS)
// ============================================================================

export interface FastSimResult {
  tricksWon: Record<string, number>;
  finalBids: Record<string, number | null>;
  remainingExpected: Record<string, number>;
}

/**
 * Ultra-fast O(N) expected remaining tricks estimate for rollout horizons & Cloud updates
 * (avoids repeated array allocations inside inner MC/ISMCTS loops).
 */
function fastExpectedRemainingTricks(
  hand: readonly Card[],
  trumpSuit: Suit | null,
  playerCount: number,
): number {
  const len = hand.length;
  if (len === 0) return 0;

  let blueCnt = 0;
  let greenCnt = 0;
  let redCnt = 0;
  let yellowCnt = 0;
  for (let i = 0; i < len; i += 1) {
    const c = hand[i];
    if (c.kind === 'number') {
      if (c.suit === 'blue') blueCnt += 1;
      else if (c.suit === 'green') greenCnt += 1;
      else if (c.suit === 'red') redCnt += 1;
      else yellowCnt += 1;
    }
  }

  const trumpCount =
    trumpSuit === 'blue'
      ? blueCnt
      : trumpSuit === 'green'
        ? greenCnt
        : trumpSuit === 'red'
          ? redCnt
          : trumpSuit === 'yellow'
            ? yellowCnt
            : 0;
  const inPlayFrac = Math.min(1, Math.max(0.08, (len * playerCount) / 60));
  const oppScale = Math.max(0.68, 1 - (playerCount - 3) * 0.08);
  let total = 0;

  for (let i = 0; i < len; i += 1) {
    const c = hand[i];
    if (c.kind === 'wizard') {
      total += 0.93;
    } else if (c.kind === 'jester') {
      total += 0.005;
    } else if (c.kind === 'special') {
      if (c.special === 'dragon') total += 0.95;
      else if (c.special === 'shapeshifter') total += 0.8;
      else if (c.special === 'cloud') total += trumpSuit !== null ? 0.56 : 0.4;
      else if (c.special === 'juggler') total += trumpSuit !== null ? 0.4 : 0.25;
      else if (c.special === 'fairy') total += 0.05;
    } else {
      const higherOut = (13 - c.rank) * inPlayFrac;
      if (trumpSuit !== null && c.suit === trumpSuit) {
        const lenBonus = trumpCount >= 3 ? 0.12 : trumpCount === 2 ? 0.03 : 0;
        total += Math.min(0.92, Math.max(0.06, Math.exp(-0.52 * higherOut) * 0.8 + lenBonus));
      } else if (trumpSuit === null) {
        total += Math.min(0.85, Math.max(0.01, Math.exp(-0.62 * higherOut) * 0.78 * oppScale));
      } else if (c.rank >= 10) {
        const ruffRisk = Math.min(0.62, 0.12 + 0.025 * len + (playerCount - 3) * 0.06);
        total += Math.min(0.72, Math.max(0.01, Math.exp(-0.66 * higherOut) * (1 - ruffRisk) * 0.82));
      } else {
        total += 0.02;
      }
    }
  }
  return total;
}

/**
 * Picks a fast, zero-allocation tactical play inside MC bidding & ISMCTS rollouts.
 * Computes exact trick-winning status in O(1) integer comparisons matching `evaluateTrick`.
 */
function pickFastRolloutMove(
  hand: readonly Card[],
  currentTrick: readonly PlayedCard[],
  trumpSuit: Suit | null,
  jesterThenWizardSetsSuit: boolean,
  playerCount: number,
  bid: number | null,
  tricksWon: number,
  isCamilla: boolean,
): CandidateMove {
  const handLen = hand.length;
  const trickLen = currentTrick.length;

  // Single pass over currentTrick to compute ledSuit & exact current winning state
  let ledSuit: Suit | null = null;
  let ledSuitLockedNull = false;
  let hasDragon = false;
  let hasFairy = false;
  let hasWizard = false;
  let hasBomb = false;
  let hasNonFairy = false;
  let bestTrumpVal = 0;
  let bestLedVal = 0;

  for (let i = 0; i < trickLen; i += 1) {
    const p = currentTrick[i];
    const c = p.card;
    if (c.kind === 'number') {
      hasNonFairy = true;
      if (ledSuit === null && !ledSuitLockedNull) ledSuit = c.suit;
      if (trumpSuit !== null && c.suit === trumpSuit) {
        if (c.rank > bestTrumpVal) bestTrumpVal = c.rank;
      }
      if (ledSuit !== null && c.suit === ledSuit) {
        if (c.rank > bestLedVal) bestLedVal = c.rank;
      }
    } else if (c.kind === 'wizard') {
      hasNonFairy = true;
      hasWizard = true;
      if (ledSuit === null && (i === 0 || !jesterThenWizardSetsSuit)) {
        ledSuitLockedNull = true;
      }
    } else if (c.kind === 'jester') {
      hasNonFairy = true;
    } else {
      // special
      const sp = c.special;
      if (sp === 'dragon') {
        hasNonFairy = true;
        hasDragon = true;
        if (ledSuit === null && (i === 0 || !jesterThenWizardSetsSuit)) {
          ledSuitLockedNull = true;
        }
      } else if (sp === 'fairy') {
        hasFairy = true;
      } else if (sp === 'bomb') {
        hasNonFairy = true;
        hasBomb = true;
      } else if (sp === 'werewolf') {
        hasNonFairy = true;
      } else if (sp === 'shapeshifter') {
        hasNonFairy = true;
        if (p.options?.shapeshifterAs === 'wizard') {
          hasWizard = true;
          if (ledSuit === null && (i === 0 || !jesterThenWizardSetsSuit)) {
            ledSuitLockedNull = true;
          }
        }
      } else if (sp === 'juggler' || sp === 'cloud') {
        hasNonFairy = true;
        const decl = p.options?.declaredSuit ?? null;
        if (ledSuit === null && !ledSuitLockedNull && decl !== null) ledSuit = decl;
        const val = sp === 'cloud' ? 9.75 : 7.5;
        if (trumpSuit !== null && decl === trumpSuit) {
          if (val > bestTrumpVal) bestTrumpVal = val;
        }
        if (ledSuit !== null && decl === ledSuit) {
          if (val > bestLedVal) bestLedVal = val;
        }
      }
    }
  }

  // Check whether hand contains a number card matching `ledSuit`
  let mustFollowLed = false;
  if (ledSuit !== null) {
    for (let i = 0; i < handLen; i += 1) {
      const c = hand[i];
      if (c.kind === 'number' && c.suit === ledSuit) {
        mustFollowLed = true;
        break;
      }
    }
  }

  const isLeading = trickLen === 0;
  const isLast = trickLen === playerCount - 1;
  const playersAfter = playerCount - 1 - trickLen;
  const tricksNeeded = bid === null ? 1 : bid - tricksWon;
  const ducking = bid !== null && tricksNeeded <= 0;
  const naturalMode = bid === null;
  const urgency = bid !== null && tricksNeeded > 0 ? tricksNeeded / Math.max(1, handLen) : 0.5;

  // Off-suit fallback for Juggler/Cloud when ducking
  let dumpSuit: Suit = 'blue';
  if (dumpSuit === trumpSuit || dumpSuit === ledSuit) dumpSuit = 'green';
  if (dumpSuit === trumpSuit || dumpSuit === ledSuit) dumpSuit = 'red';
  if (dumpSuit === trumpSuit || dumpSuit === ledSuit) dumpSuit = 'yellow';

  let bestCard = hand[0];
  let bestOpts: CardPlayOptions | undefined;
  let bestScore = -1e9;

  const evalSingleOption = (card: Card, options: CardPlayOptions | undefined) => {
    let power = 10;
    let wouldWin = false;
    let cardBombs = false;
    let isFairy = false;
    let isJesterLike = false;
    let isCloud = false;
    let isShape = false;

    if (card.kind === 'number') {
      const isTr = trumpSuit !== null && card.suit === trumpSuit;
      power = isTr ? 46 + card.rank * 2.9 : trumpSuit === null ? card.rank * 3.8 : card.rank * 2.4;
      if (!hasBomb && !hasDragon && !hasWizard) {
        if (isTr) {
          wouldWin = card.rank > bestTrumpVal;
        } else if (bestTrumpVal === 0 && (ledSuit === null || card.suit === ledSuit)) {
          wouldWin = card.rank > bestLedVal;
        }
      }
    } else if (card.kind === 'wizard') {
      power = 92;
      wouldWin = !hasBomb && !hasDragon && !hasWizard;
    } else if (card.kind === 'jester') {
      power = 4;
      isJesterLike = true;
      wouldWin = !hasBomb && !hasDragon && !hasWizard && bestTrumpVal === 0 && bestLedVal === 0 && !hasNonFairy;
    } else {
      const sp = card.special;
      if (sp === 'dragon') {
        power = 100;
        wouldWin = !hasBomb && !hasFairy;
      } else if (sp === 'fairy') {
        power = 3;
        isFairy = true;
        wouldWin = !hasBomb && hasDragon;
      } else if (sp === 'bomb') {
        power = 18;
        cardBombs = true;
        wouldWin = false;
      } else if (sp === 'werewolf') {
        power = 4;
        isJesterLike = true;
        wouldWin = !hasBomb && !hasDragon && !hasWizard && bestTrumpVal === 0 && bestLedVal === 0 && !hasNonFairy;
      } else if (sp === 'shapeshifter') {
        isShape = true;
        if (options?.shapeshifterAs === 'wizard') {
          power = 90;
          wouldWin = !hasBomb && !hasDragon && !hasWizard;
        } else {
          power = 12;
          isJesterLike = true;
          wouldWin = !hasBomb && !hasDragon && !hasWizard && bestTrumpVal === 0 && bestLedVal === 0 && !hasNonFairy;
        }
      } else {
        // juggler (7.5) or cloud (9.75)
        isCloud = sp === 'cloud';
        const val = isCloud ? 9.75 : 7.5;
        const decl = options?.declaredSuit ?? 'blue';
        const isTr = trumpSuit !== null && decl === trumpSuit;
        power = isCloud ? (trumpSuit !== null ? 60 : 42) : (trumpSuit !== null ? 46 : 30);
        if (!hasBomb && !hasDragon && !hasWizard) {
          if (isTr) {
            wouldWin = val > bestTrumpVal;
          } else if (bestTrumpVal === 0 && (ledSuit === null || decl === ledSuit)) {
            wouldWin = val > bestLedVal;
          }
        }
      }
    }

    let score = 0;

    if (naturalMode) {
      if (isLeading) {
        if (cardBombs) score = -15;
        else if (isFairy) score = -12;
        else if (isJesterLike) score = 2;
        else if (card.kind === 'special' && card.special === 'dragon') score = 72;
        else if (card.kind === 'wizard' || (isShape && options?.shapeshifterAs === 'wizard')) score = 66;
        else if (card.kind === 'number') {
          const isTr = trumpSuit !== null && card.suit === trumpSuit;
          score = isTr ? 38 + card.rank * 2.1 : card.rank >= 11 ? 30 + card.rank * 2.0 : 12 - card.rank * 0.4;
        } else {
          score = options?.declaredSuit === trumpSuit ? 48 : 22;
        }
      } else if (hasBomb) {
        score = 40 - power * 0.75;
      } else if (isFairy && hasDragon) {
        score = 110;
      } else if (wouldWin && !cardBombs) {
        const approxHold = isLast ? 1.0 : Math.min(0.95, 0.28 + power * 0.0068 - playersAfter * 0.08);
        score = approxHold * 68 - power * 0.35;
      } else if (cardBombs) {
        score = -12;
      } else {
        score = 25 - power * 0.55;
      }
    } else if (!ducking) {
      // NEED TRICKS
      if (isLeading) {
        if (cardBombs) score = urgency >= 0.8 ? -85 : -35;
        else if (isFairy) score = -30;
        else if (isJesterLike) score = urgency >= 0.75 ? -40 : 8 - urgency * 20;
        else if (card.kind === 'special' && card.special === 'dragon') score = urgency >= 0.65 ? 86 : 64;
        else if (card.kind === 'wizard' || (isShape && options?.shapeshifterAs === 'wizard')) {
          score = (urgency >= 0.6 ? 84 : 62) + (isShape ? -8 : 0) + (isCamilla ? 8 : 0);
        } else if (card.kind === 'number') {
          const isTr = trumpSuit !== null && card.suit === trumpSuit;
          if (isTr) score = (card.rank >= 11 ? 54 : 28) + card.rank * 1.6 + (isCamilla ? 6 : 0);
          else score = card.rank === 13 ? (trumpSuit === null ? 72 : 60) : card.rank >= 11 ? 40 + card.rank : urgency >= 0.75 ? 10 : 26 - card.rank;
        } else {
          const isTr = trumpSuit !== null && options?.declaredSuit === trumpSuit;
          score = isTr ? (isCloud ? 56 : 46) : 28;
        }
      } else if (hasBomb) {
        score = 60 - power * 0.9;
      } else if (isFairy && hasDragon) {
        score = 125;
      } else if (cardBombs) {
        score = urgency >= 0.9 ? -70 : -20;
      } else if (wouldWin) {
        const approxHold = isLast ? 1.0 : Math.min(0.95, 0.28 + power * 0.0068 - playersAfter * 0.08);
        score = 45 + approxHold * (64 + urgency * 18) + (isLast ? 24 : 0) - power * 0.45 - (isShape ? 8 : 0);
      } else {
        score = 24 - power * 0.72 - (isJesterLike ? 6 : 0) - (isShape ? 16 : 0);
      }
    } else {
      // DUCK MODE (tricksWon >= bid)
      if (isLeading) {
        if (isFairy) score = 118;
        else if (isJesterLike) score = isShape ? 104 : 112;
        else if (cardBombs) score = 96;
        else if (card.kind === 'number') {
          const isTr = trumpSuit !== null && card.suit === trumpSuit;
          score = isTr ? 22 - card.rank * 3.4 : 78 - card.rank * 3.1;
        } else if (card.kind === 'special' && (card.special === 'juggler' || card.special === 'cloud')) {
          score = options?.declaredSuit === trumpSuit ? -18 : 26;
        } else {
          score = -95 - power * 0.2;
        }
      } else if (hasBomb) {
        score = 115 + power * 0.95;
      } else if (cardBombs) {
        score = 86;
      } else if (!wouldWin) {
        score = 100 + power * 0.9;
        if (card.kind === 'wizard' && (hasWizard || hasDragon)) score += 26;
        if (card.kind === 'special' && card.special === 'dragon' && hasFairy) score += 30;
        if (card.kind === 'jester') score -= 14;
        else if (isFairy) score -= 18;
        else if (isShape && options?.shapeshifterAs === 'jester') score -= 16;
      } else if (isLast) {
        score = isCloud && tricksWon === bid ? 62 : -55 + power * 0.2;
      } else {
        const approxHold = Math.min(0.95, 0.25 + power * 0.0068 - playersAfter * 0.08);
        score = -45 + (1 - approxHold) * 72 - power * 0.25;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestCard = card;
      bestOpts = options;
    }
  };

  for (let i = 0; i < handLen; i += 1) {
    const card = hand[i];
    if (mustFollowLed && card.kind === 'number' && card.suit !== ledSuit) {
      continue;
    }
    if (card.kind === 'special') {
      if (card.special === 'shapeshifter') {
        evalSingleOption(card, { shapeshifterAs: 'wizard' });
        evalSingleOption(card, { shapeshifterAs: 'jester' });
        continue;
      }
      if (card.special === 'juggler' || card.special === 'cloud') {
        if (trumpSuit !== null) {
          evalSingleOption(card, { declaredSuit: trumpSuit });
        }
        if (ledSuit !== null && ledSuit !== trumpSuit) {
          evalSingleOption(card, { declaredSuit: ledSuit });
        }
        if (dumpSuit !== trumpSuit && dumpSuit !== ledSuit) {
          evalSingleOption(card, { declaredSuit: dumpSuit });
        }
        continue;
      }
    }
    evalSingleOption(card, undefined);
  }

  return bestOpts ? { card: bestCard, options: bestOpts } : { card: bestCard };
}

/**
 * Ultra-fast, side-effect-free simulation of the remainder of a round starting from
 * determinized hands, current trick, and optional forced first move for `actorId`.
 * Respects all official rules & all 7 25th Anniversary Special Cards (including Cloud & Juggler).
 */
export function simulateFastRound(params: {
  playerIds: readonly string[];
  hands: Record<string, Card[]>;
  bids: Record<string, number | null>;
  tricksWon: Record<string, number>;
  currentTrick: readonly PlayedCard[];
  currentTurnIndex: number;
  trumpSuit: Suit | null;
  config: GameConfig;
  cardsDealt: number;
  rolloutPersona: AiPersonaProfile;
  forcedFirstMove?: { playerId: string; move: CandidateMove };
  maxTricksHorizon?: number;
}): FastSimResult {
  const {
    playerIds,
    trumpSuit,
    config,
    cardsDealt,
    rolloutPersona,
    forcedFirstMove,
    maxTricksHorizon,
  } = params;

  const n = playerIds.length;
  // Shallow-clone hands, bids, tricksWon
  const simHands: Card[][] = playerIds.map((id) => [...(params.hands[id] ?? [])]);
  const simBids: Array<number | null> = playerIds.map((id) => params.bids[id] ?? null);
  const simTricks: number[] = playerIds.map((id) => params.tricksWon[id] ?? 0);
  const idToIdx = new Map<string, number>();
  for (let i = 0; i < n; i += 1) idToIdx.set(playerIds[i], i);

  let trick: PlayedCard[] = [...params.currentTrick];
  let turnIdx = params.currentTurnIndex;
  let usedForced = false;
  let tricksSimulated = 0;
  const horizon = maxTricksHorizon ?? 99;

  while (tricksSimulated < horizon) {
    // Check if round is complete (current player has no cards left and trick is empty)
    if (trick.length === 0 && simHands[turnIdx].length === 0) {
      break;
    }

    // Complete current trick
    while (trick.length < n) {
      const pid = playerIds[turnIdx];
      const hand = simHands[turnIdx];
      if (hand.length === 0) break;

      let chosen: CandidateMove;
      if (!usedForced && forcedFirstMove && forcedFirstMove.playerId === pid) {
        chosen = forcedFirstMove.move;
        usedForced = true;
      } else {
        chosen = pickFastRolloutMove(
          hand,
          trick,
          trumpSuit,
          config.jesterThenWizardSetsSuit,
          n,
          simBids[turnIdx],
          simTricks[turnIdx],
          rolloutPersona.id === 'camilla',
        );
      }

      // Remove played card from hand
      const removeIdx = hand.findIndex((c) => c.id === chosen.card.id);
      if (removeIdx !== -1) {
        hand.splice(removeIdx, 1);
      } else {
        hand.pop();
      }

      trick.push(
        chosen.options
          ? { playerId: pid, card: chosen.card, options: chosen.options }
          : { playerId: pid, card: chosen.card },
      );

      turnIdx = (turnIdx + 1) % n;
    }

    if (trick.length === 0) break;

    const evalRes = evaluateTrick(trick, trumpSuit, config.jesterThenWizardSetsSuit);
    if (evalRes.winnerId !== null) {
      const winIdx = idToIdx.get(evalRes.winnerId);
      if (winIdx !== undefined) {
        simTricks[winIdx] += 1;

        // Handle Cloud +1/-1 adjustment in simulation
        if (evalRes.triggeredCloud && simBids[winIdx] !== null) {
          const curBid = simBids[winIdx]!;
          const remExp = fastExpectedRemainingTricks(simHands[winIdx], trumpSuit, n);
          const proj = simTricks[winIdx] + remExp;
          if (curBid <= 0) {
            simBids[winIdx] = Math.min(cardsDealt, curBid + 1);
          } else if (curBid >= cardsDealt) {
            simBids[winIdx] = Math.max(0, curBid - 1);
          } else {
            simBids[winIdx] =
              Math.abs(proj - (curBid + 1)) <= Math.abs(proj - (curBid - 1))
                ? curBid + 1
                : curBid - 1;
          }
        }
      }
    }

    // Handle Juggler pass in simulation if hands remain non-empty
    if (evalRes.triggeredJuggler && simHands.every((h) => h.length > 0)) {
      const passed: Card[] = new Array<Card>(n);
      for (let i = 0; i < n; i += 1) {
        const h = simHands[i];
        const b = simBids[i];
        const need = b !== null ? b - simTricks[i] : 1;
        // Fast pass choice: pass highest power if ducking, lowest power if needing tricks
        let pickIdx = 0;
        let bestMetric = -Infinity;
        for (let j = 0; j < h.length; j += 1) {
          const pwr = getCardDangerPower(h[j], trumpSuit);
          const m = need <= 0 ? pwr : 100 - pwr;
          if (m > bestMetric) {
            bestMetric = m;
            pickIdx = j;
          }
        }
        passed[i] = h.splice(pickIdx, 1)[0];
      }
      for (let i = 0; i < n; i += 1) {
        simHands[i].push(passed[(i - 1 + n) % n]);
      }
    }

    const nextLeaderIdx = idToIdx.get(evalRes.nextLeaderId) ?? 0;
    turnIdx = nextLeaderIdx;
    trick = [];
    tricksSimulated += 1;
  }

  // Compute remaining expected tricks if stopped early by horizon
  const tricksWonOut: Record<string, number> = {};
  const finalBidsOut: Record<string, number | null> = {};
  const remainingExpectedOut: Record<string, number> = {};

  for (let i = 0; i < n; i += 1) {
    const pid = playerIds[i];
    tricksWonOut[pid] = simTricks[i];
    finalBidsOut[pid] = simBids[i];
    const remHand = simHands[i];
    if (remHand.length === 0) {
      remainingExpectedOut[pid] = 0;
    } else {
      remainingExpectedOut[pid] = fastExpectedRemainingTricks(remHand, trumpSuit, n);
    }
  }

  return {
    tricksWon: tricksWonOut,
    finalBids: finalBidsOut,
    remainingExpected: remainingExpectedOut,
  };
}
