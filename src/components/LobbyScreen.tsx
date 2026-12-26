import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Brain,
  Check,
  Clock,
  Crown,
  Eye,
  Feather,
  Flame,
  History,
  Layers,
  LayoutGrid,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Swords,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  ALL_SPECIAL_CARDS,
  type AiDifficulty,
  type AiPersonaId,
  type AiPersonaProfile,
  type BiddingVisibility,
  type EvenBidRestriction,
  type GameConfig,
  type GameLengthMode,
  type GameState,
  type PlayerProfileStats,
  type SpecialCardKind,
  type UiTheme,
} from '../engine/types';
import { SPECIAL_CARD_META } from '../engine/deck';
import {
  buildRoundSchedule,
  getDeckSize,
  getMaxCardsPerPlayer,
} from '../engine/variants';
import { ACHIEVEMENTS } from '../storage/persistence';
import { CharacterAvatar } from './CharacterAvatar';
import { SpecialCrest } from './SuitCrest';

export interface LobbyScreenProps {
  profile: PlayerProfileStats;
  savedGame: GameState | null;
  personas: AiPersonaProfile[];
  config: GameConfig;
  selectedPersonas: AiPersonaId[];
  uiTheme: UiTheme;
  onChangeUiTheme: (theme: UiTheme) => void;
  onUpdatePlayerName: (name: string) => void;
  onChangeConfig: (config: GameConfig) => void;
  onChangeSelectedPersonas: (personas: AiPersonaId[]) => void;
  onStartGame: () => void;
  onResumeGame: () => void;
  onDiscardSavedGame: () => void;
  onOpenCardGallery: () => void;
  onOpenRules: () => void;
  onOpenMultiplayer: () => void;
  onlineRoomCode?: string | null;
  onToggleSound: () => void;
  onChangeVolume: (v: number) => void;
}

const DIFFICULTY_STYLES: Record<AiDifficulty, string> = {
  master: 'border-[#f5dfab]/70 bg-[#4c2f0c] text-[#fff1c7]',
  hard: 'border-[#fca5a5]/60 bg-[#521518] text-[#fee2e2]',
  medium: 'border-[#93c5fd]/60 bg-[#152f59] text-[#dbeafe]',
  casual: 'border-[#86efac]/60 bg-[#104225] text-[#dcfce7]',
};

const TABLE_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  desc: string;
  priority: readonly AiPersonaId[];
}> = [
  {
    id: 'balanced',
    label: '标准均衡桌',
    desc: '攻守兼备，经典策略对弈',
    priority: ['viktor', 'camilla', 'elene', 'merlin', 'luna', 'felix'],
  },
  {
    id: 'grandmaster',
    label: '宗师试炼桌',
    desc: '高压博弈，硬核卡点试炼',
    priority: ['viktor', 'merlin', 'camilla', 'elene', 'felix', 'luna'],
  },
  {
    id: 'chaos',
    label: '欢脱乱斗桌',
    desc: '激进抢墩，充满戏剧反转',
    priority: ['felix', 'camilla', 'luna', 'merlin', 'elene', 'viktor'],
  },
  {
    id: 'casual',
    label: '轻松热身桌',
    desc: '节奏温和，适合熟悉变体',
    priority: ['luna', 'elene', 'felix', 'merlin', 'camilla', 'viktor'],
  },
];

const LENGTH_MODE_OPTIONS: ReadonlyArray<{
  id: GameLengthMode;
  label: string;
  sublabel: string;
}> = [
  { id: 'standard', label: '标准完整局', sublabel: '1张至满张' },
  { id: 'amigoTournament', label: 'AMIGO 锦标赛 (10轮)', sublabel: '官方赛制' },
  { id: 'special6', label: 'BGA 精选 6 轮', sublabel: '中盘精华' },
  { id: 'first5', label: '前 5 轮快速', sublabel: '1-5 张热身' },
  { id: 'first7', label: '前 7 轮进阶', sublabel: '1-7 张轻量' },
  { id: 'custom', label: '自定义', sublabel: '自选轮次' },
];

const LENGTH_SHORT_NAMES: Record<GameLengthMode, string> = {
  standard: '标准',
  amigoTournament: '锦标赛',
  special6: '精选',
  first5: '快速',
  first7: '进阶',
  custom: '自定义',
};

const BIDDING_VISIBILITY_OPTIONS: ReadonlyArray<{
  id: BiddingVisibility;
  label: string;
  desc: string;
}> = [
  { id: 'open', label: '标准公开叫分', desc: '顺时针依次公开报墩' },
  {
    id: 'hidden',
    label: 'BGA 隐藏叫分（同时亮出）',
    desc: '全员暗叫，第一墩前亮牌',
  },
  {
    id: 'secret',
    label: 'BGA 绝密叫分（轮末揭晓）',
    desc: '全程隐藏，轮末结算揭晓',
  },
];

const EVEN_BID_OPTIONS: ReadonlyArray<{
  id: EvenBidRestriction;
  label: string;
  desc: string;
}> = [
  { id: 'none', label: '经典无限制', desc: '总叫墩可等于本轮墩数' },
  { id: 'plusMinus1', label: 'BGA ±1 不可相等', desc: '末位庄家禁叫凑平数' },
  {
    id: 'canadian',
    label: '官方加拿大规则',
    desc: '仅独自领跑庄家受限，0 永不禁止',
  },
];

