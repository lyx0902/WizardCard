import {
  Card,
  GameState,
  SUITS,
  Suit,
  computeLedSuit,
  createDeck,
  isForesightRoundActive,
  shuffleDeck,
} from '../engine';

export interface TableKnowledge {
  seenCardIds: Set<string>;
  unseenCards: Card[];
  voidSuits: Record<string, Set<Suit>>;
  handSizes: Record<string, number>;
  knownOpponentCards: Record<string, Card[]>;
  unseenWizards: number;
  unseenJesters: number;
  unseenDragon: boolean;
  unseenFairy: boolean;
  unseenBomb: boolean;
  unseenShapeshifter: boolean;
  unseenJuggler: boolean;
  unseenCloud: boolean;
  unseenTrumps: Card[];
  highestUnseenBySuit: Record<Suit, number>;
  unseenCountBySuit: Record<Suit, number>;
  isForesight: boolean;
  hadJugglerPass: boolean;
  hasAnyVoid: boolean;
  constrainedSuits: Set<Suit>;
}

/**
 * Computes strictly fair card-tracking knowledge from `visibleState` for `playerId`:
 * - Tracks every card played in `roundTricks` and `currentTrick`, plus the face-up `trumpCard`
 *   and known hands (own hand in normal rounds, opponent hands in Foresight Round 1).
 * - Computes exact `unseenCards` from the canonical round deck.
 * - Infers guaranteed `voidSuits` for every player by scanning incremental led suits
 *   since the last Juggler card pass (since a Juggler pass can introduce a new suit).
 * - Tracks publicly known `werewolfSwappedCard` in the Werewolf holder's hand until played or passed.
 */
