// ============================================================================
// WizardCard (巫师牌) - Profile, Achievements & Active Game Persistence Layer
// Uses Electron IPC (atomic userData JSON) on desktop, localStorage on web.
// ============================================================================

import {
  ALL_SPECIAL_CARDS,
  DEFAULT_GAME_CONFIG,
  type AiPersonaId,
  type GameConfig,
  type GameState,
  type MatchHistoryItem,
  type PlayerProfileStats,
  type SpecialCardKind,
} from '../engine/types';
import type { WizardElectronBridge } from '../types/electron';

export const PROFILE_STORAGE_KEY = 'wizardcard_profile_v1';
export const ACTIVE_GAME_STORAGE_KEY = 'wizardcard_active_game_v1';
export const MAX_RECENT_MATCHES = 30;

const VALID_PERSONA_IDS: ReadonlySet<AiPersonaId> = new Set([
  'viktor',
  'camilla',
  'elene',
  'merlin',
  'felix',
  'luna',
]);

const VALID_SPECIAL_CARDS: ReadonlySet<SpecialCardKind> = new Set(ALL_SPECIAL_CARDS);

export interface AchievementDefinition {
  id: string;
  titleZh: string;
  descZh: string;
  iconName: string;
}

export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'first_win',
    titleZh: '初露锋芒',
    descZh: '赢得你的第一场巫师牌对局胜利',
    iconName: 'Trophy',
  },
  {
    id: 'exact_oracle',
    titleZh: '神机妙算',
    descZh: '单局叫牌精准命中率达到 80% 及以上',
    iconName: 'Eye',
  },
  {
    id: 'perfect_game',
    titleZh: '先知降临',
    descZh: '整局所有回合精准命中，达成零失误封神',
    iconName: 'Sparkles',
  },
  {
    id: 'zero_master',
    titleZh: '片叶不沾身',
    descZh: '累计达成 5 次 0 墩叫牌并精准命中',
    iconName: 'Feather',
  },
  {
    id: 'streak_5',
    titleZh: '五连神算',
    descZh: '连续 5 个回合精准命中叫牌墩数',
    iconName: 'Flame',
  },
  {
    id: 'beat_viktor',
    titleZh: '击败宗师维克多',
    descZh: '在包含宗师维克多的对局中力压群雄夺冠',
    iconName: 'Crown',
  },
  {
    id: 'high_score_400',
    titleZh: '四百分殿堂',
    descZh: '单局最终得分达到 400 分或以上',
    iconName: 'Award',
  },
  {
    id: 'anniversary_explorer',
    titleZh: '25周年秘法大师',
    descZh: '开启 25 周年特殊牌扩展并完成一场对局',
    iconName: 'Wand2',
  },
  {
    id: 'canadian_champ',
    titleZh: '加拿大规则胜者',
    descZh: '在加拿大规则（领跑者禁平）下赢得对局胜利',
    iconName: 'ShieldCheck',
  },
  {
    id: 'six_player_brawl',
    titleZh: '六人混战制霸',
    descZh: '在 6 人满员混战对局中夺得第一名',
    iconName: 'Swords',
  },
  {
    id: 'veteran_10',
    titleZh: '十局老法师',
    descZh: '累计完成 10 场完整的巫师牌对局',
    iconName: 'BookOpen',
  },
  {
    id: 'dragon_slayer',
    titleZh: '以柔克刚',
    descZh: '在一场对局中见证仙女反杀巨龙的奇迹时刻',
    iconName: 'Star',
  },
] as const;

export interface RecordFinishedGameResult {
  profile: PlayerProfileStats;
  newlyUnlocked: string[];
}

export function createDefaultProfile(): PlayerProfileStats {
  return {
    playerName: '首席巫师',
    gamesPlayed: 0,
    gamesWon: 0,
    highestScore: 0,
    totalRoundsPlayed: 0,
    totalExactBids: 0,
    longestExactStreak: 0,
    bestZeroBidRounds: 0,
    perfectGames: 0,
    achievements: [],
    recentMatches: [],
    savedConfig: {
      ...DEFAULT_GAME_CONFIG,
      enabledSpecialCards: [...DEFAULT_GAME_CONFIG.enabledSpecialCards],
    },
    selectedPersonas: ['viktor', 'camilla', 'elene'],
    uiTheme: 'azure',
    language: 'zh',
    soundEnabled: true,
    soundVolume: 0.7,
  };
}

