import {
  Card,
  GameConfig,
  GameState,
  PlayedCard,
  SUIT_META,
  Suit,
} from './types';

export interface EffectiveNumericRank {
  suit: Suit;
  value: number;
}

export interface TrickEvaluation {
  winnerId: string | null;
  nextLeaderId: string;
  ledSuit: Suit | null;
  wasBombed: boolean;
  hadDragonFairyInversion: boolean;
  triggeredCloud: boolean;
  triggeredJuggler: boolean;
}

export function isEffectiveWizard(play: PlayedCard): boolean {
  return (
    play.card.kind === 'wizard' ||
    (play.card.kind === 'special' &&
      play.card.special === 'shapeshifter' &&
      play.options?.shapeshifterAs === 'wizard')
  );
}

export function isEffectiveJester(play: PlayedCard): boolean {
  return (
    play.card.kind === 'jester' ||
    (play.card.kind === 'special' &&
      play.card.special === 'shapeshifter' &&
      play.options?.shapeshifterAs === 'jester')
  );
}

export function cardRequiresPlayOption(card: Card): 'declaredSuit' | 'shapeshifterAs' | null {
  if (card.kind !== 'special') {
    return null;
  }
  if (card.special === 'juggler' || card.special === 'cloud') {
    return 'declaredSuit';
  }
  if (card.special === 'shapeshifter') {
    return 'shapeshifterAs';
  }
  return null;
}

/**
 * Computes the effective suit and numeric strength for number cards, Juggler (7.5),
 * and Cloud (9.75). Returns null for non-numeric cards.
 */
export function getEffectiveNumericRank(play: PlayedCard): EffectiveNumericRank | null {
  if (play.card.kind === 'number') {
    return { suit: play.card.suit, value: play.card.rank };
  }
  if (play.card.kind === 'special') {
    if (play.card.special === 'juggler' && play.options?.declaredSuit) {
      return { suit: play.options.declaredSuit, value: 7.5 };
    }
    if (play.card.special === 'cloud' && play.options?.declaredSuit) {
      return { suit: play.options.declaredSuit, value: 9.75 };
    }
  }
  return null;
}

/**
 * Determines the active led suit of a trick according to official AMIGO / BGA rules
 * and the `jesterThenWizardSetsSuit` table option.
 */
export function computeLedSuit(
  plays: readonly PlayedCard[],
  jesterThenWizardSetsSuit: boolean,
): Suit | null {
  for (let i = 0; i < plays.length; i += 1) {
    const play = plays[i];
    const { card } = play;

    if (card.kind === 'number') {
      return card.suit;
    }

    if (card.kind === 'special' && (card.special === 'juggler' || card.special === 'cloud')) {
      return play.options?.declaredSuit ?? null;
    }

    const isHighPowerLead =
      isEffectiveWizard(play) || (card.kind === 'special' && card.special === 'dragon');

    if (isHighPowerLead) {
      if (i === 0) {
        return null;
      }
      if (!jesterThenWizardSetsSuit) {
        return null;
      }
      continue;
    }

    // Jesters, Fairy, Bomb, Werewolf (in hand), and Jester-Shapeshifter do not set suit
    continue;
  }

  return null;
}

/**
 * Wizards, Jesters, and all 7 25th Anniversary Special cards can be played at any time
 * regardless of the led suit.
 */
export function isCardAlwaysPlayable(card: Card): boolean {
  return card.kind !== 'number';
}

/**
 * Returns the subset of cards from `hand` that may legally be played into `currentTrick`.
 */
export function getLegalCards(
  hand: readonly Card[],
  currentTrick: readonly PlayedCard[],
  config: GameConfig,
): Card[] {
  const ledSuit = computeLedSuit(currentTrick, config.jesterThenWizardSetsSuit);
  if (ledSuit === null) {
    return [...hand];
  }

  const hasLedSuitNumber = hand.some((c) => c.kind === 'number' && c.suit === ledSuit);
  if (!hasLedSuitNumber) {
    return [...hand];
  }

  return hand.filter(
    (c) => isCardAlwaysPlayable(c) || (c.kind === 'number' && c.suit === ledSuit),
  );
}

/**
 * Returns a localized Chinese explanation if `card` cannot legally be played, or null if legal.
 */
