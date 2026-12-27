// ============================================================================
// WizardCard (巫师牌) - Canonical Game Engine, Variant, AI & Persistence Types
// ============================================================================

export type Suit = 'blue' | 'green' | 'red' | 'yellow';

export const SUITS: readonly Suit[] = ['blue', 'green', 'red', 'yellow'] as const;

export interface SuitMeta {
  id: Suit;
  nameZh: string;
  nameEn: string;
  raceZh: string;
  raceEn: string;
  colorHex: string;
  darkHex: string;
  lightHex: string;
  symbolName: string;
}

export const SUIT_META: Record<Suit, SuitMeta> = {
  blue: {
    id: 'blue',
    nameZh: '蓝 · 人类',
    nameEn: 'Humans',
    raceZh: '人类',
    raceEn: 'Humans',
    colorHex: '#2563eb',
    darkHex: '#153478',
    lightHex: '#93c5fd',
    symbolName: 'chalice',
  },
  green: {
    id: 'green',
    nameZh: '绿 · 精灵',
    nameEn: 'Elves',
    raceZh: '精灵',
    raceEn: 'Elves',
    colorHex: '#15803d',
    darkHex: '#0d4724',
    lightHex: '#86efac',
    symbolName: 'leaf',
  },
  red: {
    id: 'red',
    nameZh: '红 · 矮人',
    nameEn: 'Dwarves',
    raceZh: '矮人',
    raceEn: 'Dwarves',
    colorHex: '#c82829',
    darkHex: '#6e1416',
    lightHex: '#fca5a5',
    symbolName: 'axe',
  },
  yellow: {
    id: 'yellow',
    nameZh: '黄 · 巨人',
    nameEn: 'Giants',
    raceZh: '巨人',
    raceEn: 'Giants',
    colorHex: '#d49419',
    darkHex: '#6b4706',
    lightHex: '#fde68a',
    symbolName: 'hammer',
  },
};

export type SpecialCardKind =
  | 'dragon'       // 巨龙: highest card, beats Wizards; loses ONLY to Fairy if both in trick
  | 'fairy'        // 仙女: lowest card; wins ONLY if Dragon is in the same trick
  | 'bomb'         // 炸弹: cancels the trick (0 tricks won); would-be winner leads next
  | 'werewolf'     // 狼人: swapped with turned-up trump before bidding; holder picks trump (or no trump)
  | 'juggler'      // 杂耍者: 7.5 of chosen suit; after trick, everyone passes 1 card left
  | 'cloud'        // 云朵: 9.75 of chosen suit; trick winner adjusts their bid by +1 or -1
  | 'shapeshifter'; // 变形怪: played as either a Wizard or a Jester

export const ALL_SPECIAL_CARDS: readonly SpecialCardKind[] = [
  'dragon',
  'fairy',
  'bomb',
  'werewolf',
  'juggler',
  'cloud',
  'shapeshifter',
] as const;

export type CardKind = 'number' | 'wizard' | 'jester' | 'special';

/**
 * Opaque placeholder card ID sent to a remote client during BGA Foresight Round 1
 * so the player's own face-down blind card can be clicked without revealing its true identity.
 */
export const BLIND_CARD_PLACEHOLDER_ID = '__wizard_blind_card__';

export interface NumberCard {
  id: string;
  kind: 'number';
  suit: Suit;
  rank: number; // 1..13
}

export interface WizardCardEntity {
  id: string;
  kind: 'wizard';
  variant: Suit; // 4 visual Wizard variants mapped to the 4 realms
}

export interface JesterCardEntity {
  id: string;
  kind: 'jester';
  variant: Suit; // 4 visual Jester variants mapped to the 4 realms
}

export interface SpecialCardEntity {
  id: string;
  kind: 'special';
  special: SpecialCardKind;
}

export type Card = NumberCard | WizardCardEntity | JesterCardEntity | SpecialCardEntity;