function getElectronBridge(): WizardElectronBridge | null {
  if (typeof window === 'undefined') return null;
  return window.wizardElectron ?? null;
}

function getWebStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function asNonNegInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeSavedConfig(raw: unknown): GameConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Partial<GameConfig>;
  const enabledSpecialCards = Array.isArray(candidate.enabledSpecialCards)
    ? candidate.enabledSpecialCards.filter(
        (card): card is SpecialCardKind =>
          typeof card === 'string' && VALID_SPECIAL_CARDS.has(card as SpecialCardKind)
      )
    : [...DEFAULT_GAME_CONFIG.enabledSpecialCards];

  const rawStyle = candidate.cardStyle;
  const cardStyle =
    rawStyle === 'original' || rawStyle === 'illustrated' || rawStyle === 'bgaClassic'
      ? rawStyle
      : DEFAULT_GAME_CONFIG.cardStyle;

  return {
    ...DEFAULT_GAME_CONFIG,
    ...candidate,
    cardStyle,
    enabledSpecialCards,
  };
}

function normalizeSelectedPersonas(raw: unknown, fallback: AiPersonaId[]): AiPersonaId[] {
  if (!Array.isArray(raw)) return [...fallback];
  const valid = raw.filter(
    (id): id is AiPersonaId =>
      typeof id === 'string' && VALID_PERSONA_IDS.has(id as AiPersonaId)
  );
  return valid.length > 0 ? valid : [...fallback];
}

function normalizeProfile(raw: unknown): PlayerProfileStats {
  const defaults = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return defaults;

  const data = raw as Partial<PlayerProfileStats>;
  const playerName =
    typeof data.playerName === 'string' && data.playerName.trim().length > 0
      ? data.playerName.trim().slice(0, 24)
      : defaults.playerName;

  const achievements = Array.isArray(data.achievements)
    ? Array.from(
        new Set(data.achievements.filter((id): id is string => typeof id === 'string'))
      )
    : [];

  const recentMatches = Array.isArray(data.recentMatches)
    ? data.recentMatches
        .filter(
          (item): item is MatchHistoryItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof item.gameId === 'string' &&
            typeof item.humanScore === 'number'
        )
        .slice(0, MAX_RECENT_MATCHES)
    : [];

  const rawVolume = asFiniteNumber(data.soundVolume, defaults.soundVolume);
  const soundVolume = Math.min(1, Math.max(0, rawVolume));

  return {
    playerName,
    gamesPlayed: asNonNegInt(data.gamesPlayed, defaults.gamesPlayed),
    gamesWon: asNonNegInt(data.gamesWon, defaults.gamesWon),
    highestScore: asFiniteNumber(data.highestScore, defaults.highestScore),
    totalRoundsPlayed: asNonNegInt(data.totalRoundsPlayed, defaults.totalRoundsPlayed),
    totalExactBids: asNonNegInt(data.totalExactBids, defaults.totalExactBids),
    longestExactStreak: asNonNegInt(data.longestExactStreak, defaults.longestExactStreak),
    bestZeroBidRounds: asNonNegInt(data.bestZeroBidRounds, defaults.bestZeroBidRounds),
    perfectGames: asNonNegInt(data.perfectGames, defaults.perfectGames),
    achievements,
    recentMatches,
    savedConfig: normalizeSavedConfig(data.savedConfig) ?? defaults.savedConfig,
    selectedPersonas: normalizeSelectedPersonas(
      data.selectedPersonas,
      defaults.selectedPersonas ?? ['viktor', 'camilla', 'elene']
    ),
    uiTheme:
      data.uiTheme === 'emerald' || data.uiTheme === 'azure'
        ? data.uiTheme
        : 'azure',
    language:
      data.language === 'en' || data.language === 'zh'
        ? data.language
        : 'zh',
    soundEnabled:
      typeof data.soundEnabled === 'boolean' ? data.soundEnabled : defaults.soundEnabled,
    soundVolume,
  };
}

