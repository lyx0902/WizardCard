import { getEnabledSpecialCards } from './deck';
import { GameConfig } from './types';

const AMIGO_TOURNAMENT_SCHEDULES: Record<3 | 4 | 5 | 6, readonly number[]> = {
  3: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20],
  4: [1, 3, 5, 7, 9, 11, 12, 13, 14, 15],
  5: [2, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  6: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
};

const SPECIAL_6_SCHEDULES: Record<3 | 4 | 5 | 6, readonly number[]> = {
  3: [3, 7, 11, 14, 17, 20],
  4: [2, 5, 8, 10, 13, 15],
  5: [2, 4, 6, 8, 10, 12],
  6: [2, 4, 5, 7, 8, 10],
};

export function getDeckSize(config: GameConfig): number {
  return 60 + getEnabledSpecialCards(config).length;
}

export function getMaxCardsPerPlayer(config: GameConfig): number {
  return Math.floor(getDeckSize(config) / config.playerCount);
}

function buildStandardSchedule(maxCardsPerPlayer: number): number[] {
  return Array.from({ length: maxCardsPerPlayer }, (_, idx) => idx + 1);
}

function clampSchedule(rounds: readonly number[], maxCardsPerPlayer: number): number[] {
  return rounds.map((n) => Math.max(1, Math.min(maxCardsPerPlayer, Math.round(n))));
}

/**
 * Computes the list of cards-per-player for each round according to deck size,
 * player count, and selected GameLengthMode.
 */
export function buildRoundSchedule(config: GameConfig): number[] {
  const maxCardsPerPlayer = getMaxCardsPerPlayer(config);

  switch (config.lengthMode) {
    case 'standard':
      return buildStandardSchedule(maxCardsPerPlayer);

    case 'amigoTournament':
      return clampSchedule(AMIGO_TOURNAMENT_SCHEDULES[config.playerCount], maxCardsPerPlayer);

    case 'special6':
      return clampSchedule(SPECIAL_6_SCHEDULES[config.playerCount], maxCardsPerPlayer);

    case 'first5':
      return clampSchedule([1, 2, 3, 4, 5], maxCardsPerPlayer);

    case 'first7':
      return clampSchedule([1, 2, 3, 4, 5, 6, 7], maxCardsPerPlayer);

    case 'custom': {
      const valid = (config.customRounds ?? [])
        .filter((n) => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(1, Math.min(maxCardsPerPlayer, Math.round(n))));
      return valid.length > 0 ? valid : buildStandardSchedule(maxCardsPerPlayer);
    }
  }
}