// Runtime options declared when playing certain special cards
export interface CardPlayOptions {
  declaredSuit?: Suit;                  // Required for 'juggler' and 'cloud'
  shapeshifterAs?: 'wizard' | 'jester'; // Required for 'shapeshifter'
}

export interface PlayedCard {
  playerId: string;
  card: Card;
  options?: CardPlayOptions;
}

// ============================================================================
// Game Variants & Table Options (Full BGA + Official AMIGO + 25th Anniversary)
// ============================================================================

export type GameLengthMode =
  | 'standard'        // 3p:20, 4p:15, 5p:12, 6p:10 (auto scales with 67-card deck)
  | 'amigoTournament' // BGA Amigo Tournament 10 rounds
  | 'special6'        // BGA Special 6 rounds
  | 'first5'          // BGA First 5 rounds (1..5)
  | 'first7'          // BGA First 7 rounds (1..7)
  | 'custom';         // Custom start cards & round count

export type BiddingVisibility =
  | 'open'   // Standard sequential clockwise bidding visible immediately
  | 'hidden' // BGA Hidden Prediction: simultaneous secret bids, revealed before trick 1
  | 'secret'; // BGA Secret Prediction: simultaneous secret bids, revealed only at round scoring

export type EvenBidRestriction =
  | 'none'     // Standard Wizard: sum of bids MAY equal round tricks
  | 'plusMinus1' // BGA +/-1 ("Not Equal" / Hook rule): dealer's bid cannot make total == tricks
  | 'canadian';  // Official Canadian Rule: only clear 1st-place dealer is restricted, and 0 is always legal

export type CardStyle = 'original' | 'illustrated' | 'bgaClassic';

export interface GameConfig {
  playerCount: 3 | 4 | 5 | 6;
  lengthMode: GameLengthMode;
  customRounds?: number[]; // Used when lengthMode === 'custom'
  biddingVisibility: BiddingVisibility;
  evenBidRestriction: EvenBidRestriction;
  foresightRound1: boolean; // BGA Foresight: Round 1 (1 card) players see everyone else's card, not their own
  dealerWizardAllowNoTrump: boolean; // False = strict BGA/AMIGO (must pick one of 4 suits); True = may pick No Trump
  jesterThenWizardSetsSuit: boolean; // True = official AMIGO/BGA (3rd player still sets suit if 1st=Jester, 2nd=Wizard)
  enableAnniversaryCards: boolean;
  enabledSpecialCards: SpecialCardKind[]; // Subset of ALL_SPECIAL_CARDS when enableAnniversaryCards is true
  aiSpeed: 'fast' | 'normal' | 'thoughtful';
  showAiThoughts: boolean; // Learning/debug mode: inspect AI reasoning
  cardStyle: CardStyle;
}

export const DEFAULT_GAME_CONFIG: GameConfig = {
  playerCount: 4,
  lengthMode: 'standard',
  biddingVisibility: 'open',
  evenBidRestriction: 'none',
  foresightRound1: false,
  dealerWizardAllowNoTrump: false,
  jesterThenWizardSetsSuit: true,
  enableAnniversaryCards: false,
  enabledSpecialCards: [...ALL_SPECIAL_CARDS],
  aiSpeed: 'normal',
  showAiThoughts: false,
  cardStyle: 'original',
};

// ============================================================================
// Players & AI Personas
// ============================================================================

export type AiPersonaId =
  | 'viktor'   // Grandmaster ISMCTS + card counting + sabotage
  | 'camilla'  // Aggressive high-bidder & trump pressure
  | 'elene'    // Conservative precision / zero-bid specialist
  | 'merlin'   // Table-sum adaptive tactician & endgame solver
  | 'felix'    // Chaos trickster / special-card ambusher
  | 'luna';    // Friendly casual apprentice

export type AiDifficulty = 'casual' | 'medium' | 'hard' | 'master';