function isValidGameState(raw: unknown): raw is GameState {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<GameState>;
  return (
    typeof candidate.gameId === 'string' &&
    typeof candidate.phase === 'string' &&
    Array.isArray(candidate.players) &&
    candidate.players.length > 0 &&
    Boolean(candidate.config) &&
    typeof candidate.config === 'object'
  );
}

function didWitnessDragonFairyInversion(state: GameState): boolean {
  if (state.lastCompletedTrick?.hadDragonFairyInversion) {
    return true;
  }

  if (state.roundTricks.some((trick) => trick.hadDragonFairyInversion)) {
    return true;
  }

  return state.actionLog.some((entry) => {
    const msg = entry.messageZh ?? '';
    if (msg.includes('以柔克刚')) return true;
    if (msg.includes('仙女') && msg.includes('巨龙')) return true;
    const lower = msg.toLowerCase();
    return lower.includes('fairy') && lower.includes('dragon');
  });
}

export async function loadProfile(): Promise<PlayerProfileStats> {
  const bridge = getElectronBridge();
  if (bridge) {
    try {
      const loaded = await bridge.loadProfile();
      return normalizeProfile(loaded);
    } catch {
      // Fall back to default profile if IPC fails
    }
  }

  const storage = getWebStorage();
  if (storage) {
    try {
      const raw = storage.getItem(PROFILE_STORAGE_KEY);
      if (raw) {
        return normalizeProfile(JSON.parse(raw));
      }
    } catch {
      // Corrupted JSON falls back cleanly to defaults
    }
  }

  return createDefaultProfile();
}

export async function saveProfile(profile: PlayerProfileStats): Promise<boolean> {
  const sanitized = normalizeProfile(profile);
  const bridge = getElectronBridge();
  if (bridge) {
    try {
      return await bridge.saveProfile(sanitized);
    } catch {
      return false;
    }
  }

  const storage = getWebStorage();
  if (!storage) return false;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(sanitized));
    return true;
  } catch {
    return false;
  }
}

