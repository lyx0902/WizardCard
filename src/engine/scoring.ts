import { Player } from './types';

export interface RoundScoreResult {
  delta: number;
  hit: boolean;
}

/**
 * Official Wizard scoring formula:
 * - Exact bid match: +20 + 10 * tricksWon
 * - Missed bid: -10 * |tricksWon - bid|
 */
export function calculateRoundDelta(bid: number, tricksWon: number): RoundScoreResult {
  if (bid === tricksWon) {
    return {
      delta: 20 + 10 * tricksWon,
      hit: true,
    };
  }
  return {
    delta: -10 * Math.abs(tricksWon - bid),
    hit: false,
  };
}

/**
 * Sorts players by final standing:
 * 1. Score descending
 * 2. Total exact bids descending
 * 3. Seat index ascending
 */
export function getSortedStandings(players: readonly Player[]): Player[] {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.totalExactBids !== a.totalExactBids) return b.totalExactBids - a.totalExactBids;
    return a.seatIndex - b.seatIndex;
  });
}
