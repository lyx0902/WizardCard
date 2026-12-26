import {
  createDeck,
  createRng,
  formatCardNameZh,
  formatTrumpSuitZh,
  shuffleDeck,
  sortHand,
} from './deck';
import {
  cardRequiresPlayOption,
  computeLedSuit,
  evaluateTrick,
  getIllegalCardReasonZh,
  getLegalBids,
  getLegalCards,
} from './rules';
import { calculateRoundDelta, getSortedStandings } from './scoring';
import {
  AiPersonaId,
  BLIND_CARD_PLACEHOLDER_ID,
  Card,
  CardPlayOptions,
  GameAction,
  GameConfig,
  GameLogEntry,
  GamePhase,
  GameState,
  PendingCloudAdjust,
  PlayedCard,
  Player,
  RoundPlayerResult,
  RoundSummary,
  SeatSpec,
  SUITS,
  Suit,
  TrickRecord,
} from './types';
import { buildRoundSchedule } from './variants';

export interface CreateNewGameParams {
  config: GameConfig;
  humanName?: string;
  humanAvatarPath?: string;
  aiPlayers?: Array<{
    personaId: AiPersonaId;
    name: string;
    avatarPath: string;
    accentColor: string;
  }>;
  /**
   * Generalized multi-human + AI seat specification (length must equal config.playerCount).
   * When omitted, falls back to classic 1-human (seat 0) + aiPlayers (seats 1..N-1).
   */
  seats?: SeatSpec[];
  seed?: number;
}

function makeLogEntry(
  seq: number,
  roundNumber: number,
  type: GameLogEntry['type'],
  messageZh: string,
  opts?: { trickNumber?: number; playerId?: string; idSuffix?: string; timestamp?: number },
): GameLogEntry {
  const suffix = opts?.idSuffix ? `-${opts.idSuffix}` : '';
  return {
    id: `log-r${roundNumber}-n${seq}${suffix}`,
    roundNumber,
    trickNumber: opts?.trickNumber,
    type,
    messageZh,
    playerId: opts?.playerId,
    timestamp: opts?.timestamp ?? Date.now(),
  };
}

/**
 * Returns true if the current trump chooser is legally allowed to select `null` (No Trump).
 */
export function canChooseNoTrump(state: GameState): boolean {
  if (state.phase === 'werewolf_trump') {
    return true;
  }
  if (state.phase === 'dealer_trump') {
    return (
      state.config.dealerWizardAllowNoTrump ||
      (state.trumpCard?.kind === 'special' && state.trumpCard.special === 'werewolf')
    );
  }
  return false;
}

/**
 * Returns true when BGA Foresight Round 1 visibility rules are active
 * (Round 1 with 1 card dealt: players see opponents' cards but not their own).
 */
export function isForesightRoundActive(state: GameState): boolean {
  const cardsDealt = state.roundSchedule[state.roundIndex] ?? 0;
  return (
    state.config.foresightRound1 &&
    state.roundIndex === 0 &&
    cardsDealt === 1 &&
    state.phase !== 'lobby' &&
    state.phase !== 'round_summary' &&
    state.phase !== 'game_over'
  );
}

/**
 * Initializes a brand-new game, seats human at seat 0 and AI opponents at seats 1..N-1,
 * picks an initial dealer deterministically from seed, and deals Round 1 immediately.
 */