export function getIllegalCardReasonZh(
  card: Card,
  hand: readonly Card[],
  currentTrick: readonly PlayedCard[],
  config: GameConfig,
): string | null {
  if (!hand.some((c) => c.id === card.id)) {
    return '手牌中不存在这张牌';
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

  return `当前必须跟出领出花色（${SUIT_META[ledSuit].nameZh}），或打出巫师、小丑及特殊牌`;
}

/**
 * Evaluates a completed trick with full support for standard Wizard rules and
 * all 25th Anniversary Special Card interactions (Dragon/Fairy inversion, Bomb,
 * Juggler 7.5, Cloud 9.75, Shapeshifter).
 */
export function evaluateTrick(
  plays: readonly PlayedCard[],
  trumpSuit: Suit | null,
  jesterThenWizardSetsSuit: boolean,
): TrickEvaluation {
  if (plays.length === 0) {
    throw new Error('Cannot evaluate an empty trick');
  }

  const ledSuit = computeLedSuit(plays, jesterThenWizardSetsSuit);
  const wasBombed = plays.some((p) => p.card.kind === 'special' && p.card.special === 'bomb');
  const triggeredJuggler = plays.some(
    (p) => p.card.kind === 'special' && p.card.special === 'juggler',
  );
  const triggeredCloud =
    !wasBombed && plays.some((p) => p.card.kind === 'special' && p.card.special === 'cloud');

  let wouldBeWinnerId: string;
  let hadDragonFairyInversion = false;

  const dragonPlay = plays.find((p) => p.card.kind === 'special' && p.card.special === 'dragon');
  const fairyPlay = plays.find((p) => p.card.kind === 'special' && p.card.special === 'fairy');

  if (dragonPlay && fairyPlay) {
    hadDragonFairyInversion = true;
    wouldBeWinnerId = fairyPlay.playerId;
  } else if (dragonPlay) {
    wouldBeWinnerId = dragonPlay.playerId;
  } else {
    const firstWizard = plays.find(isEffectiveWizard);
    if (firstWizard) {
      wouldBeWinnerId = firstWizard.playerId;
    } else {
      let bestTrump: { playerId: string; value: number } | null = null;
      if (trumpSuit !== null) {
        for (const play of plays) {
          const eff = getEffectiveNumericRank(play);
          if (eff && eff.suit === trumpSuit) {
            if (!bestTrump || eff.value > bestTrump.value) {
              bestTrump = { playerId: play.playerId, value: eff.value };
            }
          }
        }
      }

      if (bestTrump) {
        wouldBeWinnerId = bestTrump.playerId;
      } else {
        let bestLed: { playerId: string; value: number } | null = null;
        if (ledSuit !== null) {
          for (const play of plays) {
            const eff = getEffectiveNumericRank(play);
            if (eff && eff.suit === ledSuit) {
              if (!bestLed || eff.value > bestLed.value) {
                bestLed = { playerId: play.playerId, value: eff.value };
              }
            }
          }
        }

        if (bestLed) {
          wouldBeWinnerId = bestLed.playerId;
        } else {
          // Only null/Jester/Fairy/Bomb/Werewolf cards were played.
          // Fairy is strictly the lowest card and loses to Jesters/Bomb/Werewolf.
          const firstNonFairy = plays.find(
            (p) => !(p.card.kind === 'special' && p.card.special === 'fairy'),
          );
          wouldBeWinnerId = (firstNonFairy ?? plays[0]).playerId;
        }
      }
    }
  }

  return {
    winnerId: wasBombed ? null : wouldBeWinnerId,
    nextLeaderId: wouldBeWinnerId,
    ledSuit,
    wasBombed,
    hadDragonFairyInversion,
    triggeredCloud,
    triggeredJuggler,
  };
}

/**
 * Returns the forbidden bid number for `playerId` under +/-1 or Canadian bidding rules,
 * or null if no bid is restricted.
 */
export function getForbiddenBid(state: GameState, playerId: string): number | null {
  const { evenBidRestriction, biddingVisibility } = state.config;
  if (evenBidRestriction === 'none' || biddingVisibility !== 'open') {
    return null;
  }

  if (state.biddingOrder.length === 0) {
    return null;
  }

  const lastBidderId = state.biddingOrder[state.biddingOrder.length - 1];
  if (playerId !== lastBidderId) {
    return null;
  }

  const earlierBidders = state.biddingOrder.slice(0, -1);
  let sumOfEarlierBids = 0;
  for (const pid of earlierBidders) {
    const bid = state.bidsSubmitted[pid];
    if (bid === undefined) {
      return null;
    }
    sumOfEarlierBids += bid;
  }

  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  const forbidden = cardsDealt - sumOfEarlierBids;
  if (forbidden < 0 || forbidden > cardsDealt) {
    return null;
  }

  if (evenBidRestriction === 'plusMinus1') {
    return forbidden;
  }

  // Official Canadian rule:
  // 1) 0 is ALWAYS legal.
  // 2) Only applies if the dealer is in strict sole 1st place (not tied).
  if (forbidden === 0) {
    return null;
  }

  const dealer = state.players.find((p) => p.id === playerId);
  if (!dealer) {
    return null;
  }

  const otherPlayers = state.players.filter((p) => p.id !== playerId);
  if (otherPlayers.length === 0) {
    return null;
  }

  const maxOtherScore = Math.max(...otherPlayers.map((p) => p.score));
  return dealer.score > maxOtherScore ? forbidden : null;
}

/**
 * Returns all legal bid integers in [0..cardsDealt] for `playerId`.
 */
export function getLegalBids(state: GameState, playerId: string): number[] {
  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  const forbidden = getForbiddenBid(state, playerId);
  const legal: number[] = [];
  for (let bid = 0; bid <= cardsDealt; bid += 1) {
    if (bid !== forbidden) {
      legal.push(bid);
    }
  }
  return legal;
}