export interface AiPersonaProfile {
  id: AiPersonaId;
  nameZh: string;
  nameEn: string;
  titleZh: string;
  difficulty: AiDifficulty;
  difficultyLabelZh: string;
  avatarPath: string;
  accentColor: string;
  summaryZh: string;
  strategyTagsZh: string[];
  biddingBias: number;       // Positive = aggressive, negative = conservative
  sabotageWeight: number;    // 0..1 tendency to disrupt opponents' bids
  ismctsIterations: number;  // 0 for pure heuristic, >0 for ISMCTS search budget
  mcBidRollouts: number;     // Rollouts for Monte Carlo bidding
  tableSumSensitivity: number; // How strongly persona reacts to over/under-bid table
  catchphrases: {
    bidZero: string[];
    bidHigh: string[];
    winTrick: string[];
    wizardPlayed: string[];
    roundHit: string[];
    roundMiss: string[];
  };
}

export interface SeatSpec {
  id: string;
  name: string;
  isHuman: boolean;
  personaId?: AiPersonaId;
  avatarPath: string;
  accentColor: string;
}

export interface Player {
  id: string;
  seatIndex: number;
  name: string;
  isHuman: boolean;
  personaId?: AiPersonaId;
  avatarPath: string;
  accentColor: string;
  hand: Card[];
  /**
   * Optional true hand size preserved when opponent cards are masked to `[]`
   * for remote multiplayer clients.
   */
  handCount?: number;
  bid: number | null;
  tricksWon: number;
  score: number;
  streak: number; // Consecutive exact bids
  totalExactBids: number;
  totalBidsMade: number;
}

// ============================================================================
// Trick, Round, History & AI Thought Trace
// ============================================================================

export interface TrickRecord {
  trickNumber: number; // 1-indexed within round
  leaderId: string;
  ledSuit: Suit | null;
  plays: PlayedCard[];
  winnerId: string | null; // null if cancelled by Bomb
  nextLeaderId: string;    // Same as winnerId, or would-be winner if Bombed
  wasBombed: boolean;
  hadDragonFairyInversion: boolean;
  triggeredCloud: boolean;
  triggeredJuggler: boolean;
}

export interface RoundPlayerResult {
  playerId: string;
  bid: number;
  originalBid: number; // Before any Cloud +1/-1 adjustment
  tricksWon: number;
  delta: number;
  cumulativeScore: number;
  hit: boolean;
}

export interface RoundSummary {
  roundNumber: number; // 1-indexed
  cardsDealt: number;
  dealerId: string;
  trumpSuit: Suit | null;
  trumpCard: Card | null;
  trumpChosenByPlayerId: string | null;
  werewolfSwappedByPlayerId: string | null;
  results: RoundPlayerResult[];
}

export interface AiThoughtTrace {
  playerId: string;
  phase: 'bidding' | 'playing' | 'trump' | 'cloud' | 'juggler';
  summaryZh: string;
  expectedTricks?: number;
  candidateScores?: Array<{ label: string; score: number }>;
  timestamp: number;
}

export interface GameLogEntry {
  id: string;
  roundNumber: number;
  trickNumber?: number;
  type: 'round' | 'trump' | 'werewolf' | 'bid' | 'play' | 'trick' | 'special' | 'score';
  messageZh: string;
  playerId?: string;
  timestamp: number;
}

// ============================================================================
// Complete State Machine
// ============================================================================

export type GamePhase =
  | 'lobby'
  | 'werewolf_trump'    // Player who received Werewolf chooses trump suit (or no trump)
  | 'dealer_trump'      // Dealer chooses trump suit because a Wizard/Special was flipped
  | 'bidding'           // Open sequential or simultaneous hidden/secret bidding
  | 'playing'           // Active trick play
  | 'trick_resolve'     // Brief beat displaying completed trick before sweeping to winner
  | 'cloud_adjust'      // Winner of a Cloud trick must adjust their bid +1 or -1
  | 'juggler_pass'      // Every player picks 1 card to pass face-down to the left
  | 'round_summary'     // End-of-round Truth Pad scoring breakdown
  | 'game_over';        // Final podium & lifetime stat recording