export function createNewGame(params: CreateNewGameParams): GameState {
  const { config, humanName, humanAvatarPath, aiPlayers, seats } = params;

  const now = Date.now();
  const seed =
    params.seed !== undefined
      ? params.seed >>> 0
      : ((now ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);

  const normalizedConfig: GameConfig = {
    ...config,
    enabledSpecialCards: [...config.enabledSpecialCards],
    customRounds: config.customRounds ? [...config.customRounds] : undefined,
  };

  let players: Player[];
  if (seats && seats.length > 0) {
    if (seats.length !== normalizedConfig.playerCount) {
      throw new Error(
        `Expected exactly ${normalizedConfig.playerCount} seats for a ${normalizedConfig.playerCount}-player game, got ${seats.length}`,
      );
    }
    players = seats.map((seat, idx) => ({
      id: seat.id,
      seatIndex: idx,
      name: seat.name.trim() || `玩家 ${idx + 1}`,
      isHuman: seat.isHuman,
      personaId: seat.personaId,
      avatarPath: seat.avatarPath,
      accentColor: seat.accentColor,
      hand: [],
      bid: null,
      tricksWon: 0,
      score: 0,
      streak: 0,
      totalExactBids: 0,
      totalBidsMade: 0,
    }));
  } else {
    const requiredAiCount = normalizedConfig.playerCount - 1;
    const roster = aiPlayers ?? [];
    if (roster.length < requiredAiCount) {
      throw new Error(
        `Expected at least ${requiredAiCount} AI players for a ${normalizedConfig.playerCount}-player game, got ${roster.length}`,
      );
    }

    const humanPlayer: Player = {
      id: 'human',
      seatIndex: 0,
      name: (humanName ?? '').trim() || '你',
      isHuman: true,
      avatarPath: humanAvatarPath ?? 'player',
      accentColor: '#eab308',
      hand: [],
      bid: null,
      tricksWon: 0,
      score: 0,
      streak: 0,
      totalExactBids: 0,
      totalBidsMade: 0,
    };

    const seatedAiPlayers: Player[] = roster.slice(0, requiredAiCount).map((ai, idx) => ({
      id: `ai-${idx + 1}-${ai.personaId}`,
      seatIndex: idx + 1,
      name: ai.name,
      isHuman: false,
      personaId: ai.personaId,
      avatarPath: ai.avatarPath,
      accentColor: ai.accentColor,
      hand: [],
      bid: null,
      tricksWon: 0,
      score: 0,
      streak: 0,
      totalExactBids: 0,
      totalBidsMade: 0,
    }));

    players = [humanPlayer, ...seatedAiPlayers];
  }
  const roundSchedule = buildRoundSchedule(normalizedConfig);

  const initRng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const initialDealerIndex = Math.floor(initRng() * players.length);

  const baseState: GameState = {
    gameId: `wiz-${seed.toString(36)}-${now.toString(36)}`,
    seed,
    config: normalizedConfig,
    phase: 'lobby',
    players,
    roundSchedule,
    roundIndex: 0,
    dealerIndex: initialDealerIndex,
    trumpCard: null,
    trumpSuit: null,
    trumpChosenByPlayerId: null,
    werewolfHolderId: null,
    werewolfSwappedCard: null,

    biddingOrder: [],
    currentBidderIndex: 0,
    bidsSubmitted: {},
    bidsRevealed: normalizedConfig.biddingVisibility === 'open',

    trickNumber: 1,
    currentLeaderIndex: 0,
    currentTurnIndex: 0,
    currentTrick: [],
    ledSuit: null,
    lastCompletedTrick: null,
    roundTricks: [],

    pendingCloudAdjust: null,
    pendingJugglerPass: null,
    postTrickNextPhase: null,
    postTrickNextLeaderId: null,

    roundHistory: [],
    actionLog: [],
    lastAiThought: {},
    chatBubble: {},
    startedAt: now,
    finishedAt: null,
  };

  return startRound(baseState, 0);
}

/**
 * Deals a fresh deck for `roundIndex`, handles Werewolf swap and trump determination,
 * sorts hands, and enters `werewolf_trump`, `dealer_trump`, or `bidding`.
 */
export function startRound(state: GameState, roundIndex: number): GameState {
  if (roundIndex < 0 || roundIndex >= state.roundSchedule.length) {
    throw new Error(
      `Invalid roundIndex ${roundIndex} for schedule length ${state.roundSchedule.length}`,
    );
  }

  const playerCount = state.players.length;
  const cardsDealt = state.roundSchedule[roundIndex];
  const roundNumber = roundIndex + 1;
  const now = Date.now();

  const rng = createRng((state.seed + roundIndex * 7919) >>> 0);
  const deck = createDeck(state.config);
  const shuffled = shuffleDeck(deck, rng);

  if (cardsDealt * playerCount > shuffled.length) {
    throw new Error(
      `Cannot deal ${cardsDealt} cards to ${playerCount} players from a ${shuffled.length}-card deck`,
    );
  }

  // Deal round-robin starting to the left of the dealer
  const hands: Card[][] = Array.from({ length: playerCount }, () => []);
  let cursor = 0;
  const firstSeat = (state.dealerIndex + 1) % playerCount;
  for (let c = 0; c < cardsDealt; c += 1) {
    for (let offset = 0; offset < playerCount; offset += 1) {
      const seat = (firstSeat + offset) % playerCount;
      hands[seat].push(shuffled[cursor]);
      cursor += 1;
    }
  }

  let trumpCard: Card | null = cursor < shuffled.length ? shuffled[cursor] : null;
  let trumpSuit: Suit | null = null;
  let werewolfHolderId: string | null = null;
  let werewolfSwappedCard: Card | null = null;
  let phase: GamePhase = 'bidding';

  const dealer = state.players[state.dealerIndex];
  const biddingOrder: string[] = Array.from(
    { length: playerCount },
    (_, offset) => state.players[(state.dealerIndex + 1 + offset) % playerCount].id,
  );

  const logs: GameLogEntry[] = [...state.actionLog];
  const pushLog = (
    type: GameLogEntry['type'],
    messageZh: string,
    opts?: { playerId?: string },
  ) => {
    logs.push(
      makeLogEntry(logs.length + 1, roundNumber, type, messageZh, {
        playerId: opts?.playerId,
        timestamp: now,
      }),
    );
  };

  pushLog(
    'round',
    `第 ${roundNumber} 轮开始：每人发 ${cardsDealt} 张牌，发牌人为 ${dealer.name}。`,
    { playerId: dealer.id },
  );

  // Check if any player was dealt the Werewolf
  const werewolfSeat = hands.findIndex((hand) =>
    hand.some((c) => c.kind === 'special' && c.special === 'werewolf'),
  );

  if (werewolfSeat !== -1) {
    const wwPlayer = state.players[werewolfSeat];
    if (trumpCard !== null) {
      const wwCardIdx = hands[werewolfSeat].findIndex(
        (c) => c.kind === 'special' && c.special === 'werewolf',
      );
      const wwCard = hands[werewolfSeat][wwCardIdx];
      const originalTrump = trumpCard;

      hands[werewolfSeat] = [
        ...hands[werewolfSeat].slice(0, wwCardIdx),
        originalTrump,
        ...hands[werewolfSeat].slice(wwCardIdx + 1),
      ];

      trumpCard = wwCard;
      werewolfHolderId = wwPlayer.id;
      werewolfSwappedCard = originalTrump;
      trumpSuit = null;
      phase = 'werewolf_trump';

      pushLog(
        'werewolf',
        `${wwPlayer.name} 抽到了狼人！将狼人与翻开的王牌（${formatCardNameZh(originalTrump)}）互换，由其指定本轮王牌。`,
        { playerId: wwPlayer.id },
      );
    } else {
      // No talon left on final round: Werewolf stays in hand and acts as a Jester; No Trump.
      trumpSuit = null;
      phase = 'bidding';
      pushLog(
        'trump',
        '所有牌均已发完，本轮无王牌花色（手牌中的狼人视同小丑）。',
      );
    }
  } else if (trumpCard === null) {
    trumpSuit = null;
    phase = 'bidding';
    pushLog('trump', '所有牌均已发完，本轮无王牌花色。');
  } else if (trumpCard.kind === 'number') {
    trumpSuit = trumpCard.suit;
    phase = 'bidding';
    pushLog(
      'trump',
      `翻开王牌：${formatCardNameZh(trumpCard)}，本轮王牌花色为 ${formatTrumpSuitZh(trumpSuit)}。`,
    );
  } else if (
    trumpCard.kind === 'jester' ||
    (trumpCard.kind === 'special' &&
      (trumpCard.special === 'fairy' || trumpCard.special === 'bomb'))
  ) {
    trumpSuit = null;
    phase = 'bidding';
    pushLog('trump', `翻开 ${formatCardNameZh(trumpCard)}，本轮无王牌花色。`);
  } else {
    // Wizard, Dragon, Juggler, Cloud, Shapeshifter, or turned-up Werewolf -> Dealer chooses trump
    trumpSuit = null;
    phase = 'dealer_trump';
    pushLog(
      'trump',
      `翻开 ${formatCardNameZh(trumpCard)}！由发牌人 ${dealer.name} 指定本轮王牌花色。`,
      { playerId: dealer.id },
    );
  }

  const nextPlayers: Player[] = state.players.map((p, idx) => ({
    ...p,
    hand: sortHand(hands[idx], trumpSuit),
    bid: null,
    tricksWon: 0,
  }));

  const firstLeaderIndex = (state.dealerIndex + 1) % playerCount;

  return {
    ...state,
    phase,
    players: nextPlayers,
    roundIndex,
    trumpCard,
    trumpSuit,
    trumpChosenByPlayerId: null,
    werewolfHolderId,
    werewolfSwappedCard,

    biddingOrder,
    currentBidderIndex: 0,
    bidsSubmitted: {},
    bidsRevealed: state.config.biddingVisibility === 'open',

    trickNumber: 1,
    currentLeaderIndex: firstLeaderIndex,
    currentTurnIndex: firstLeaderIndex,
    currentTrick: [],
    ledSuit: null,
    lastCompletedTrick: null,
    roundTricks: [],

    pendingCloudAdjust: null,
    pendingJugglerPass: null,
    postTrickNextPhase: null,
    postTrickNextLeaderId: null,

    actionLog: logs,
    lastAiThought: {},
    chatBubble: {},
  };
}

function finalizeRound(state: GameState): GameState {
  const roundNumber = state.roundIndex + 1;
  const cardsDealt = state.roundSchedule[state.roundIndex];
  const dealerId = state.players[state.dealerIndex].id;
  const now = Date.now();

  const results: RoundPlayerResult[] = [];
  const nextPlayers: Player[] = state.players.map((p) => {
    const finalBid = p.bid ?? state.bidsSubmitted[p.id] ?? 0;

    // Recover original pre-Cloud bid from this round's Cloud adjustment log entries
    let cloudNetDelta = 0;
    for (const entry of state.actionLog) {
      if (
        entry.roundNumber === roundNumber &&
        entry.playerId === p.id &&
        entry.type === 'special'
      ) {
        if (entry.id.includes('-cloud-plus1')) {
          cloudNetDelta += 1;
        } else if (entry.id.includes('-cloud-minus1')) {
          cloudNetDelta -= 1;
        }
      }
    }
    const originalBid = finalBid - cloudNetDelta;

    const { delta, hit } = calculateRoundDelta(finalBid, p.tricksWon);
    const cumulativeScore = p.score + delta;

    results.push({
      playerId: p.id,
      bid: finalBid,
      originalBid,
      tricksWon: p.tricksWon,
      delta,
      cumulativeScore,
      hit,
    });

    return {
      ...p,
      bid: finalBid,
      score: cumulativeScore,
      streak: hit ? p.streak + 1 : 0,
      totalExactBids: p.totalExactBids + (hit ? 1 : 0),
      totalBidsMade: p.totalBidsMade + 1,
    };
  });

  const summary: RoundSummary = {
    roundNumber,
    cardsDealt,
    dealerId,
    trumpSuit: state.trumpSuit,
    trumpCard: state.trumpCard,
    trumpChosenByPlayerId: state.trumpChosenByPlayerId,
    werewolfSwappedByPlayerId: state.werewolfHolderId,
    results,
  };

  const summaryText = results
    .map((r) => {
      const player = nextPlayers.find((p) => p.id === r.playerId)!;
      const sign = r.delta >= 0 ? `+${r.delta}` : `${r.delta}`;
      return `${player.name}(预测${r.bid}/赢${r.tricksWon} ${sign})`;
    })
    .join('，');

  const nextLog = [
    ...state.actionLog,
    makeLogEntry(
      state.actionLog.length + 1,
      roundNumber,
      'score',
      `第 ${roundNumber} 轮结算：${summaryText}`,
      { timestamp: now },
    ),
  ];

  return {
    ...state,
    phase: 'round_summary',
    players: nextPlayers,
    bidsRevealed: true,
    currentTrick: [],
    ledSuit: null,
    pendingCloudAdjust: null,
    pendingJugglerPass: null,
    postTrickNextPhase: null,
    postTrickNextLeaderId: null,
    roundHistory: [...state.roundHistory, summary],
    actionLog: nextLog,
  };
}

function advanceAfterTrickResolve(state: GameState): GameState {
  const allHandsEmpty = state.players.every((p) => p.hand.length === 0);
  if (state.postTrickNextPhase === 'round_summary' || allHandsEmpty) {
    return finalizeRound(state);
  }

  const nextLeaderIdx = state.players.findIndex((p) => p.id === state.postTrickNextLeaderId);
  if (nextLeaderIdx === -1) {
    throw new Error(
      `Invalid postTrickNextLeaderId "${String(state.postTrickNextLeaderId)}" when advancing trick`,
    );
  }

  return {
    ...state,
    phase: 'playing',
    trickNumber: state.trickNumber + 1,
    currentLeaderIndex: nextLeaderIdx,
    currentTurnIndex: nextLeaderIdx,
    currentTrick: [],
    ledSuit: null,
    pendingCloudAdjust: null,
    pendingJugglerPass: null,
    postTrickNextPhase: null,
    postTrickNextLeaderId: null,
  };
}

/**
 * Pure, immutable state reducer handling all Wizard gameplay transitions.
 * Validates legality strictly and throws descriptive errors on invalid actions.
 */
export function applyGameAction(state: GameState, action: GameAction): GameState {
  const roundNumber = state.roundIndex + 1;
  const now = Date.now();

  switch (action.type) {
    case 'CHOOSE_TRUMP': {
      if (state.phase !== 'werewolf_trump' && state.phase !== 'dealer_trump') {
        throw new Error(`CHOOSE_TRUMP is not valid in phase "${state.phase}"`);
      }

      const expectedPlayerId =
        state.phase === 'werewolf_trump'
          ? state.werewolfHolderId
          : state.players[state.dealerIndex].id;

      if (action.playerId !== expectedPlayerId) {
        throw new Error(
          `Only "${expectedPlayerId}" may choose trump in phase "${state.phase}", got "${action.playerId}"`,
        );
      }

      if (action.suit !== null && !SUITS.includes(action.suit)) {
        throw new Error(`Invalid trump suit "${String(action.suit)}"`);
      }

      if (action.suit === null && !canChooseNoTrump(state)) {
        throw new Error('Dealer must choose one of the four suits under current rules (No Trump is disabled)');
      }

      const chooser = state.players.find((p) => p.id === action.playerId)!;
      const nextPlayers = state.players.map((p) => ({
        ...p,
        hand: sortHand(p.hand, action.suit),
      }));

      const nextLog = [
        ...state.actionLog,
        makeLogEntry(
          state.actionLog.length + 1,
          roundNumber,
          'trump',
          `${chooser.name} 指定本轮王牌为：${formatTrumpSuitZh(action.suit)}。`,
          { playerId: chooser.id, timestamp: now },
        ),
      ];

      return {
        ...state,
        phase: 'bidding',
        players: nextPlayers,
        trumpSuit: action.suit,
        trumpChosenByPlayerId: action.playerId,
        actionLog: nextLog,
      };
    }

    case 'SUBMIT_BID': {
      if (state.phase !== 'bidding') {
        throw new Error(`SUBMIT_BID is not valid in phase "${state.phase}"`);
      }

      if (!Number.isInteger(action.bid)) {
        throw new Error(`Bid must be an integer, got ${action.bid}`);
      }

      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) {
        throw new Error(`Unknown player "${action.playerId}"`);
      }

      if (action.playerId in state.bidsSubmitted) {
        throw new Error(`Player "${action.playerId}" has already submitted a bid this round`);
      }

      const isOpen = state.config.biddingVisibility === 'open';

      if (isOpen) {
        const expectedBidderId = state.biddingOrder[state.currentBidderIndex];
        if (action.playerId !== expectedBidderId) {
          throw new Error(
            `Out-of-turn bid: expected "${expectedBidderId}", got "${action.playerId}"`,
          );
        }
      }

      const legalBids = getLegalBids(state, action.playerId);
      if (!legalBids.includes(action.bid)) {
        throw new Error(
          `Illegal bid ${action.bid} for player "${action.playerId}". Legal bids: [${legalBids.join(', ')}]`,
        );
      }

      const nextBidsSubmitted: Record<string, number> = {
        ...state.bidsSubmitted,
        [action.playerId]: action.bid,
      };
      const allBidsIn = Object.keys(nextBidsSubmitted).length === state.players.length;
      const logs: GameLogEntry[] = [...state.actionLog];

      if (isOpen) {
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'bid',
            `${player.name} 预测赢 ${action.bid} 墩。`,
            { playerId: player.id, timestamp: now },
          ),
        );

        const nextPlayers = state.players.map((p) =>
          p.id === action.playerId ? { ...p, bid: action.bid } : p,
        );

        if (allBidsIn) {
          const firstLeaderIndex = (state.dealerIndex + 1) % state.players.length;
          return {
            ...state,
            phase: 'playing',
            players: nextPlayers,
            bidsSubmitted: nextBidsSubmitted,
            currentBidderIndex: state.players.length,
            trickNumber: 1,
            currentLeaderIndex: firstLeaderIndex,
            currentTurnIndex: firstLeaderIndex,
            actionLog: logs,
          };
        }

        return {
          ...state,
          players: nextPlayers,
          bidsSubmitted: nextBidsSubmitted,
          currentBidderIndex: state.currentBidderIndex + 1,
          actionLog: logs,
        };
      }

      // Hidden or Secret simultaneous bidding
      logs.push(
        makeLogEntry(
          logs.length + 1,
          roundNumber,
          'bid',
          `${player.name} 已秘密提交预测。`,
          { playerId: player.id, timestamp: now },
        ),
      );

      if (!allBidsIn) {
        return {
          ...state,
          bidsSubmitted: nextBidsSubmitted,
          currentBidderIndex: Object.keys(nextBidsSubmitted).length,
          actionLog: logs,
        };
      }

      // All players have submitted simultaneous bids
      const revealNow = state.config.biddingVisibility === 'hidden';
      const nextPlayers = state.players.map((p) => ({
        ...p,
        bid: nextBidsSubmitted[p.id],
      }));

      if (revealNow) {
        const revealSummary = nextPlayers.map((p) => `${p.name} ${p.bid} 墩`).join('，');
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'bid',
            `全员预测揭晓：${revealSummary}。`,
            { timestamp: now },
          ),
        );
      } else {
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'bid',
            '全员秘密预测已封存，将于本轮结算时揭晓。',
            { timestamp: now },
          ),
        );
      }

      const firstLeaderIndex = (state.dealerIndex + 1) % state.players.length;
      return {
        ...state,
        phase: 'playing',
        players: nextPlayers,
        bidsSubmitted: nextBidsSubmitted,
        bidsRevealed: revealNow,
        currentBidderIndex: state.players.length,
        trickNumber: 1,
        currentLeaderIndex: firstLeaderIndex,
        currentTurnIndex: firstLeaderIndex,
        actionLog: logs,
      };
    }

    case 'PLAY_CARD': {
      if (state.phase !== 'playing') {
        throw new Error(`PLAY_CARD is not valid in phase "${state.phase}"`);
      }

      const activePlayer = state.players[state.currentTurnIndex];
      if (!activePlayer || activePlayer.id !== action.playerId) {
        throw new Error(
          `Out-of-turn play: expected "${activePlayer?.id}", got "${action.playerId}"`,
        );
      }

      const cardIdx = activePlayer.hand.findIndex((c) => c.id === action.cardId);
      if (cardIdx === -1) {
        throw new Error(`Card "${action.cardId}" is not in player "${action.playerId}"'s hand`);
      }

      const card = activePlayer.hand[cardIdx];
      const legalCards = getLegalCards(activePlayer.hand, state.currentTrick, state.config);
      if (!legalCards.some((c) => c.id === card.id)) {
        const reason =
          getIllegalCardReasonZh(card, activePlayer.hand, state.currentTrick, state.config) ??
          'Illegal card play';
        throw new Error(reason);
      }

      const requiredOpt = cardRequiresPlayOption(card);
      let normalizedOptions: PlayedCard['options'];
      if (requiredOpt === 'declaredSuit') {
        if (!action.options?.declaredSuit || !SUITS.includes(action.options.declaredSuit)) {
          throw new Error(`Playing "${card.id}" requires a valid declaredSuit option`);
        }
        normalizedOptions = { declaredSuit: action.options.declaredSuit };
      } else if (requiredOpt === 'shapeshifterAs') {
        if (
          action.options?.shapeshifterAs !== 'wizard' &&
          action.options?.shapeshifterAs !== 'jester'
        ) {
          throw new Error(`Playing "${card.id}" requires shapeshifterAs ('wizard' | 'jester')`);
        }
        normalizedOptions = { shapeshifterAs: action.options.shapeshifterAs };
      }

      const played: PlayedCard = normalizedOptions
        ? { playerId: action.playerId, card, options: normalizedOptions }
        : { playerId: action.playerId, card };

      const nextTrick: PlayedCard[] = [...state.currentTrick, played];
      const nextLedSuit = computeLedSuit(nextTrick, state.config.jesterThenWizardSetsSuit);

      const logs: GameLogEntry[] = [
        ...state.actionLog,
        makeLogEntry(
          state.actionLog.length + 1,
          roundNumber,
          'play',
          `${activePlayer.name} 打出了 ${formatCardNameZh(card, normalizedOptions)}。`,
          { trickNumber: state.trickNumber, playerId: activePlayer.id, timestamp: now },
        ),
      ];

      let nextPlayers: Player[] = state.players.map((p, idx) =>
        idx === state.currentTurnIndex
          ? {
              ...p,
              hand: [...p.hand.slice(0, cardIdx), ...p.hand.slice(cardIdx + 1)],
            }
          : p,
      );

      // Trick still in progress
      if (nextTrick.length < state.players.length) {
        return {
          ...state,
          players: nextPlayers,
          currentTurnIndex: (state.currentTurnIndex + 1) % state.players.length,
          currentTrick: nextTrick,
          ledSuit: nextLedSuit,
          actionLog: logs,
        };
      }

      // Trick complete -> evaluate and transition to trick_resolve
      const evalResult = evaluateTrick(
        nextTrick,
        state.trumpSuit,
        state.config.jesterThenWizardSetsSuit,
      );

      const trickRecord: TrickRecord = {
        trickNumber: state.trickNumber,
        leaderId: state.players[state.currentLeaderIndex].id,
        ledSuit: evalResult.ledSuit,
        plays: nextTrick,
        winnerId: evalResult.winnerId,
        nextLeaderId: evalResult.nextLeaderId,
        wasBombed: evalResult.wasBombed,
        hadDragonFairyInversion: evalResult.hadDragonFairyInversion,
        triggeredCloud: evalResult.triggeredCloud,
        triggeredJuggler: evalResult.triggeredJuggler,
      };

      if (evalResult.winnerId !== null) {
        nextPlayers = nextPlayers.map((p) =>
          p.id === evalResult.winnerId ? { ...p, tricksWon: p.tricksWon + 1 } : p,
        );
      }

      const nextLeader = nextPlayers.find((p) => p.id === evalResult.nextLeaderId)!;
      if (evalResult.wasBombed) {
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'trick',
            `炸弹引爆！第 ${state.trickNumber} 墩作废无人得分墩，下一墩由 ${nextLeader.name} 领出。`,
            { trickNumber: state.trickNumber, playerId: nextLeader.id, timestamp: now },
          ),
        );
      } else if (evalResult.hadDragonFairyInversion) {
        const winner = nextPlayers.find((p) => p.id === evalResult.winnerId)!;
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'trick',
            `仙女反杀巨龙！${winner.name} 赢得第 ${state.trickNumber} 墩！`,
            { trickNumber: state.trickNumber, playerId: winner.id, timestamp: now },
          ),
        );
      } else {
        const winner = nextPlayers.find((p) => p.id === evalResult.winnerId)!;
        logs.push(
          makeLogEntry(
            logs.length + 1,
            roundNumber,
            'trick',
            `${winner.name} 赢得第 ${state.trickNumber} 墩。`,
            { trickNumber: state.trickNumber, playerId: winner.id, timestamp: now },
          ),
        );
      }

      const allHandsEmpty = nextPlayers.every((p) => p.hand.length === 0);

      return {
        ...state,
        phase: 'trick_resolve',
        players: nextPlayers,
        currentTrick: nextTrick,
        ledSuit: evalResult.ledSuit,
        lastCompletedTrick: trickRecord,
        roundTricks: [...state.roundTricks, trickRecord],
        postTrickNextLeaderId: evalResult.nextLeaderId,
        postTrickNextPhase: allHandsEmpty ? 'round_summary' : 'playing',
        actionLog: logs,
      };
    }

    case 'FINISH_TRICK_RESOLVE': {
      if (state.phase !== 'trick_resolve' || !state.lastCompletedTrick) {
        throw new Error(`FINISH_TRICK_RESOLVE is not valid in phase "${state.phase}"`);
      }

      const record = state.lastCompletedTrick;

      // 1) Cloud trigger takes priority when trick wasn't bombed
      if (record.triggeredCloud && record.winnerId !== null) {
        const winner = state.players.find((p) => p.id === record.winnerId)!;
        const cardsDealt = state.roundSchedule[state.roundIndex];
        const currentBid = winner.bid ?? state.bidsSubmitted[winner.id] ?? 0;

        return {
          ...state,
          phase: 'cloud_adjust',
          currentTrick: [],
          ledSuit: null,
          pendingCloudAdjust: {
            winnerId: winner.id,
            currentBid,
            canDecrease: currentBid > 0,
            canIncrease: currentBid < cardsDealt,
          },
        };
      }

      // 2) Juggler pass triggers if hands still have >= 1 card (even if Bombed!)
      if (record.triggeredJuggler && state.players.every((p) => p.hand.length > 0)) {
        return {
          ...state,
          phase: 'juggler_pass',
          currentTrick: [],
          ledSuit: null,
          pendingJugglerPass: {
            selections: {},
            pendingPlayerIds: state.players.map((p) => p.id),
          },
        };
      }

      // 3) Advance directly to next trick or round summary
      return advanceAfterTrickResolve(state);
    }

    case 'ADJUST_CLOUD_BID': {
      if (state.phase !== 'cloud_adjust' || !state.pendingCloudAdjust) {
        throw new Error(`ADJUST_CLOUD_BID is not valid in phase "${state.phase}"`);
      }

      const pending = state.pendingCloudAdjust;
      if (action.playerId !== pending.winnerId) {
        throw new Error(
          `Only Cloud trick winner "${pending.winnerId}" may adjust bid, got "${action.playerId}"`,
        );
      }

      if (action.delta !== 1 && action.delta !== -1) {
        throw new Error(`Cloud adjustment delta must be 1 or -1, got ${String(action.delta)}`);
      }

      if (action.delta === -1 && !pending.canDecrease) {
        throw new Error('Cannot decrease bid below 0');
      }
      if (action.delta === 1 && !pending.canIncrease) {
        throw new Error('Cannot increase bid above cards dealt in this round');
      }

      const cardsDealt = state.roundSchedule[state.roundIndex];
      const oldBid = pending.currentBid;
      const newBid = Math.max(0, Math.min(cardsDealt, oldBid + action.delta));
      const winner = state.players.find((p) => p.id === action.playerId)!;

      const nextPlayers = state.players.map((p) =>
        p.id === action.playerId ? { ...p, bid: newBid } : p,
      );
      const nextBidsSubmitted = {
        ...state.bidsSubmitted,
        [action.playerId]: newBid,
      };

      const sign = action.delta > 0 ? '+1' : '-1';
      const msg = state.bidsRevealed
        ? `${winner.name} 触发云朵效果，预测墩数 ${sign}（${oldBid} → ${newBid}）。`
        : `${winner.name} 触发云朵效果，已秘密调整预测墩数（${sign}）。`;

      const nextLog = [
        ...state.actionLog,
        makeLogEntry(state.actionLog.length + 1, roundNumber, 'special', msg, {
          trickNumber: state.trickNumber,
          playerId: winner.id,
          idSuffix: action.delta > 0 ? 'cloud-plus1' : 'cloud-minus1',
          timestamp: now,
        }),
      ];

      const updatedState: GameState = {
        ...state,
        players: nextPlayers,
        bidsSubmitted: nextBidsSubmitted,
        pendingCloudAdjust: null,
        actionLog: nextLog,
      };

      // If Juggler ALSO occurred in the same trick and cards remain, chain into juggler_pass
      if (
        updatedState.lastCompletedTrick?.triggeredJuggler &&
        updatedState.players.every((p) => p.hand.length > 0)
      ) {
        return {
          ...updatedState,
          phase: 'juggler_pass',
          pendingJugglerPass: {
            selections: {},
            pendingPlayerIds: updatedState.players.map((p) => p.id),
          },
        };
      }

      return advanceAfterTrickResolve(updatedState);
    }

    case 'SELECT_JUGGLER_CARD': {
      if (state.phase !== 'juggler_pass' || !state.pendingJugglerPass) {
        throw new Error(`SELECT_JUGGLER_CARD is not valid in phase "${state.phase}"`);
      }

      const pending = state.pendingJugglerPass;
      if (!pending.pendingPlayerIds.includes(action.playerId)) {
        throw new Error(`Player "${action.playerId}" is not pending a Juggler card selection`);
      }

      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) {
        throw new Error(`Unknown player "${action.playerId}"`);
      }

      if (!player.hand.some((c) => c.id === action.cardId)) {
        throw new Error(
          `Card "${action.cardId}" is not in player "${action.playerId}"'s hand for Juggler pass`,
        );
      }

      const nextSelections: Record<string, string> = {
        ...pending.selections,
        [action.playerId]: action.cardId,
      };
      const remainingIds = pending.pendingPlayerIds.filter((id) => id !== action.playerId);

      if (remainingIds.length > 0) {
        return {
          ...state,
          pendingJugglerPass: {
            selections: nextSelections,
            pendingPlayerIds: remainingIds,
          },
        };
      }

      // All players have chosen -> simultaneously pass each player i's card clockwise to (i + 1) % N
      const playerCount = state.players.length;
      const passedCards: Card[] = state.players.map((p) => {
        const chosenId = nextSelections[p.id];
        const card = p.hand.find((c) => c.id === chosenId);
        if (!card) {
          throw new Error(`Selected Juggler card "${chosenId}" missing from "${p.id}"'s hand`);
        }
        return card;
      });

      const nextPlayers: Player[] = state.players.map((p, idx) => {
        const givenId = passedCards[idx].id;
        const receivedCard = passedCards[(idx - 1 + playerCount) % playerCount];
        const nextHand = [...p.hand.filter((c) => c.id !== givenId), receivedCard];
        return {
          ...p,
          hand: sortHand(nextHand, state.trumpSuit),
        };
      });

      const nextLog = [
        ...state.actionLog,
        makeLogEntry(
          state.actionLog.length + 1,
          roundNumber,
          'special',
          '杂耍者生效！所有玩家已将选中的 1 张牌同时传给左手边玩家。',
          { trickNumber: state.trickNumber, timestamp: now },
        ),
      ];

      const updatedState: GameState = {
        ...state,
        players: nextPlayers,
        pendingJugglerPass: null,
        actionLog: nextLog,
      };

      return advanceAfterTrickResolve(updatedState);
    }

    case 'NEXT_ROUND': {
      if (state.phase !== 'round_summary') {
        throw new Error(`NEXT_ROUND is not valid in phase "${state.phase}"`);
      }

      if (state.roundIndex + 1 < state.roundSchedule.length) {
        const nextDealerIndex = (state.dealerIndex + 1) % state.players.length;
        return startRound(
          {
            ...state,
            dealerIndex: nextDealerIndex,
          },
          state.roundIndex + 1,
        );
      }

      const standings = getSortedStandings(state.players);
      const topScore = standings[0]?.score ?? 0;
      const winners = standings.filter((p) => p.score === topScore);
      const winnerLabel = winners.map((w) => w.name).join('、');

      const nextLog = [
        ...state.actionLog,
        makeLogEntry(
          state.actionLog.length + 1,
          roundNumber,
          'score',
          `对局结束！冠军：${winnerLabel}（${topScore} 分）。`,
          { timestamp: now },
        ),
      ];

      return {
        ...state,
        phase: 'game_over',
        finishedAt: now,
        actionLog: nextLog,
      };
    }
  }
}