function renderAchievementIcon(iconName: string, className = 'h-4 w-4 shrink-0') {
  switch (iconName) {
    case 'Trophy':
      return <Trophy className={className} />;
    case 'Eye':
      return <Eye className={className} />;
    case 'Sparkles':
      return <Sparkles className={className} />;
    case 'Feather':
      return <Feather className={className} />;
    case 'Flame':
      return <Flame className={className} />;
    case 'Crown':
      return <Crown className={className} />;
    case 'Award':
      return <Award className={className} />;
    case 'Wand2':
      return <Wand2 className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Swords':
      return <Swords className={className} />;
    case 'BookOpen':
      return <BookOpen className={className} />;
    default:
      return <Star className={className} />;
  }
}

function formatDateShort(ts: number): string {
  try {
    const d = new Date(ts);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${hh}:${mm}`;
  } catch {
    return '—';
  }
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  profile,
  savedGame,
  personas,
  config,
  selectedPersonas,
  uiTheme,
  onChangeUiTheme,
  onUpdatePlayerName,
  onChangeConfig,
  onChangeSelectedPersonas,
  onStartGame,
  onResumeGame,
  onDiscardSavedGame,
  onOpenCardGallery,
  onOpenRules,
  onOpenMultiplayer,
  onlineRoomCode,
  onToggleSound,
  onChangeVolume,
}) => {
  const [careerOpen, setCareerOpen] = useState(false);
  const [careerTab, setCareerTab] = useState<'achievements' | 'history'>('achievements');
  const [hoveredSpecial, setHoveredSpecial] = useState<SpecialCardKind>('dragon');

  useEffect(() => {
    if (!careerOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setCareerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [careerOpen]);

  const neededOpponents = config.playerCount - 1;
  const deckSize = getDeckSize(config);
  const maxCardsPerPlayer = getMaxCardsPerPlayer(config);
  const roundSchedule = useMemo(() => buildRoundSchedule(config), [config]);

  const validPersonaIds = useMemo(
    () => new Set(personas.map((p) => p.id)),
    [personas]
  );

  const normalizedSelected = useMemo(
    () =>
      selectedPersonas.filter(
        (id, idx, arr) => validPersonaIds.has(id) && arr.indexOf(id) === idx
      ),
    [selectedPersonas, validPersonaIds]
  );

  const isRosterReady = normalizedSelected.length === neededOpponents;

  // Custom range helper values
  const activeCustomRounds =
    config.customRounds && config.customRounds.length > 0
      ? config.customRounds
      : roundSchedule;
  const customStart = activeCustomRounds[0] ?? 1;
  const customEnd = activeCustomRounds[activeCustomRounds.length - 1] ?? Math.min(10, maxCardsPerPlayer);

  const handlePlayerCountChange = (count: 3 | 4 | 5 | 6) => {
    const nextConfig: GameConfig = { ...config, playerCount: count };
    onChangeConfig(nextConfig);

    const targetOpponents = count - 1;
    let nextRoster = [...normalizedSelected];
    if (nextRoster.length > targetOpponents) {
      nextRoster = nextRoster.slice(0, targetOpponents);
    } else if (nextRoster.length < targetOpponents) {
      for (const p of personas) {
        if (nextRoster.length >= targetOpponents) break;
        if (!nextRoster.includes(p.id)) {
          nextRoster.push(p.id);
        }
      }
    }
    onChangeSelectedPersonas(nextRoster);
  };

  const handleApplyPreset = (priority: readonly AiPersonaId[]) => {
    const picked = priority
      .filter((id) => validPersonaIds.has(id))
      .slice(0, neededOpponents);
    for (const p of personas) {
      if (picked.length >= neededOpponents) break;
      if (!picked.includes(p.id)) picked.push(p.id);
    }
    onChangeSelectedPersonas(picked);
  };

  const handleTogglePersona = (personaId: AiPersonaId) => {
    const idx = normalizedSelected.indexOf(personaId);
    if (idx >= 0) {
      const next = normalizedSelected.filter((id) => id !== personaId);
      onChangeSelectedPersonas(next);
      return;
    }

    if (normalizedSelected.length < neededOpponents) {
      onChangeSelectedPersonas([...normalizedSelected, personaId]);
    } else {
      // One-click swap: replace the last seated opponent smoothly
      onChangeSelectedPersonas([
        ...normalizedSelected.slice(0, neededOpponents - 1),
        personaId,
      ]);
    }
  };

  const handleAutoFillRoster = () => {
    const next = [...normalizedSelected];
    for (const p of personas) {
      if (next.length >= neededOpponents) break;
      if (!next.includes(p.id)) next.push(p.id);
    }
    onChangeSelectedPersonas(next);
  };

  const handleLengthModeChange = (mode: GameLengthMode) => {
    if (mode === 'custom') {
      const initial =
        config.customRounds && config.customRounds.length > 0
          ? config.customRounds
          : buildRoundSchedule({ ...config, lengthMode: 'amigoTournament' });
      onChangeConfig({
        ...config,
        lengthMode: 'custom',
        customRounds: initial,
      });
    } else {
      onChangeConfig({ ...config, lengthMode: mode });
    }
  };

  const updateCustomRange = (startVal: number, endVal: number) => {
    const clampedStart = Math.max(1, Math.min(maxCardsPerPlayer, startVal));
    const clampedEnd = Math.max(clampedStart, Math.min(maxCardsPerPlayer, endVal));
    const rounds: number[] = [];
    for (let r = clampedStart; r <= clampedEnd; r += 1) {
      rounds.push(r);
    }
    onChangeConfig({
      ...config,
      lengthMode: 'custom',
      customRounds: rounds,
    });
  };

  const toggleCustomRoundCardCount = (n: number) => {
    const current = new Set(activeCustomRounds);
    if (current.has(n)) {
      if (current.size <= 1) return; // Always keep at least 1 round
      current.delete(n);
    } else {
      current.add(n);
    }
    const sorted = Array.from(current).sort((a, b) => a - b);
    onChangeConfig({
      ...config,
      lengthMode: 'custom',
      customRounds: sorted,
    });
  };

  const handleToggleSpecialCard = (kind: SpecialCardKind) => {
    setHoveredSpecial(kind);
    const hasCard = config.enabledSpecialCards.includes(kind);
    if (!config.enableAnniversaryCards) {
      // Turning on a specific chip auto-enables expansion with that chip included
      const nextCards = hasCard
        ? [...config.enabledSpecialCards]
        : [...config.enabledSpecialCards, kind];
      onChangeConfig({
        ...config,
        enableAnniversaryCards: true,
        enabledSpecialCards: nextCards.length > 0 ? nextCards : [kind],
      });
      return;
    }

    const nextCards = hasCard
      ? config.enabledSpecialCards.filter((item) => item !== kind)
      : [...config.enabledSpecialCards, kind];

    if (nextCards.length === 0) {
      onChangeConfig({
        ...config,
        enableAnniversaryCards: false,
        enabledSpecialCards: [...ALL_SPECIAL_CARDS],
      });
    } else {
      onChangeConfig({
        ...config,
        enabledSpecialCards: nextCards,
      });
    }
  };

  // Career stats derivations
  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100)
      : 0;
  const exactAccuracy =
    profile.totalRoundsPlayed > 0
      ? Math.round((profile.totalExactBids / profile.totalRoundsPlayed) * 100)
      : 0;
  const unlockedSet = useMemo(
    () => new Set(profile.achievements),
    [profile.achievements]
  );

  // Saved game summary derivations
  const savedHumanScore =
    savedGame?.players.find((p) => p.isHuman)?.score ?? 0;

  // CTA summary label
  const ctaSummary = `${config.playerCount}人局 · ${LENGTH_SHORT_NAMES[config.lengthMode]}${roundSchedule.length}轮 · ${
    config.enableAnniversaryCards
      ? `25周年${deckSize}张`
      : `经典${deckSize}张`
  }`;

  const activeSpecialHint = SPECIAL_CARD_META[hoveredSpecial];

  return (
    <div className="baize-surface flex h-screen w-full flex-col overflow-hidden text-[#f4ecd8]">
      {/* Top Salon Masthead */}
      <header className="walnut-surface z-20 shrink-0 border-b border-[#c99c4a]/55 px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          {/* Emblem & Title */}
          <div className="flex items-center gap-3">
            <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#e2be76]/80 bg-[#160f0a] p-0.5 shadow-[0_4px_12px_rgba(0,0,0,0.55)]">
              <img
                src="./assets/app-icon.png"
                alt="WizardCard 徽章"
                draggable={false}
                className="h-full w-full rounded-[9px] object-cover"
              />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold tracking-wide text-[#f5dfab] sm:text-xl">
                WizardCard · 巫师牌
              </h1>
              <p className="text-[11px] text-[#cbb894] sm:text-xs">
                官方标准 · BGA 全变体 · 25周年纪念扩展 · 单机策略 AI &amp; 好友联机牌桌
              </p>
            </div>
          </div>

          {/* Right Utility Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Page Theme Switcher: Azure Light Minimal vs Emerald Classic */}
            <div
              role="group"
              aria-label="页面主题风格切换"
              className="inline-flex items-center rounded-lg border border-[#c99c4a]/50 bg-[#18100a] p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => onChangeUiTheme('azure')}
                title="浅蓝白色极简页面风格"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-all ${
                  uiTheme === 'azure'
                    ? 'bg-[#3b2912] text-[#fff4d4] shadow-sm'
                    : 'text-[#cbb894] hover:text-[#f5dfab]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>浅蓝极简</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeUiTheme('emerald')}
                title="保留原翡翠典藏桌面风格"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-all ${
                  uiTheme === 'emerald'
                    ? 'bg-[#3b2912] text-[#fff4d4] shadow-sm'
                    : 'text-[#cbb894] hover:text-[#f5dfab]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>翡翠典藏</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2be76]/75 bg-[#1b3a2e] px-3 py-1.5 text-xs font-bold text-[#fff4d4] transition-colors hover:border-[#fff1c2] hover:bg-[#244e3e]"
            >
              <Users className="h-3.5 w-3.5 text-[#fde68a]" />
              <span>{onlineRoomCode ? `联机房 ${onlineRoomCode}` : '好友联机'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCardGallery}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/55 bg-[#251810] px-3 py-1.5 text-xs font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#352317]"
            >
              <Layers className="h-3.5 w-3.5 text-[#e2be76]" />
              <span>卡牌图鉴</span>
            </button>

            <button
              type="button"
              onClick={onOpenRules}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/55 bg-[#251810] px-3 py-1.5 text-xs font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#352317]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#e2be76]" />
              <span>规则图鉴</span>
            </button>

            <button
              type="button"
              onClick={() => setCareerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/55 bg-[#251810] px-3 py-1.5 text-xs font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#352317]"
            >
              <Trophy className="h-3.5 w-3.5 text-[#e2be76]" />
              <span>生涯与成就</span>
              <span className="rounded bg-[#442d13] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#f5dfab]">
                {profile.achievements.length}/{ACHIEVEMENTS.length}
              </span>
            </button>

            {/* Sound & Volume */}
            <div className="flex items-center gap-2 rounded-lg border border-[#c99c4a]/40 bg-[#150e09] px-2.5 py-1.5">
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={profile.soundEnabled ? '关闭音效' : '开启音效'}
                className="text-[#e2be76] transition-colors hover:text-[#fff3cf]"
              >
                {profile.soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[#8b745d]" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={profile.soundEnabled ? profile.soundVolume : 0}
                onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
                aria-label="主音量"
                className="h-1.5 w-16 cursor-pointer accent-[#d8ab54] sm:w-20"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main Scrollable Salon Workspace */}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4">
          {/* Resume Saved Game Banner */}
          {savedGame && (
            <section className="walnut-surface brass-frame flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[#e2be76]/80 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#f5dfab]/75 bg-[#382510] text-[#f5dfab]">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-sm font-bold text-[#f5dfab] sm:text-base">
                      检测到未完成的牌桌存档
                    </h2>
                    <span className="rounded bg-[#113128] px-2 py-0.5 font-mono-num text-xs font-bold text-[#86efac]">
                      第 {savedGame.roundIndex + 1}/{savedGame.roundSchedule.length} 轮 ·{' '}
                      {savedGame.config.playerCount}人局 · 当前得分 {savedHumanScore}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#cbb894]">
                    {LENGTH_SHORT_NAMES[savedGame.config.lengthMode]}模式
                    {savedGame.config.enableAnniversaryCards
                      ? ` · 25周年扩展 (${savedGame.config.enabledSpecialCards.length}张)`
                      : ' · 经典60张牌堆'}
                    {' · '}随时可无缝恢复牌局
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-primary-cta="true"
                  onClick={onResumeGame}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#fff0be] px-4 py-2 font-display text-xs font-bold text-[#1a1109] shadow-md transition-transform hover:brightness-105 active:scale-[0.98] sm:text-sm"
                  style={{
                    background:
                      'linear-gradient(180deg, #f5dfab 0%, #d8ab54 58%, #b5842e 100%)',
                  }}
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>继续未完牌局</span>
                </button>
                <button
                  type="button"
                  onClick={onDiscardSavedGame}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#fca5a5]/45 bg-[#461517] px-3.5 py-2 text-xs font-semibold text-[#fecaca] transition-colors hover:bg-[#5d1b1e] sm:text-sm"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>放弃存档</span>
                </button>
              </div>
            </section>
          )}

          {/* Two-Column Guild Salon Workspace */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
            {/* LEFT COLUMN: Player Identity, Seat Count & AI Persona Roster */}
            <section className="walnut-surface brass-frame flex flex-col gap-4 rounded-2xl p-4 sm:p-5 lg:col-span-5">
              {/* Section Heading */}
              <div className="flex items-center justify-between border-b border-[#c99c4a]/35 pb-2.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#e2be76]" />
                  <h2 className="font-display text-base font-bold text-[#f5dfab]">
                    牌桌人数与 AI 策略对手
                  </h2>
                </div>
                <span className="rounded-full border border-[#c99c4a]/45 bg-[#120b07] px-2.5 py-0.5 font-mono-num text-xs font-bold text-[#e2be76]">
                  已入座 {normalizedSelected.length}/{neededOpponents}
                </span>
              </div>

              {/* Player Name Input */}
              <div className="flex items-center gap-3 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/85 p-3">
                <CharacterAvatar
                  avatarKey="player"
                  name={profile.playerName}
                  accentColor="#eab308"
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="lobby-player-name"
                    className="block text-[11px] font-semibold text-[#cbb894]"
                  >
                    你的法师称号（#1 席位）
                  </label>
                  <input
                    id="lobby-player-name"
                    type="text"
                    maxLength={20}
                    value={profile.playerName}
                    onChange={(e) => onUpdatePlayerName(e.target.value)}
                    placeholder="输入你的称呼..."
                    className="mt-1 w-full rounded-lg border border-[#c99c4a]/45 bg-[#1e150e] px-2.5 py-1.5 text-sm font-semibold text-[#faf3e2] placeholder:text-[#7c6a58] focus:border-[#f5dfab] focus:outline-none"
                  />
                </div>
              </div>

              {/* Player Count Selector */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#d9c7a3]">
                    对局人数与标准满局轮次
                  </span>
                  <span className="font-mono-num text-[11px] text-[#a89677]">
                    当前牌堆 {deckSize} 张
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {([3, 4, 5, 6] as const).map((count) => {
                    const active = config.playerCount === count;
                    const standardRounds = Math.floor(deckSize / count);
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => handlePlayerCountChange(count)}
                        className={`flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-all ${
                          active
                            ? 'border-[#f5dfab] bg-[#3b2912] text-[#fff4d4] shadow-[0_0_0_1px_rgba(245,223,171,0.5)]'
                            : 'border-[#c99c4a]/35 bg-[#140d09] text-[#d3c2a3] hover:border-[#c99c4a]/70 hover:bg-[#23170f]'
                        }`}
                      >
                        <span className="font-display text-sm font-bold">
                          {count}人 · {standardRounds}轮
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Table Presets */}
              <div>
                <div className="mb-1.5 text-xs font-semibold text-[#d9c7a3]">
                  一键快捷牌桌阵容
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {TABLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset.priority)}
                      title={preset.desc}
                      className="rounded-lg border border-[#c99c4a]/40 bg-[#170f0a] px-2 py-1.5 text-xs font-semibold text-[#e6d5b3] transition-colors hover:border-[#e2be76] hover:bg-[#2b1d12] hover:text-[#fff4d4]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Roster Status Warning if underfilled */}
              {!isRosterReady && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#eab308]/55 bg-[#3b290c]/85 px-3 py-2 text-xs text-[#fef08a]">
                  <span>
                    还需选择{' '}
                    <strong className="font-mono-num">
                      {neededOpponents - normalizedSelected.length}
                    </strong>{' '}
                    位 AI 对手方可开局
                  </span>
                  <button
                    type="button"
                    onClick={handleAutoFillRoster}
                    className="rounded-md bg-[#e2be76] px-2 py-1 font-bold text-[#1c1208] hover:brightness-105"
                  >
                    自动补齐
                  </button>
                </div>
              )}

              {/* All 6 AI Personas Roster */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {personas.map((persona) => {
                  const seatIdx = normalizedSelected.indexOf(persona.id);
                  const isSelected = seatIdx >= 0;
                  const seatOrder = seatIdx + 2; // Seat #1 is human

                  return (
                    <button
                      key={persona.id}
                      type="button"
                      onClick={() => handleTogglePersona(persona.id)}
                      className={`group relative flex flex-col gap-2 rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? 'border-[#e2be76] bg-[#16362c]/95 shadow-[0_6px_16px_rgba(0,0,0,0.45)]'
                          : 'border-[#c99c4a]/30 bg-[#150e0a]/90 opacity-85 hover:border-[#c99c4a]/65 hover:bg-[#1e150e] hover:opacity-100'
                      }`}
                    >
                      {/* Seat Badge */}
                      {isSelected && (
                        <span className="absolute top-2 right-2 inline-flex items-center gap-0.5 rounded-full border border-[#fff0be]/85 bg-[#d8ab54] px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#1a1109] shadow-sm">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />#{seatOrder}
                        </span>
                      )}

                      <div className="flex items-center gap-2.5 pr-10">
                        <CharacterAvatar
                          avatarKey={persona.id}
                          name={persona.nameZh}
                          accentColor={persona.accentColor}
                          size="md"
                          isActive={isSelected}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-sm font-bold text-[#faf3e2]">
                              {persona.nameZh}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold leading-none ${DIFFICULTY_STYLES[persona.difficulty]}`}
                            >
                              {persona.difficultyLabelZh}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#cbb894]">
                            {persona.titleZh}
                          </div>
                        </div>
                      </div>

                      <p className="line-clamp-2 text-[11px] leading-relaxed text-[#d7ccb8]">
                        {persona.summaryZh}
                      </p>

                      <div className="flex flex-wrap gap-1">
                        {persona.strategyTagsZh.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              isSelected
                                ? 'bg-[#0e261f] text-[#b9e6cf]'
                                : 'bg-[#251a12] text-[#cbb894]'
                            }`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* RIGHT COLUMN: BGA Variants, 25th Anniversary Expansion & Experience */}
            <section className="walnut-surface brass-frame flex flex-col gap-4 rounded-2xl p-4 sm:p-5 lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#c99c4a]/35 pb-2.5">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-[#e2be76]" />
                  <h2 className="font-display text-base font-bold text-[#f5dfab]">
                    BGA 对局规则与变体配置
                  </h2>
                </div>
                <span className="font-mono-num text-xs text-[#cbb894]">
                  共 {roundSchedule.length} 轮 · 上限 {maxCardsPerPlayer} 张/人
                </span>
              </div>

              {/* 1. Game Length Mode + Round Schedule Preview */}
              <div className="space-y-2.5 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/80 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#f5dfab]">
                    牌局长度与发牌节奏
                  </span>
                  <span className="text-[11px] text-[#b9a682]">
                    实时同步每轮发牌数
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {LENGTH_MODE_OPTIONS.map((opt) => {
                    const active = config.lengthMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleLengthModeChange(opt.id)}
                        className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                          active
                            ? 'border-[#f5dfab] bg-[#16382e] text-[#fff4d4]'
                            : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#d6c5a3] hover:border-[#c99c4a]/65 hover:bg-[#261911]'
                        }`}
                      >
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span className="mt-0.5 text-[10px] opacity-80">
                          {opt.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Round Builder */}
                {config.lengthMode === 'custom' && (
                  <div className="space-y-2.5 rounded-lg border border-[#c99c4a]/40 bg-[#0d221c]/85 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-[#d9c7a3]">
                          <span>起始张数</span>
                          <input
                            type="number"
                            min={1}
                            max={maxCardsPerPlayer}
                            value={customStart}
                            onChange={(e) =>
                              updateCustomRange(
                                Number(e.target.value) || 1,
                                Math.max(Number(e.target.value) || 1, customEnd)
                              )
                            }
                            className="w-14 rounded border border-[#c99c4a]/50 bg-[#150e09] px-2 py-0.5 font-mono-num text-xs text-[#f5dfab]"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 text-[#d9c7a3]">
                          <span>结束张数</span>
                          <input
                            type="number"
                            min={customStart}
                            max={maxCardsPerPlayer}
                            value={customEnd}
                            onChange={(e) =>
                              updateCustomRange(
                                customStart,
                                Number(e.target.value) || maxCardsPerPlayer
                              )
                            }
                            className="w-14 rounded border border-[#c99c4a]/50 bg-[#150e09] px-2 py-0.5 font-mono-num text-xs text-[#f5dfab]"
                          />
                        </label>
                      </div>
                      <span className="text-[11px] text-[#9eb5ac]">
                        也可直接点选下方张数增删轮次
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(
                        { length: maxCardsPerPlayer },
                        (_, idx) => idx + 1
                      ).map((n) => {
                        const included = activeCustomRounds.includes(n);
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => toggleCustomRoundCardCount(n)}
                            className={`h-7 min-w-[30px] rounded-md border px-1.5 font-mono-num text-xs font-bold transition-colors ${
                              included
                                ? 'border-[#f5dfab] bg-[#d8ab54] text-[#1a1109]'
                                : 'border-[#c99c4a]/35 bg-[#140d09] text-[#a89677] hover:border-[#c99c4a]/70'
                            }`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Live Round Schedule Preview Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] font-semibold text-[#cbb894]">
                    每轮张数预览：
                  </span>
                  {roundSchedule.map((cards, idx) => (
                    <span
                      key={`${idx}-${cards}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/40 bg-[#0e261f] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#e6dfd1]"
                    >
                      <span className="text-[10px] text-[#a7c2b7]">
                        R{idx + 1}
                      </span>
                      <span className="text-[#f5dfab]">{cards}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* 2. Bidding Visibility & Even-Bid Restriction */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {/* Bidding Visibility */}
                <div className="space-y-2 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/80 p-3.5">
                  <div className="text-xs font-bold text-[#f5dfab]">
                    叫分可见性
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {BIDDING_VISIBILITY_OPTIONS.map((opt) => {
                      const active = config.biddingVisibility === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig({ ...config, biddingVisibility: opt.id })
                          }
                          className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#f5dfab] bg-[#16382e] text-[#fff4d4]'
                              : 'border-[#c99c4a]/25 bg-[#19110c] text-[#d6c5a3] hover:border-[#c99c4a]/60'
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.label}</span>
                          <span className="mt-0.5 text-[10px] opacity-80">
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Total Bid Restriction */}
                <div className="space-y-2 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/80 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#f5dfab]">
                      总叫分限制
                    </span>
                    {config.biddingVisibility !== 'open' && (
                      <span className="text-[10px] text-[#eab308]">
                        仅公开叫分生效
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {EVEN_BID_OPTIONS.map((opt) => {
                      const active = config.evenBidRestriction === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeConfig({
                              ...config,
                              evenBidRestriction: opt.id,
                            })
                          }
                          className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#f5dfab] bg-[#16382e] text-[#fff4d4]'
                              : 'border-[#c99c4a]/25 bg-[#19110c] text-[#d6c5a3] hover:border-[#c99c4a]/60'
                          }`}
                        >
                          <span className="text-xs font-bold">{opt.label}</span>
                          <span className="mt-0.5 text-[10px] opacity-80">
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3. Advanced Rule Toggles */}
              <div className="space-y-2 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/80 p-3.5">
                <div className="text-xs font-bold text-[#f5dfab]">
                  进阶规则开关
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    {
                      key: 'foresightRound1' as const,
                      label: 'BGA 预见变体（第1轮盲牌，看对手明牌叫分）',
                      checked: config.foresightRound1,
                    },
                    {
                      key: 'dealerWizardAllowNoTrump' as const,
                      label: '翻出巫师允许选无王牌',
                      checked: config.dealerWizardAllowNoTrump,
                    },
                    {
                      key: 'jesterThenWizardSetsSuit' as const,
                      label: '小丑首出接巫师后延续定花色（BGA/AMIGO标准）',
                      checked: config.jesterThenWizardSetsSuit,
                    },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#c99c4a]/25 bg-[#19110c] px-3 py-2 transition-colors hover:border-[#c99c4a]/60"
                    >
                      <span className="text-xs font-medium text-[#ede3d0]">
                        {item.label}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.checked}
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            [item.key]: !item.checked,
                          })
                        }
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                          item.checked
                            ? 'border-[#f5dfab] bg-[#15803d]'
                            : 'border-[#7d5c24]/60 bg-[#2a1d14]'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-[#faf3e2] shadow transition-transform ${
                            item.checked ? 'translate-x-4' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </label>
                  ))}
                </div>
              </div>

              {/* 4. 25th Anniversary Special Cards Expansion */}
              <div className="space-y-2.5 rounded-xl border border-[#c99c4a]/40 bg-[#120c08]/85 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wand2 className="h-4 w-4 text-[#e2be76]" />
                    <span className="text-xs font-bold text-[#f5dfab]">
                      25 周年纪念特殊牌扩展
                    </span>
                    <span className="rounded bg-[#2b1f12] px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#e2be76]">
                      {config.enableAnniversaryCards
                        ? `已启用 +${config.enabledSpecialCards.length} 张`
                        : '经典 60 张'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {config.enableAnniversaryCards && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConfig({
                            ...config,
                            enabledSpecialCards: [...ALL_SPECIAL_CARDS],
                          })
                        }
                        className="text-[11px] font-semibold text-[#cbb894] underline decoration-[#c99c4a]/50 hover:text-[#f5dfab]"
                      >
                        全选7张
                      </button>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.enableAnniversaryCards}
                      onClick={() =>
                        onChangeConfig({
                          ...config,
                          enableAnniversaryCards: !config.enableAnniversaryCards,
                          enabledSpecialCards:
                            config.enabledSpecialCards.length > 0
                              ? config.enabledSpecialCards
                              : [...ALL_SPECIAL_CARDS],
                        })
                      }
                      className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors ${
                        config.enableAnniversaryCards
                          ? 'border-[#f5dfab] bg-[#c99c4a]'
                          : 'border-[#7d5c24]/60 bg-[#2a1d14]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-[#1a1109] shadow transition-transform ${
                          config.enableAnniversaryCards
                            ? 'translate-x-5 bg-[#fff8e1]'
                            : 'translate-x-0.5 bg-[#cbb894]'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* 7 Clickable Special Card Chips */}
                <div className="flex flex-wrap gap-2">
                  {ALL_SPECIAL_CARDS.map((kind) => {
                    const meta = SPECIAL_CARD_META[kind];
                    const active =
                      config.enableAnniversaryCards &&
                      config.enabledSpecialCards.includes(kind);
                    return (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => handleToggleSpecialCard(kind)}
                        onMouseEnter={() => setHoveredSpecial(kind)}
                        onFocus={() => setHoveredSpecial(kind)}
                        title={meta.shortRuleZh}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                          active
                            ? 'border-[#f5dfab] bg-[#17392e] text-[#fff4d4] shadow-sm'
                            : 'border-[#c99c4a]/30 bg-[#1a120c] text-[#b4a182] opacity-75 hover:border-[#c99c4a]/70 hover:opacity-100'
                        }`}
                      >
                        <SpecialCrest kind={kind} size={15} />
                        <span>{meta.nameZh}</span>
                        <span className="rounded bg-black/30 px-1 py-0.5 font-mono-num text-[10px] text-[#e2be76]">
                          {meta.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Rule Hint Strip */}
                <div className="flex items-start gap-2 rounded-lg border border-[#c99c4a]/25 bg-[#0d221c]/85 px-3 py-2 text-xs">
                  <SpecialCrest
                    kind={hoveredSpecial}
                    size={16}
                    className="mt-0.5 shrink-0"
                  />
                  <div className="text-[#dce7e2]">
                    <span className="font-bold text-[#f5dfab]">
                      {activeSpecialHint.nameZh}（{activeSpecialHint.nameEn}）：
                    </span>
                    <span>{activeSpecialHint.shortRuleZh}</span>
                  </div>
                </div>
              </div>

              {/* 5. Tabletop Experience Preferences */}
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#c99c4a]/30 bg-[#120c08]/80 p-3.5 sm:grid-cols-3">
                {/* Card Style */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#cbb894]">
                    <LayoutGrid className="h-3.5 w-3.5 text-[#e2be76]" />
                    <span>牌面风格</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'original', label: '原版', title: 'AMIGO 1996 原版 60 张实绘牌面' },
                        { id: 'illustrated', label: '典藏', title: '奇幻绘本重绘牌面' },
                        { id: 'bgaClassic', label: '极清', title: 'BGA 高对比竞技牌面' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.title}
                        onClick={() =>
                          onChangeConfig({ ...config, cardStyle: opt.id })
                        }
                        className={`rounded-lg border px-1.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          config.cardStyle === opt.id
                            ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                            : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Speed */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#cbb894]">
                    <Clock className="h-3.5 w-3.5 text-[#e2be76]" />
                    <span>AI 节奏</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'fast', label: '极速' },
                        { id: 'normal', label: '标准' },
                        { id: 'thoughtful', label: '思考感' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onChangeConfig({ ...config, aiSpeed: opt.id })
                        }
                        className={`rounded-lg border px-1.5 py-1.5 text-xs font-semibold transition-colors ${
                          config.aiSpeed === opt.id
                            ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                            : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* AI Thought Inspector */}
                <div>
                  <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#cbb894]">
                    <Brain className="h-3.5 w-3.5 text-[#e2be76]" />
                    <span>AI 思路透视</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        { val: true, label: '开启' },
                        { val: false, label: '关闭' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={String(opt.val)}
                        type="button"
                        onClick={() =>
                          onChangeConfig({ ...config, showAiThoughts: opt.val })
                        }
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                          config.showAiThoughts === opt.val
                            ? 'border-[#f5dfab] bg-[#362611] text-[#fff4d4]'
                            : 'border-[#c99c4a]/30 bg-[#1a110b] text-[#cbb894] hover:border-[#c99c4a]/65'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Sticky Burnished-Gold Launch Footer Bar (Always visible without scrolling) */}
      <footer className="walnut-surface z-20 shrink-0 border-t border-[#c99c4a]/50 px-4 py-2.5 shadow-[0_-6px_24px_rgba(0,0,0,0.45)] sm:px-6">
        <div className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md border border-[#c99c4a]/40 bg-[#122a23] px-2.5 py-1 font-display text-xs font-bold text-[#f5dfab]">
              {ctaSummary}
            </span>
            <span className="hidden text-xs text-[#cbb894] md:inline">
              对阵：{normalizedSelected.map((id) => personas.find((p) => p.id === id)?.nameZh ?? id).join(' · ')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#c99c4a]/65 bg-[#172e26] px-4 py-2.5 text-sm font-bold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#204236]"
            >
              <Users className="h-4 w-4 text-[#fde68a]" />
              <span>{onlineRoomCode ? `回到房间 ${onlineRoomCode}` : '邀请好友联机'}</span>
            </button>

            <button
              type="button"
              data-primary-cta="true"
              disabled={!isRosterReady}
              onClick={onStartGame}
              className={`inline-flex items-center gap-2 rounded-xl border px-7 py-2.5 font-display text-base font-bold tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-all ${
                isRosterReady
                  ? 'border-[#fff1c2] text-[#1a1109] hover:brightness-105 active:scale-[0.98]'
                  : 'cursor-not-allowed border-[#5e4d3e] bg-[#2a1f17] text-[#857463] opacity-65'
              }`}
              style={
                isRosterReady
                  ? {
                      background:
                        'linear-gradient(180deg, #f8e5b4 0%, #dca94c 55%, #b38028 100%)',
                    }
                  : undefined
              }
            >
              <Play className="h-4 w-4 fill-current" />
              <span>单机发牌开局</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Integrated Career Stats & Achievements Modal */}
      {careerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="生涯战绩与成就殿堂"
          onClick={() => setCareerOpen(false)}
        >
          <div
            className="walnut-surface brass-frame flex max-h-[88vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#c99c4a]/45 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <CharacterAvatar
                  avatarKey="player"
                  name={profile.playerName}
                  accentColor="#eab308"
                  size="sm"
                />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#f5dfab]">
                    {profile.playerName} · 生涯战绩与成就殿堂
                  </h2>
                  <p className="text-xs text-[#cbb894]">
                    已解锁 {profile.achievements.length} / {ACHIEVEMENTS.length} 项荣誉徽章
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCareerOpen(false)}
                aria-label="关闭生涯窗口"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#c99c4a]/45 bg-[#1b120c] text-[#e2be76] hover:bg-[#2d1e14]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-2.5 border-b border-[#c99c4a]/30 bg-[#120b07]/90 px-5 py-3.5 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: '累计对局', value: `${profile.gamesPlayed} 场` },
                {
                  label: '胜场 / 胜率',
                  value: `${profile.gamesWon} 胜 (${winRate}%)`,
                },
                { label: '历史最高分', value: `${profile.highestScore}` },
                {
                  label: '叫牌精准率',
                  value:
                    profile.totalRoundsPlayed > 0 ? `${exactAccuracy}%` : '—',
                },
                { label: '最长连准', value: `${profile.longestExactStreak} 轮` },
                {
                  label: '0墩命中 / 全准局',
                  value: `${profile.bestZeroBidRounds} / ${profile.perfectGames}`,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-[#c99c4a]/30 bg-[#1c130d] px-3 py-2 text-center"
                >
                  <div className="text-[11px] text-[#b9a682]">{stat.label}</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-[#f5dfab]">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Modal Tab Switcher */}
            <div className="flex items-center gap-2 border-b border-[#c99c4a]/30 px-5 py-2.5">
              <button
                type="button"
                onClick={() => setCareerTab('achievements')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  careerTab === 'achievements'
                    ? 'bg-[#c99c4a] text-[#1a1109]'
                    : 'bg-[#1a110b] text-[#d6c5a3] hover:text-[#f5dfab]'
                }`}
              >
                <Trophy className="h-3.5 w-3.5" />
                <span>
                  成就徽章 ({profile.achievements.length}/{ACHIEVEMENTS.length})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCareerTab('history')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  careerTab === 'history'
                    ? 'bg-[#c99c4a] text-[#1a1109]'
                    : 'bg-[#1a110b] text-[#d6c5a3] hover:text-[#f5dfab]'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>近期对局 ({profile.recentMatches.length})</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {careerTab === 'achievements' ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {ACHIEVEMENTS.map((ach) => {
                    const unlocked = unlockedSet.has(ach.id);
                    return (
                      <div
                        key={ach.id}
                        className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                          unlocked
                            ? 'border-[#e2be76]/80 bg-[#2a1d10] shadow-sm'
                            : 'border-[#c99c4a]/20 bg-[#140d09]/85 opacity-60'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                            unlocked
                              ? 'border-[#fff0be]/80 bg-[#4c3213] text-[#f5dfab]'
                              : 'border-[#5e4d3c]/50 bg-[#221811] text-[#857463]'
                          }`}
                        >
                          {unlocked ? (
                            renderAchievementIcon(ach.iconName)
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-display text-sm font-bold ${
                                unlocked ? 'text-[#fff3cf]' : 'text-[#a89882]'
                              }`}
                            >
                              {ach.titleZh}
                            </span>
                            {unlocked && (
                              <span className="rounded bg-[#14532d] px-1.5 py-0.5 text-[10px] font-bold text-[#dcfce7]">
                                已达成
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#cbb894]">
                            {ach.descZh}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : profile.recentMatches.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c99c4a]/35 py-12 text-center text-[#cbb894]">
                  <History className="mb-2 h-7 w-7 opacity-65" />
                  <p className="text-sm font-semibold">尚无完赛记录</p>
                  <p className="mt-1 text-xs opacity-75">
                    完成你的第一场完整巫师牌对局后，战绩将自动载入此处。
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#c99c4a]/35 bg-[#120c08]">
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#c99c4a]/30 bg-[#1c130d] text-[#cbb894]">
                        <th className="px-3 py-2.5 font-semibold">时间</th>
                        <th className="px-3 py-2.5 font-semibold">模式</th>
                        <th className="px-3 py-2.5 text-center font-semibold">排名</th>
                        <th className="px-3 py-2.5 text-right font-semibold">你的得分</th>
                        <th className="px-3 py-2.5 text-right font-semibold">精准率</th>
                        <th className="px-3 py-2.5 font-semibold">本局冠军</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.recentMatches.map((match) => (
                        <tr
                          key={match.gameId}
                          className="border-b border-[#c99c4a]/15 hover:bg-[#1f150e]"
                        >
                          <td className="px-3 py-2 font-mono-num text-[#b9a682]">
                            {formatDateShort(match.playedAt)}
                          </td>
                          <td className="px-3 py-2 text-[#f4ecd8]">
                            {match.playerCount}人 ·{' '}
                            {LENGTH_SHORT_NAMES[match.lengthMode]} ({match.roundsPlayed}轮)
                            {match.enableAnniversaryCards && (
                              <span className="ml-1.5 rounded bg-[#362611] px-1.5 py-0.5 text-[10px] font-semibold text-[#f5dfab]">
                                25周年
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <span
                              className={`inline-flex rounded px-2 py-0.5 font-mono-num font-bold ${
                                match.humanRank === 1
                                  ? 'bg-[#e2be76] text-[#1a1109]'
                                  : 'bg-[#2a1d14] text-[#d9c7a3]'
                              }`}
                            >
                              第 {match.humanRank} 名
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num font-bold text-[#f5dfab]">
                            {match.humanScore}
                          </td>
                          <td className="px-3 py-2 text-right font-mono-num text-[#86efac]">
                            {Math.round(match.exactBidRate * 100)}%
                          </td>
                          <td className="px-3 py-2 text-[#e6dfd1]">
                            {match.winnerName}{' '}
                            <span className="font-mono-num text-[#cbb894]">
                              ({match.winnerScore})
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