export function analyzeTableKnowledge(
  visibleState: GameState,
  playerId: string,
): TableKnowledge {
  const isForesight = isForesightRoundActive(visibleState);
  const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? 0;
  const fullDeck = createDeck(visibleState.config);

  const seenCardIds = new Set<string>();
  const playedCardIds = new Set<string>();

  // 1) Face-up talon trump card (not in any player's hand)
  if (visibleState.trumpCard) {
    seenCardIds.add(visibleState.trumpCard.id);
  }

  // 2) Cards played in completed tricks & current trick
  for (const trick of visibleState.roundTricks) {
    for (const play of trick.plays) {
      seenCardIds.add(play.card.id);
      playedCardIds.add(play.card.id);
    }
  }
  for (const play of visibleState.currentTrick) {
    seenCardIds.add(play.card.id);
    playedCardIds.add(play.card.id);
  }

  // 3) Visible hands (own hand in normal rounds; opponent hands in Foresight Round 1)
  for (const p of visibleState.players) {
    for (const card of p.hand) {
      seenCardIds.add(card.id);
    }
  }

  // 4) Exact hand sizes for every player (independent of hand masking)
  const completedTricks = visibleState.roundTricks.length;
  const playedInCurrent = new Set<string>(visibleState.currentTrick.map((p) => p.playerId));
  const handSizes: Record<string, number> = {};
  for (const p of visibleState.players) {
    const remaining = Math.max(
      0,
      cardsDealt - completedTricks - (playedInCurrent.has(p.id) ? 1 : 0),
    );
    handSizes[p.id] = remaining;
  }

  // 5) Infer guaranteed voidSuits (resetting whenever a Juggler pass occurred)
  const voidSuits: Record<string, Set<Suit>> = {};
  for (const p of visibleState.players) {
    voidSuits[p.id] = new Set<Suit>();
  }

  let hadJugglerPass = false;
  const jesterThenWizard = visibleState.config.jesterThenWizardSetsSuit;

  const scanTrickForVoids = (plays: GameState['currentTrick']) => {
    for (let i = 0; i < plays.length; i += 1) {
      const play = plays[i];
      const activeLedSuit =
        i === 0 ? null : computeLedSuit(plays.slice(0, i), jesterThenWizard);
      if (
        activeLedSuit !== null &&
        play.card.kind === 'number' &&
        play.card.suit !== activeLedSuit
      ) {
        voidSuits[play.playerId]?.add(activeLedSuit);
      }
    }
  };

  for (const trick of visibleState.roundTricks) {
    scanTrickForVoids(trick.plays);
    if (trick.triggeredJuggler) {
      hadJugglerPass = true;
      // After a Juggler pass, every player received 1 unknown card from the right neighbor,
      // so prior void deductions are no longer guaranteed.
      for (const p of visibleState.players) {
        voidSuits[p.id].clear();
      }
    }
  }
  scanTrickForVoids(visibleState.currentTrick);

  // 6) Publicly known opponent cards
  const knownOpponentCards: Record<string, Card[]> = {};
  for (const p of visibleState.players) {
    if (p.id === playerId) continue;
    knownOpponentCards[p.id] = [];
    if (isForesight && p.hand.length > 0) {
      knownOpponentCards[p.id] = [...p.hand];
    }
  }

  // In normal rounds before any Juggler pass, the face-up card swapped by Werewolf
  // is publicly known to sit in the Werewolf holder's hand until played.
  if (
    !isForesight &&
    !hadJugglerPass &&
    visibleState.werewolfHolderId &&
    visibleState.werewolfHolderId !== playerId &&
    visibleState.werewolfSwappedCard &&
    !playedCardIds.has(visibleState.werewolfSwappedCard.id) &&
    handSizes[visibleState.werewolfHolderId] > 0
  ) {
    const holderId = visibleState.werewolfHolderId;
    if (!seenCardIds.has(visibleState.werewolfSwappedCard.id)) {
      seenCardIds.add(visibleState.werewolfSwappedCard.id);
      knownOpponentCards[holderId].push(visibleState.werewolfSwappedCard);
    }
  }

  // 7) Compute unseen pool and rich summary counters
  const unseenCards: Card[] = [];
  let unseenWizards = 0;
  let unseenJesters = 0;
  let unseenDragon = false;
  let unseenFairy = false;
  let unseenBomb = false;
  let unseenShapeshifter = false;
  let unseenJuggler = false;
  let unseenCloud = false;
  const unseenTrumps: Card[] = [];
  const highestUnseenBySuit: Record<Suit, number> = {
    blue: 0,
    green: 0,
    red: 0,
    yellow: 0,
  };
  const unseenCountBySuit: Record<Suit, number> = {
    blue: 0,
    green: 0,
    red: 0,
    yellow: 0,
  };

  const countUnseenCard = (card: Card) => {
    switch (card.kind) {
      case 'wizard':
        unseenWizards += 1;
        break;
      case 'jester':
        unseenJesters += 1;
        break;
      case 'special':
        if (card.special === 'dragon') unseenDragon = true;
        else if (card.special === 'fairy') unseenFairy = true;
        else if (card.special === 'bomb') unseenBomb = true;
        else if (card.special === 'shapeshifter') unseenShapeshifter = true;
        else if (card.special === 'juggler') unseenJuggler = true;
        else if (card.special === 'cloud') unseenCloud = true;
        break;
      case 'number':
        unseenCountBySuit[card.suit] += 1;
        if (card.rank > highestUnseenBySuit[card.suit]) {
          highestUnseenBySuit[card.suit] = card.rank;
        }
        if (visibleState.trumpSuit === card.suit) {
          unseenTrumps.push(card);
        }
        break;
    }
  };

  for (const card of fullDeck) {
    if (!seenCardIds.has(card.id)) {
      unseenCards.push(card);
      countUnseenCard(card);
    }
  }

  // Include publicly known opponent cards (e.g. swapped Werewolf card or Foresight opponent cards)
  // in threat counters so card-play logic knows those threats are still out against us.
  for (const oppId of Object.keys(knownOpponentCards)) {
    for (const card of knownOpponentCards[oppId]) {
      countUnseenCard(card);
    }
  }

  let hasAnyVoid = false;
  const constrainedSuits = new Set<Suit>();
  for (const p of visibleState.players) {
    if (p.id === playerId) continue;
    const vs = voidSuits[p.id];
    if (vs && vs.size > 0) {
      hasAnyVoid = true;
      for (const s of vs) constrainedSuits.add(s);
    }
  }

  return {
    seenCardIds,
    unseenCards,
    voidSuits,
    handSizes,
    knownOpponentCards,
    unseenWizards,
    unseenJesters,
    unseenDragon,
    unseenFairy,
    unseenBomb,
    unseenShapeshifter,
    unseenJuggler,
    unseenCloud,
    unseenTrumps,
    highestUnseenBySuit,
    unseenCountBySuit,
    isForesight,
    hadJugglerPass,
    hasAnyVoid,
    constrainedSuits,
  };
}

function isCardAllowedForPlayer(card: Card, voidSet: Set<Suit> | undefined): boolean {
  if (!voidSet || voidSet.size === 0) return true;
  if (card.kind !== 'number') return true;
  return !voidSet.has(card.suit);
}

/**
 * Samples a complete, legally consistent assignment of hands for all players:
 * - Preserves `playerId`'s known hand (normal rounds) or opponents' visible hands (Foresight Round 1).
 * - Matches every player's exact `handSizes[pid]`.
 * - Respects inferred `voidSuits` via constrained assignment + swap repair, with safe fallback.
 */