export async function loadSavedGame(): Promise<GameState | null> {
  const bridge = getElectronBridge();
  if (bridge) {
    try {
      const loaded = await bridge.loadSavedGame();
      return isValidGameState(loaded) ? loaded : null;
    } catch {
      return null;
    }
  }

  const storage = getWebStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(ACTIVE_GAME_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveActiveGame(state: GameState | null): Promise<boolean> {
  const bridge = getElectronBridge();
  if (bridge) {
    try {
      return await bridge.saveActiveGame(state);
    } catch {
      return false;
    }
  }

  const storage = getWebStorage();
  if (!storage) return false;
  try {
    if (state === null) {
      storage.removeItem(ACTIVE_GAME_STORAGE_KEY);
    } else {
      storage.setItem(ACTIVE_GAME_STORAGE_KEY, JSON.stringify(state));
    }
    return true;
  } catch {
    return false;
  }
}

export async function recordFinishedGame(
  profile: PlayerProfileStats,
  finalState: GameState,
  localPlayerId?: string
): Promise<RecordFinishedGameResult> {
  const base = normalizeProfile(profile);

  // Prevent double-recording the same finished match (e.g., React StrictMode re-runs)
  if (base.recentMatches.some((item) => item.gameId === finalState.gameId)) {
    return { profile: base, newlyUnlocked: [] };
  }

  const human =
    (localPlayerId
      ? finalState.players.find((player) => player.id === localPlayerId)
      : undefined) ??
    finalState.players.find((player) => player.isHuman) ??
    finalState.players[0];
  if (!human) {
    return { profile: base, newlyUnlocked: [] };
  }

  const sortedPlayers = [...finalState.players].sort(
    (a, b) =>
      b.score - a.score ||
      b.totalExactBids - a.totalExactBids ||
      a.seatIndex - b.seatIndex
  );
  const topScore = sortedPlayers[0]?.score ?? human.score;
  const winner = sortedPlayers[0] ?? human;
  const humanWon = human.score === topScore;
  const humanRank =
    1 + finalState.players.filter((player) => player.score > human.score).length;

  let roundsPlayed = 0;
  let gameExactBids = 0;
  let gameZeroBidHits = 0;
  let maxStreakInGame = 0;
  let currentStreak = 0;

  for (const round of finalState.roundHistory) {
    const result = round.results.find((entry) => entry.playerId === human.id);
    if (!result) continue;
    roundsPlayed += 1;
    if (result.hit) {
      gameExactBids += 1;
      currentStreak += 1;
      if (currentStreak > maxStreakInGame) {
        maxStreakInGame = currentStreak;
      }
      if (result.bid === 0) {
        gameZeroBidHits += 1;
      }
    } else {
      currentStreak = 0;
    }
  }

  if (roundsPlayed === 0 && human.totalBidsMade > 0) {
    roundsPlayed = human.totalBidsMade;
    gameExactBids = human.totalExactBids;
    maxStreakInGame = human.streak;
  }

  const exactBidRate = roundsPlayed > 0 ? gameExactBids / roundsPlayed : 0;
  const isPerfectGame = roundsPlayed > 0 && gameExactBids === roundsPlayed;

  const matchItem: MatchHistoryItem = {
    gameId: finalState.gameId,
    playedAt: finalState.finishedAt ?? Date.now(),
    playerCount: finalState.config.playerCount,
    lengthMode: finalState.config.lengthMode,
    enableAnniversaryCards: finalState.config.enableAnniversaryCards,
    humanScore: human.score,
    humanRank,
    winnerName: winner.name,
    winnerScore: winner.score,
    exactBidRate,
    roundsPlayed,
  };

  const nextGamesPlayed = base.gamesPlayed + 1;
  const nextGamesWon = base.gamesWon + (humanWon ? 1 : 0);
  const nextHighestScore = Math.max(base.highestScore, human.score);
  const nextLongestExactStreak = Math.max(
    base.longestExactStreak,
    maxStreakInGame,
    human.streak
  );
  const nextZeroBidRounds = base.bestZeroBidRounds + gameZeroBidHits;
  const nextPerfectGames = base.perfectGames + (isPerfectGame ? 1 : 0);

  const achievementChecks: Array<{ id: string; unlocked: boolean }> = [
    { id: 'first_win', unlocked: nextGamesWon >= 1 },
    { id: 'exact_oracle', unlocked: roundsPlayed > 0 && exactBidRate >= 0.8 },
    { id: 'perfect_game', unlocked: isPerfectGame },
    { id: 'zero_master', unlocked: nextZeroBidRounds >= 5 },
    { id: 'streak_5', unlocked: nextLongestExactStreak >= 5 },
    {
      id: 'beat_viktor',
      unlocked:
        humanWon &&
        finalState.players.some(
          (player) => !player.isHuman && player.personaId === 'viktor'
        ),
    },
    { id: 'high_score_400', unlocked: human.score >= 400 },
    {
      id: 'anniversary_explorer',
      unlocked:
        finalState.config.enableAnniversaryCards &&
        finalState.config.enabledSpecialCards.length > 0,
    },
    {
      id: 'canadian_champ',
      unlocked: humanWon && finalState.config.evenBidRestriction === 'canadian',
    },
    {
      id: 'six_player_brawl',
      unlocked: humanWon && finalState.players.length === 6,
    },
    { id: 'veteran_10', unlocked: nextGamesPlayed >= 10 },
    { id: 'dragon_slayer', unlocked: didWitnessDragonFairyInversion(finalState) },
  ];

  const existingSet = new Set(base.achievements);
  const newlyUnlocked: string[] = [];

  for (const check of achievementChecks) {
    if (check.unlocked && !existingSet.has(check.id)) {
      existingSet.add(check.id);
      newlyUnlocked.push(check.id);
    }
  }

  const updatedProfile: PlayerProfileStats = {
    ...base,
    gamesPlayed: nextGamesPlayed,
    gamesWon: nextGamesWon,
    highestScore: nextHighestScore,
    totalRoundsPlayed: base.totalRoundsPlayed + roundsPlayed,
    totalExactBids: base.totalExactBids + gameExactBids,
    longestExactStreak: nextLongestExactStreak,
    bestZeroBidRounds: nextZeroBidRounds,
    perfectGames: nextPerfectGames,
    achievements: Array.from(existingSet),
    recentMatches: [matchItem, ...base.recentMatches].slice(0, MAX_RECENT_MATCHES),
  };

  await saveProfile(updatedProfile);

  return {
    profile: updatedProfile,
    newlyUnlocked,
  };
}
