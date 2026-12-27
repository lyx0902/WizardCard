import {
  AiPersonaId,
  AiPersonaProfile,
  AiThoughtTrace,
  GameAction,
  GameState,
  canChooseNoTrump,
  cardRequiresPlayOption,
  createRng,
  formatCardNameZh,
  getVisibleStateForPlayer,
  isEffectiveWizard,
  isForesightRoundActive,
} from '../engine';
import { chooseBid } from './bidding';
import {
  chooseCloudAdjustment,
  chooseHeuristicPlay,
  chooseJugglerPassCard,
} from './cardPlay';
import { analyzeTableKnowledge } from './cardTracker';
import { chooseBestTrumpSuit } from './handEvaluator';
import { searchBestCardPlay } from './ismcts';
import { getCurrentLanguage, getPersonaLocalized } from '../i18n';
import { getPersona } from './personas';

export * from './personas';
export * from './cardTracker';
export * from './handEvaluator';
export * from './bidding';
export * from './cardPlay';
export * from './ismcts';

export interface AiDecisionResult {
  action: GameAction;
  thought: AiThoughtTrace;
  chatText?: string;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deriveDecisionSeed(state: GameState, playerId: string): number {
  const bidCount = Object.keys(state.bidsSubmitted).length;
  const jugglerCount = state.pendingJugglerPass
    ? Object.keys(state.pendingJugglerPass.selections).length
    : 0;
  let seed = state.seed >>> 0;
  seed = (seed ^ Math.imul(state.roundIndex + 1, 2654435761)) >>> 0;
  seed = (seed ^ Math.imul(state.trickNumber + 1, 2246822519)) >>> 0;
  seed = (seed ^ Math.imul(state.currentTrick.length + 1, 3266489917)) >>> 0;
  seed = (seed ^ Math.imul(bidCount + jugglerCount + 1, 668265263)) >>> 0;
  seed = (seed ^ hashString(`${state.phase}:${playerId}`)) >>> 0;
  return seed;
}

function pickRandomLine(lines: readonly string[], rng: () => number): string | undefined {
  if (lines.length === 0) return undefined;
  return lines[Math.floor(rng() * lines.length)];
}

function getLocalizedCatchphrases(persona: AiPersonaProfile) {
  return getPersonaLocalized(persona, getCurrentLanguage()).catchphrases;
}

/**
 * Picks a contextual persona catchphrase for tabletop chat bubbles (used optionally by UI
 * after trick wins or round summaries).
 */
export function pickPersonaCatchphrase(
  personaId: AiPersonaId,
  category: keyof AiPersonaProfile['catchphrases'],
  rng: () => number = Math.random,
): string | undefined {
  const persona = getPersona(personaId);
  return pickRandomLine(getLocalizedCatchphrases(persona)[category], rng);
}

/**
 * Master AI decision entry point covering all interactive Wizard phases:
 * - `werewolf_trump` / `dealer_trump`
 * - `bidding`
 * - `playing`
 * - `cloud_adjust`
 * - `juggler_pass`
 *
 * Strictly applies `getVisibleStateForPlayer(fullState, playerId)` FIRST so the AI
 * never inspects hidden opponent hands or unrevealed opponent bids.
 */
export function decideAiAction(
  fullState: GameState,
  playerId: string,
  rngSeed?: number,
): AiDecisionResult {
  // Enforce strict fairness: mask all hidden information immediately
  const visibleState = getVisibleStateForPlayer(fullState, playerId);

  const player = visibleState.players.find((p) => p.id === playerId);
  if (!player) {
    throw new Error(`AI player "${playerId}" not found in game state`);
  }

  const persona = getPersona(player.personaId ?? 'viktor');
  const seed = rngSeed !== undefined ? rngSeed >>> 0 : deriveDecisionSeed(visibleState, playerId);
  const rng = createRng(seed);

  switch (visibleState.phase) {
    case 'werewolf_trump':
    case 'dealer_trump': {
      const allowNoTrump = canChooseNoTrump(visibleState);
      const { suit, thought } = chooseBestTrumpSuit(visibleState, playerId, persona, allowNoTrump);
      return {
        action: {
          type: 'CHOOSE_TRUMP',
          playerId,
          suit,
        },
        thought,
      };
    }

    case 'bidding': {
      const { bid, thought } = chooseBid(visibleState, playerId, persona, rng);
      const cardsDealt = visibleState.roundSchedule[visibleState.roundIndex] ?? 0;

      let chatText: string | undefined;
      const lines = getLocalizedCatchphrases(persona);
      if (bid === 0 && rng() < 0.3) {
        chatText = pickRandomLine(lines.bidZero, rng);
      } else if (
        cardsDealt >= 2 &&
        bid >= Math.max(2, Math.ceil(cardsDealt * 0.45)) &&
        rng() < 0.34
      ) {
        chatText = pickRandomLine(lines.bidHigh, rng);
      }

      return {
        action: {
          type: 'SUBMIT_BID',
          playerId,
          bid,
        },
        thought,
        chatText,
      };
    }

    case 'playing': {
      // Special handling for Foresight Round 1:
      // In Foresight Round 1, each player holds exactly 1 card that is face-away from them,
      // so `visibleState` masks own hand to []. When their turn arrives to play, they must
      // flip their sole card onto the table (and if it's an option special card, pick its option).
      if (isForesightRoundActive(visibleState) && player.hand.length === 0) {
        const fullSelf = fullState.players.find((p) => p.id === playerId);
        const soleCard = fullSelf?.hand[0];
        if (!soleCard) {
          throw new Error(
            `Foresight Round 1 playing phase requires player "${playerId}"'s mandatory sole card`,
          );
        }

        const reqOpt = cardRequiresPlayOption(soleCard);
        if (reqOpt === null) {
          return {
            action: {
              type: 'PLAY_CARD',
              playerId,
              cardId: soleCard.id,
            },
            thought: {
              playerId,
              phase: 'playing',
              summaryZh: `先见第1轮盲打翻出唯一手牌：${formatCardNameZh(soleCard)}`,
              timestamp: Date.now(),
            },
            chatText:
              soleCard.kind === 'wizard' && rng() < 0.35
                ? pickRandomLine(getLocalizedCatchphrases(persona).wizardPlayed, rng)
                : undefined,
          };
        }

        // Revealed sole special card needs a legal option (`declaredSuit` or `shapeshifterAs`)
        const revealedOneCardState: GameState = {
          ...visibleState,
          players: visibleState.players.map((p) =>
            p.id === playerId ? { ...p, hand: [soleCard] } : p,
          ),
        };
        const decision = chooseHeuristicPlay(revealedOneCardState, playerId, persona, rng);
        const played = decision.move.options
          ? { playerId, card: decision.move.card, options: decision.move.options }
          : { playerId, card: decision.move.card };
        return {
          action: {
            type: 'PLAY_CARD',
            playerId,
            cardId: decision.move.card.id,
            ...(decision.move.options ? { options: decision.move.options } : {}),
          },
          thought: decision.thought,
          chatText:
            isEffectiveWizard(played) && rng() < 0.35
              ? pickRandomLine(getLocalizedCatchphrases(persona).wizardPlayed, rng)
              : undefined,
        };
      }

      const knowledge = analyzeTableKnowledge(visibleState, playerId);
      const decision =
        persona.ismctsIterations > 0
          ? searchBestCardPlay(visibleState, playerId, persona, knowledge, rng)
          : chooseHeuristicPlay(visibleState, playerId, persona, rng, knowledge);

      const { move, thought } = decision;
      const played = move.options
        ? { playerId, card: move.card, options: move.options }
        : { playerId, card: move.card };

      let chatText: string | undefined;
      const playLines = getLocalizedCatchphrases(persona);
      if (isEffectiveWizard(played) && rng() < 0.32) {
        chatText = pickRandomLine(playLines.wizardPlayed, rng);
      } else if (
        move.card.kind === 'special' &&
        (move.card.special === 'dragon' || move.card.special === 'fairy') &&
        rng() < 0.32
      ) {
        chatText = pickRandomLine(playLines.winTrick, rng);
      }

      return {
        action: {
          type: 'PLAY_CARD',
          playerId,
          cardId: move.card.id,
          ...(move.options ? { options: move.options } : {}),
        },
        thought,
        chatText,
      };
    }

    case 'cloud_adjust': {
      const { delta, thought } = chooseCloudAdjustment(visibleState, playerId, persona);
      return {
        action: {
          type: 'ADJUST_CLOUD_BID',
          playerId,
          delta,
        },
        thought,
      };
    }

    case 'juggler_pass': {
      const { cardId, thought } = chooseJugglerPassCard(visibleState, playerId, persona);
      return {
        action: {
          type: 'SELECT_JUGGLER_CARD',
          playerId,
          cardId,
        },
        thought,
      };
    }

    default:
      throw new Error(
        `decideAiAction cannot act for "${playerId}" during phase "${visibleState.phase}"`,
      );
  }
}