/**
 * Produces a strictly fair view of `state` for `viewerId` with all hidden information masked:
 * - Normal rounds: viewer sees own hand only; opponent hands are masked (`[]`).
 * - Foresight Round 1: viewer's OWN hand is masked (`[]`); opponent hands are visible.
 * - Unrevealed bids (`hidden`/`secret`): opponent `bid` is `null` and omitted from `bidsSubmitted`.
 * - Pending Juggler selections & other AIs' thought traces are masked to viewer's own entries only.
 */
export function getVisibleStateForPlayer(state: GameState, viewerId: string): GameState {
  const foresight = isForesightRoundActive(state);

  const players: Player[] = state.players.map((p) => {
    const isViewer = p.id === viewerId;
    const maskedHand = foresight
      ? isViewer
        ? []
        : [...p.hand]
      : isViewer
        ? [...p.hand]
        : [];

    const maskedBid = state.bidsRevealed
      ? p.bid
      : isViewer
        ? (state.bidsSubmitted[viewerId] ?? p.bid)
        : null;

    return {
      ...p,
      hand: maskedHand,
      bid: maskedBid,
    };
  });

  const bidsSubmitted: Record<string, number> = state.bidsRevealed
    ? { ...state.bidsSubmitted }
    : viewerId in state.bidsSubmitted
      ? { [viewerId]: state.bidsSubmitted[viewerId] }
      : {};

  const pendingJugglerPass = state.pendingJugglerPass
    ? {
        selections:
          viewerId in state.pendingJugglerPass.selections
            ? { [viewerId]: state.pendingJugglerPass.selections[viewerId] }
            : {},
        pendingPlayerIds: [...state.pendingJugglerPass.pendingPlayerIds],
      }
    : null;

  let pendingCloudAdjust: PendingCloudAdjust | null = state.pendingCloudAdjust;
  if (
    state.pendingCloudAdjust &&
    !state.bidsRevealed &&
    state.pendingCloudAdjust.winnerId !== viewerId
  ) {
    pendingCloudAdjust = {
      winnerId: state.pendingCloudAdjust.winnerId,
      currentBid: 0,
      canDecrease: true,
      canIncrease: true,
    };
  }

  const lastAiThought =
    viewerId in state.lastAiThought ? { [viewerId]: state.lastAiThought[viewerId] } : {};

  return {
    ...state,
    players,
    bidsSubmitted,
    pendingJugglerPass,
    pendingCloudAdjust,
    lastAiThought,
  };
}