export function sampleDeterminizedHands(
  visibleState: GameState,
  playerId: string,
  knowledge: TableKnowledge,
  rng: () => number,
): Record<string, Card[]> {
  const result: Record<string, Card[]> = {};

  // Special case: Foresight Round 1 (opponents' hands are visible; playerId's 1 card is unseen)
  if (knowledge.isForesight) {
    for (const p of visibleState.players) {
      if (p.id !== playerId) {
        result[p.id] = [...p.hand];
      }
    }
    const selfNeed = knowledge.handSizes[playerId] ?? 0;
    if (selfNeed > 0 && knowledge.unseenCards.length >= selfNeed) {
      const shuffled = shuffleDeck(knowledge.unseenCards, rng);
      result[playerId] = shuffled.slice(0, selfNeed);
    } else {
      result[playerId] = [];
    }
    return result;
  }

  // Normal rounds: viewer keeps own exact hand
  const selfPlayer = visibleState.players.find((p) => p.id === playerId);
  result[playerId] = selfPlayer ? [...selfPlayer.hand] : [];

  const opponentIds: string[] = [];
  const remainingNeed: Record<string, number> = {};

  for (const p of visibleState.players) {
    if (p.id === playerId) continue;
    opponentIds.push(p.id);
    const known = knowledge.knownOpponentCards[p.id] ?? [];
    const targetSize = knowledge.handSizes[p.id] ?? 0;
    const preAssigned = known.slice(0, targetSize);
    result[p.id] = [...preAssigned];
    remainingNeed[p.id] = Math.max(0, targetSize - preAssigned.length);
  }

  const totalNeeded = opponentIds.reduce((acc, id) => acc + remainingNeed[id], 0);
  if (totalNeeded === 0) {
    return result;
  }

  // Fast path when no void constraints exist: partial Fisher-Yates for only `totalNeeded` draws!
  if (!knowledge.hasAnyVoid) {
    const pool = [...knowledge.unseenCards];
    const poolLen = pool.length;
    let drawn = 0;
    for (let o = 0; o < opponentIds.length; o += 1) {
      const oppId = opponentIds[o];
      const need = remainingNeed[oppId];
      const oppHand = result[oppId];
      for (let i = 0; i < need && drawn < poolLen; i += 1) {
        const swapIdx = drawn + Math.floor(rng() * (poolLen - drawn));
        const chosen = pool[swapIdx];
        pool[swapIdx] = pool[drawn];
        pool[drawn] = chosen;
        oppHand.push(chosen);
        drawn += 1;
      }
    }
    return result;
  }

  const pool = shuffleDeck(knowledge.unseenCards, rng);

  // Constrained greedy assignment:
  // Order opponents by most void constraints first so tightly-constrained hands pick first.
  const orderedOpps = [...opponentIds].sort((a, b) => {
    const voidDiff = (knowledge.voidSuits[b]?.size ?? 0) - (knowledge.voidSuits[a]?.size ?? 0);
    if (voidDiff !== 0) return voidDiff;
    return remainingNeed[b] - remainingNeed[a];
  });

  // Track which pool indices are still available
  const used = new Uint8Array(pool.length);
  const { constrainedSuits } = knowledge;

  for (const oppId of orderedOpps) {
    const vs = knowledge.voidSuits[oppId];
    let need = remainingNeed[oppId];
    if (need <= 0) continue;

    // First scan for allowed cards (preferring constrained suits this player CAN hold when pool is tight)
    const tightPool = pool.length - totalNeeded <= 4;
    if (tightPool && constrainedSuits.size > 0) {
      for (let i = 0; i < pool.length && need > 0; i += 1) {
        if (used[i]) continue;
        const card = pool[i];
        if (
          card.kind === 'number' &&
          constrainedSuits.has(card.suit) &&
          isCardAllowedForPlayer(card, vs)
        ) {
          used[i] = 1;
          result[oppId].push(card);
          need -= 1;
        }
      }
    }

    for (let i = 0; i < pool.length && need > 0; i += 1) {
      if (used[i]) continue;
      if (isCardAllowedForPlayer(pool[i], vs)) {
        used[i] = 1;
        result[oppId].push(pool[i]);
        need -= 1;
      }
    }
    remainingNeed[oppId] = need;
  }

  // Pass 2: if any opponent still needs cards because earlier opponents took all allowed cards,
  // try single-card swap repair with another opponent's assigned card.
  for (const oppId of orderedOpps) {
    const vs = knowledge.voidSuits[oppId];
    const knownCount = knowledge.knownOpponentCards[oppId]?.length ?? 0;
    while (remainingNeed[oppId] > 0) {
      // Find an unused card
      let freeIdx = -1;
      for (let i = 0; i < pool.length; i += 1) {
        if (!used[i]) {
          freeIdx = i;
          break;
        }
      }
      if (freeIdx === -1) break;
      const freeCard = pool[freeIdx];

      // Attempt swap with another opponent who CAN hold freeCard and holds a card oppId CAN hold
      let repaired = false;
      for (const otherId of orderedOpps) {
        if (otherId === oppId) continue;
        const otherVs = knowledge.voidSuits[otherId];
        if (!isCardAllowedForPlayer(freeCard, otherVs)) continue;
        const otherFixed = knowledge.knownOpponentCards[otherId]?.length ?? 0;
        const otherHand = result[otherId];
        for (let j = otherFixed; j < otherHand.length; j += 1) {
          if (isCardAllowedForPlayer(otherHand[j], vs)) {
            const swapped = otherHand[j];
            otherHand[j] = freeCard;
            result[oppId].push(swapped);
            used[freeIdx] = 1;
            remainingNeed[oppId] -= 1;
            repaired = true;
            break;
          }
        }
        if (repaired) break;
      }

      if (!repaired) {
        // Safe fallback: assign freeCard anyway so hand sizes remain strictly valid
        used[freeIdx] = 1;
        result[oppId].push(freeCard);
        remainingNeed[oppId] -= 1;
      }
      void knownCount;
    }
  }

  // Ensure every suit key exists for safety
  void SUITS;
  return result;
}