export interface PendingJugglerPass {
  selections: Record<string, string>; // playerId -> cardId chosen to pass left
  pendingPlayerIds: string[];
}

export interface PendingCloudAdjust {
  winnerId: string;
  currentBid: number;
  canDecrease: boolean;
  canIncrease: boolean;
}

export interface GameState {
  gameId: string;
  seed: number;
  config: GameConfig;
  phase: GamePhase;
  players: Player[];
  roundSchedule: number[]; // Number of cards dealt in each round
  roundIndex: number;      // 0-indexed into roundSchedule
  dealerIndex: number;
  trumpCard: Card | null;
  trumpSuit: Suit | null;
  trumpChosenByPlayerId: string | null;
  werewolfHolderId: string | null;
  werewolfSwappedCard: Card | null; // Original flipped card taken by Werewolf holder

  // Bidding state
  biddingOrder: string[];
  currentBidderIndex: number;
  bidsSubmitted: Record<string, number>;
  /**
   * Optional list of player IDs who have already locked in an unrevealed hidden/secret bid.
   * Allows remote multiplayer clients to display "已叫" badges without leaking bid values.
   */
  hiddenBidSubmittedIds?: string[];
  bidsRevealed: boolean;

  // Trick state
  trickNumber: number; // 1-indexed
  currentLeaderIndex: number;
  currentTurnIndex: number;
  currentTrick: PlayedCard[];
  ledSuit: Suit | null;
  lastCompletedTrick: TrickRecord | null;
  roundTricks: TrickRecord[];

  // Special interactive sub-phases
  pendingCloudAdjust: PendingCloudAdjust | null;
  pendingJugglerPass: PendingJugglerPass | null;
  postTrickNextPhase: 'playing' | 'round_summary' | null;
  postTrickNextLeaderId: string | null;

  // History & telemetry
  roundHistory: RoundSummary[];
  actionLog: GameLogEntry[];
  lastAiThought: Record<string, AiThoughtTrace>;
  chatBubble: Record<string, { text: string; expiresAt: number }>;
  startedAt: number;
  finishedAt: number | null;
}

// ============================================================================
// Actions for Pure State Reducer
// ============================================================================

export type GameAction =
  | { type: 'CHOOSE_TRUMP'; playerId: string; suit: Suit | null }
  | { type: 'SUBMIT_BID'; playerId: string; bid: number }
  | { type: 'PLAY_CARD'; playerId: string; cardId: string; options?: CardPlayOptions }
  | { type: 'FINISH_TRICK_RESOLVE' }
  | { type: 'ADJUST_CLOUD_BID'; playerId: string; delta: 1 | -1 }
  | { type: 'SELECT_JUGGLER_CARD'; playerId: string; cardId: string }
  | { type: 'NEXT_ROUND' };

// ============================================================================
// Persistence, Profile & Statistics
// ============================================================================

export interface MatchHistoryItem {
  gameId: string;
  playedAt: number;
  playerCount: number;
  lengthMode: GameLengthMode;
  enableAnniversaryCards: boolean;
  humanScore: number;
  humanRank: number;
  winnerName: string;
  winnerScore: number;
  exactBidRate: number;
  roundsPlayed: number;
}

export type UiTheme = 'emerald' | 'azure';

export type UiLanguage = 'zh' | 'en';

export interface PlayerProfileStats {
  playerName: string;
  gamesPlayed: number;
  gamesWon: number;
  highestScore: number;
  totalRoundsPlayed: number;
  totalExactBids: number;
  longestExactStreak: number;
  bestZeroBidRounds: number;
  perfectGames: number; // 100% exact bids in a game
  achievements: string[];
  recentMatches: MatchHistoryItem[];
  savedConfig?: GameConfig;
  selectedPersonas?: AiPersonaId[];
  uiTheme?: UiTheme;
  language?: UiLanguage;
  soundEnabled: boolean;
  soundVolume: number;
}