/**
 * Produces a UI-ready, anti-cheat masked GameState for a remote multiplayer client.
 * Unlike `getVisibleStateForPlayer` (used by the AI engine), this preserves:
 * - `handCount` on every player so opponent seats render accurate remaining card counts
 * - An opaque clickable blind card placeholder for the viewer during BGA Foresight Round 1
 * - `hiddenBidSubmittedIds` so opponent seats show "已叫" badges without leaking hidden bid values
 */
export function getClientVisibleState(
  state: GameState,
  viewerId: string,
  opts?: { hideAiThoughts?: boolean },
): GameState {
  const masked = getVisibleStateForPlayer(state, viewerId);
  const foresight = isForesightRoundActive(state);
  const hideAiThoughts = opts?.hideAiThoughts ?? true;

  const players: Player[] = masked.players.map((mp, idx) => {
    const raw = state.players[idx];
    const trueCount = raw ? raw.hand.length : mp.hand.length;
    const isViewer = mp.id === viewerId;

    if (foresight && isViewer && trueCount > 0) {
      return {
        ...mp,
        hand: [
          {
            id: BLIND_CARD_PLACEHOLDER_ID,
            kind: 'jester',
            variant: 'blue',
          },
        ],
        handCount: trueCount,
      };
    }

    return {
      ...mp,
      handCount: trueCount,
    };
  });

  const hiddenBidSubmittedIds = !state.bidsRevealed
    ? Object.keys(state.bidsSubmitted)
    : undefined;

  return {
    ...masked,
    players,
    hiddenBidSubmittedIds,
    lastAiThought: hideAiThoughts ? {} : masked.lastAiThought,
  };
}

/**
 * Resolves a remote client's opaque blind-card play in BGA Foresight Round 1 back to
 * the player's actual single card on the authoritative host before applying the reducer.
 */
export function resolveClientAction(state: GameState, action: GameAction): GameAction {
  if (
    action.type !== 'PLAY_CARD' ||
    action.cardId !== BLIND_CARD_PLACEHOLDER_ID ||
    !isForesightRoundActive(state)
  ) {
    return action;
  }

  const player = state.players.find((p) => p.id === action.playerId);
  const actualCard = player?.hand[0];
  if (!actualCard) {
    return action;
  }

  let resolvedOptions: CardPlayOptions | undefined = action.options;
  if (cardRequiresPlayOption(actualCard) && !resolvedOptions) {
    if (actualCard.kind === 'special' && actualCard.special === 'shapeshifter') {
      resolvedOptions = { shapeshifterAs: 'wizard' };
    } else {
      resolvedOptions = { declaredSuit: state.trumpSuit ?? 'blue' };
    }
  }

  return {
    ...action,
    cardId: actualCard.id,
    options: resolvedOptions,
  };
}
