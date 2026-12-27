import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Cloud,
  LineChart,
  ScrollText,
  Table2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import {
  type GameState,
  type Player,
  type RoundSummary,
} from '../engine/types';
import { getSortedStandings } from '../engine/scoring';
import { getPlayerDisplayName, getSuitName, useLanguage } from '../i18n';
import { CharacterAvatar } from './CharacterAvatar';
import { NoTrumpCrest, SuitCrest } from './SuitCrest';

export interface OnlineRoundSyncInfo {
  readyIds: string[];
  totalActiveHumans: number;
  isLocalReady: boolean;
  nextRoundAutoAt: number | null;
  isHost: boolean;
  onForceNextRound?: () => void;
}

export interface TruthPadModalProps {
  state: GameState;
  localPlayerId?: string;
  isOpen: boolean;
  isRoundEndGate?: boolean;
  onlineRoundSync?: OnlineRoundSyncInfo | null;
  onClose: () => void;
  onNextRound?: () => void;
}

export interface ScoreProgressionChartProps {
  players: readonly Player[];
  roundHistory: readonly RoundSummary[];
  localPlayerId?: string;
  theme?: 'parchment' | 'dark';
  compact?: boolean;
}

function getAvatarKey(player: Player) {
  return player.isHuman ? ('player' as const) : (player.personaId ?? 'luna');
}

function computeNiceTicks(minVal: number, maxVal: number): {
  domainMin: number;
  domainMax: number;
  ticks: number[];
} {
  let lo = Math.min(0, minVal);
  let hi = Math.max(0, maxVal);
  if (lo === hi) {
    lo = -20;
    hi = 60;
  } else {
    const pad = Math.max(20, Math.round((hi - lo) * 0.12));
    lo -= pad;
    hi += pad;
  }

  const rawStep = (hi - lo) / 5;
  const niceSteps = [10, 20, 25, 40, 50, 100, 150, 200, 250, 500];
  const step =
    niceSteps.find((candidate) => candidate >= rawStep) ??
    Math.ceil(rawStep / 100) * 100;

  const domainMin = Math.floor(lo / step) * step;
  const domainMax = Math.ceil(hi / step) * step;

  const ticks: number[] = [];
  for (let v = domainMin; v <= domainMax; v += step) {
    ticks.push(v);
  }
  if (!ticks.includes(0) && domainMin < 0 && domainMax > 0) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }
  return { domainMin, domainMax, ticks };
}

/**
 * Responsive SVG score trajectory line chart shared by TruthPadModal and VictoryScreen.
 */
export const ScoreProgressionChart: React.FC<ScoreProgressionChartProps> = ({
  players,
  roundHistory,
  localPlayerId,
  theme = 'parchment',
  compact = false,
}) => {
  const { lang, isEn } = useLanguage();
  const isLocalPlayer = (player: Player) =>
    localPlayerId ? player.id === localPlayerId : player.isHuman;
  const [hoveredRoundIdx, setHoveredRoundIdx] = useState<number | null>(null);

  const isParchment = theme === 'parchment';
  const totalPoints = roundHistory.length + 1; // R0..Rk

  const series = useMemo(() => {
    return players.map((player) => {
      const values: number[] = [0];
      for (const round of roundHistory) {
        const res = round.results.find((item) => item.playerId === player.id);
        values.push(res ? res.cumulativeScore : values[values.length - 1]);
      }
      return {
        player,
        values,
        latestScore: values[values.length - 1] ?? 0,
      };
    });
  }, [players, roundHistory]);

  const { domainMin, domainMax, ticks } = useMemo(() => {
    let minVal = 0;
    let maxVal = 0;
    for (const s of series) {
      for (const v of s.values) {
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
    return computeNiceTicks(minVal, maxVal);
  }, [series]);

  if (roundHistory.length === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed py-10 px-4 text-center ${
          isParchment
            ? 'border-[#b99b66]/60 bg-[#f4e8cd]/65 text-[#5d4a3a]'
            : 'border-[#c99c4a]/35 bg-[#0c231c]/70 text-[#cbb894]'
        }`}
      >
        <LineChart className="mb-2 h-7 w-7 opacity-70" />
        <p className="text-sm font-semibold">
          {isEn ? 'Score chart appears after Round 1' : '完成第 1 轮后将绘制积分走势曲线'}
        </p>
        <p className="mt-1 text-xs opacity-75">
          {isEn
            ? 'Tracks cumulative scores and lead changes automatically after each round'
            : '每轮结算后自动记录各位玩家累计得分与领先交替'}
        </p>
      </div>
    );
  }

  const width = 760;
  const height = compact ? 250 : 300;
  const padLeft = 54;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xFor = (idx: number) =>
    totalPoints <= 1 ? padLeft : padLeft + (idx / (totalPoints - 1)) * plotW;

  const yFor = (val: number) => {
    const ratio = (val - domainMin) / (domainMax - domainMin || 1);
    return padTop + plotH - ratio * plotH;
  };

  const zeroY = yFor(0);
  const labelStride = totalPoints > 15 ? 2 : 1;

  const gridColor = isParchment
    ? 'rgba(122, 92, 52, 0.2)'
    : 'rgba(201, 156, 74, 0.16)';
  const zeroLineColor = isParchment
    ? 'rgba(138, 72, 26, 0.58)'
    : 'rgba(226, 190, 118, 0.55)';
  const axisTextColor = isParchment ? '#5d4a3a' : '#cbb894';

  const activeIdx =
    hoveredRoundIdx !== null && hoveredRoundIdx < totalPoints
      ? hoveredRoundIdx
      : totalPoints - 1;

  return (
    <div className="flex flex-col gap-3">
      {/* Legend + Active Round Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {series.map(({ player, values }) => {
            const valAtIdx = values[activeIdx] ?? 0;
            return (
              <div
                key={player.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                  isParchment
                    ? 'border-[#b99b66]/55 bg-[#fdf8eb]/90 text-[#2a1d14]'
                    : 'border-[#c99c4a]/35 bg-[#122d25]/85 text-[#f4ecd8]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/25"
                  style={{ backgroundColor: player.accentColor }}
                />
                <span className="max-w-[92px] truncate font-semibold">
                  {getPlayerDisplayName(player, lang)}
                  {isLocalPlayer(player) ? (isEn ? ' (You)' : ' (你)') : ''}
                </span>
                <span
                  className={`font-mono-num font-bold ${
                    valAtIdx < 0
                      ? isParchment
                        ? 'text-[#991b1b]'
                        : 'text-[#fca5a5]'
                      : isParchment
                        ? 'text-[#14532d]'
                        : 'text-[#f5dfab]'
                  }`}
                >
                  {valAtIdx > 0 ? `+${valAtIdx}` : valAtIdx}
                </span>
              </div>
            );
          })}
        </div>
        <span
          className={`font-mono-num text-xs font-semibold ${
            isParchment ? 'text-[#5d4a3a]' : 'text-[#cbb894]'
          }`}
        >
          {activeIdx === 0
            ? isEn ? 'Start (R0)' : '起点 (R0)'
            : isEn
              ? `Round ${roundHistory[activeIdx - 1]?.roundNumber ?? activeIdx} Snapshot`
              : `第 ${roundHistory[activeIdx - 1]?.roundNumber ?? activeIdx} 轮快照`}
        </span>
      </div>

      {/* SVG Plot */}
      <div
        className={`relative w-full overflow-hidden rounded-xl border ${
          isParchment
            ? 'border-[#b99b66]/60 bg-[#fdf9ee]/85'
            : 'border-[#c99c4a]/35 bg-[#0a1f19]/85'
        }`}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label={isEn ? 'Score progression line chart' : '玩家积分走势折线图'}
          onMouseLeave={() => setHoveredRoundIdx(null)}
        >
          {/* Horizontal gridlines & Y labels */}
          {ticks.map((tick) => {
            const y = yFor(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isZero ? zeroLineColor : gridColor}
                  strokeWidth={isZero ? 1.5 : 1}
                  strokeDasharray={isZero ? '5 4' : undefined}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill={isZero ? (isParchment ? '#2a1d14' : '#f5dfab') : axisTextColor}
                  fontSize="11"
                  fontWeight={isZero ? 700 : 500}
                  className="font-mono-num"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Vertical hover guide */}
          {hoveredRoundIdx !== null && (
            <line
              x1={xFor(hoveredRoundIdx)}
              y1={padTop}
              x2={xFor(hoveredRoundIdx)}
              y2={padTop + plotH}
              stroke={isParchment ? 'rgba(138, 92, 34, 0.45)' : 'rgba(245, 223, 171, 0.35)'}
              strokeWidth="1.25"
              strokeDasharray="3 3"
            />
          )}

          {/* X-axis ticks */}
          {Array.from({ length: totalPoints }, (_, idx) => {
            const showLabel =
              idx === 0 || idx === totalPoints - 1 || idx % labelStride === 0;
            if (!showLabel) return null;
            const x = xFor(idx);
            const label =
              idx === 0 ? 'R0' : `R${roundHistory[idx - 1]?.roundNumber ?? idx}`;
            return (
              <g key={`x-${idx}`}>
                <line
                  x1={x}
                  y1={padTop + plotH}
                  x2={x}
                  y2={padTop + plotH + 4}
                  stroke={gridColor}
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  fill={axisTextColor}
                  fontSize="11"
                  className="font-mono-num"
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Zero baseline marker */}
          <text
            x={width - padRight}
            y={Math.max(padTop + 12, zeroY - 4)}
            textAnchor="end"
            fill={zeroLineColor}
            fontSize="10"
            className="font-mono-num"
          >
            {isEn ? '0 Line' : '0 分线'}
          </text>

          {/* Player lines (local player drawn last so it stays crisp on top) */}
          {[...series]
            .sort((a, b) => Number(isLocalPlayer(a.player)) - Number(isLocalPlayer(b.player)))
            .map(({ player, values }) => {
              const points = values
                .map((val, idx) => `${xFor(idx).toFixed(1)},${yFor(val).toFixed(1)}`)
                .join(' ');
              const isHuman = isLocalPlayer(player);
              return (
                <g key={player.id}>
                  {isHuman && (
                    <polyline
                      points={points}
                      fill="none"
                      stroke={isParchment ? 'rgba(255,255,255,0.85)' : 'rgba(7,25,21,0.9)'}
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <polyline
                    points={points}
                    fill="none"
                    stroke={player.accentColor}
                    strokeWidth={isHuman ? 3 : 2.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {values.map((val, idx) => {
                    const isFocused = idx === activeIdx;
                    return (
                      <circle
                        key={`${player.id}-${idx}`}
                        cx={xFor(idx)}
                        cy={yFor(val)}
                        r={isFocused ? 4.8 : isHuman ? 3.2 : 2.6}
                        fill={player.accentColor}
                        stroke={isParchment ? '#fdf8eb' : '#0b241e'}
                        strokeWidth={isFocused ? 2 : 1.25}
                      />
                    );
                  })}
                </g>
              );
            })}

          {/* Invisible hover columns for effortless round inspection */}
          {Array.from({ length: totalPoints }, (_, idx) => {
            const x = xFor(idx);
            const colWidth = totalPoints > 1 ? plotW / (totalPoints - 1) : plotW;
            return (
              <rect
                key={`hit-${idx}`}
                x={Math.max(padLeft, x - colWidth / 2)}
                y={padTop}
                width={colWidth}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredRoundIdx(idx)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const TruthPadModal: React.FC<TruthPadModalProps> = ({
  state,
  localPlayerId,
  isOpen,
  isRoundEndGate = false,
  onlineRoundSync = null,
  onClose,
  onNextRound,
}) => {
  const { lang, isEn } = useLanguage();
  const [viewMode, setViewMode] = useState<'table' | 'chart' | 'split'>('table');
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  const isLocalPlayer = (player: Player) =>
    localPlayerId ? player.id === localPlayerId : player.isHuman;

  useEffect(() => {
    if (!isOpen || !isRoundEndGate || !onlineRoundSync?.nextRoundAutoAt) {
      setCountdownSec(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((onlineRoundSync.nextRoundAutoAt! - Date.now()) / 1000));
      setCountdownSec(rem);
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [isOpen, isRoundEndGate, onlineRoundSync?.nextRoundAutoAt]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isRoundEndGate) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isRoundEndGate, onClose]);

  const sortedStandings = useMemo(
    () => getSortedStandings(state.players),
    [state.players]
  );

  const rankByPlayerId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of state.players) {
      const rank = 1 + state.players.filter((other) => other.score > p.score).length;
      map.set(p.id, rank);
    }
    return map;
  }, [state.players]);

  if (!isOpen) return null;

  const totalRounds = state.roundSchedule.length;
  const completedRounds = state.roundHistory.length;
  const latestRound =
    completedRounds > 0 ? state.roundHistory[completedRounds - 1] : null;
  const isFinalRoundDone =
    state.roundIndex + 1 >= totalRounds || completedRounds >= totalRounds;
  const nextCardsCount = state.roundSchedule[state.roundIndex + 1];

  const isInProgressRoundVisible =
    !isRoundEndGate &&
    state.phase !== 'lobby' &&
    state.phase !== 'game_over' &&
    completedRounds === state.roundIndex;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Pad of Truth Scoreboard' : '真理之书计分板'}
      onClick={() => {
        if (!isRoundEndGate) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-[1160px] flex-col overflow-hidden rounded-2xl border-2 border-[#c99c4a]/80 bg-[#1a110b] shadow-[0_24px_64px_rgba(0,0,0,0.78)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Antique Walnut & Brass Header */}
        <div className="walnut-surface flex flex-wrap items-center justify-between gap-3 border-b border-[#c99c4a]/55 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2be76]/70 bg-[#2c1c10] text-[#f5dfab] shadow-inner">
              <ScrollText className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f5dfab] sm:text-xl">
                {isEn ? 'Pad of Truth · Scoreboard' : '真理之书 · 计分总录'}
              </h2>
              <p className="text-xs text-[#cbb894]">
                {isEn ? (
                  <>
                    Completed{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {completedRounds}
                    </span>{' '}
                    / {totalRounds} Rounds · {state.players.length} Players
                    {sortedStandings[0] && completedRounds > 0
                      ? ` · Leader: ${getPlayerDisplayName(sortedStandings[0], 'en')} (${sortedStandings[0].score} pts)`
                      : ''}
                  </>
                ) : (
                  <>
                    已完成第{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {completedRounds}
                    </span>{' '}
                    / {totalRounds} 轮 · {state.players.length} 人对局
                    {sortedStandings[0] && completedRounds > 0
                      ? ` · 当前领跑：${sortedStandings[0].name} (${sortedStandings[0].score} 分)`
                      : ''}
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle */}
            <div className="inline-flex rounded-lg border border-[#c99c4a]/45 bg-[#120b07] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#c99c4a] text-[#1a1109]'
                    : 'text-[#d9c7a3] hover:text-[#f5dfab]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                {isEn ? 'Table' : '计分表'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                  viewMode === 'chart'
                    ? 'bg-[#c99c4a] text-[#1a1109]'
                    : 'text-[#d9c7a3] hover:text-[#f5dfab]'
                }`}
              >
                <LineChart className="h-3.5 w-3.5" />
                {isEn ? 'Chart' : '走势图'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('split')}
                className={`hidden items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors lg:inline-flex ${
                  viewMode === 'split'
                    ? 'bg-[#c99c4a] text-[#1a1109]'
                    : 'text-[#d9c7a3] hover:text-[#f5dfab]'
                }`}
              >
                {isEn ? 'Split View' : '并排对照'}
              </button>
            </div>

            {!isRoundEndGate && (
              <button
                type="button"
                onClick={onClose}
                aria-label={isEn ? 'Close scoreboard' : '关闭记分板'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#c99c4a]/45 bg-[#23160f] text-[#e2be76] transition-colors hover:bg-[#362317] hover:text-[#fff3cf]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Illuminated Parchment Body */}
        <div className="parchment-surface flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {/* Round-End Highlight Summary Banner */}
          {isRoundEndGate && latestRound && (
            <div className="mb-4 rounded-xl border border-[#b48940]/75 bg-[#f7ebd1]/92 p-3.5 shadow-sm">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#b99b66]/45 pb-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#2a1d14] px-2 py-0.5 font-mono-num text-xs font-bold text-[#f5dfab]">
                    {isEn ? `Round ${latestRound.roundNumber} Summary` : `第 ${latestRound.roundNumber} 轮结算`}
                  </span>
                  <span className="text-sm font-bold text-[#2a1d14]">
                    {isEn ? `${latestRound.cardsDealt} cards each` : `每人发 ${latestRound.cardsDealt} 张`}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#b99b66]/65 bg-[#fffaf0] px-2.5 py-0.5 text-xs font-semibold text-[#2a1d14]">
                    {latestRound.trumpSuit ? (
                      <>
                        <SuitCrest suit={latestRound.trumpSuit} size={13} />
                        <span>
                          {isEn
                            ? `Trump: ${getSuitName(latestRound.trumpSuit, 'en')}`
                            : `王牌：${getSuitName(latestRound.trumpSuit, 'zh')}`}
                        </span>
                      </>
                    ) : (
                      <>
                        <NoTrumpCrest size={13} />
                        <span>{isEn ? 'No Trump' : '无王牌'}</span>
                      </>
                    )}
                  </span>
                </div>
                <span className="text-xs font-medium text-[#5d4a3a]">
                  {isEn ? 'Exact: +20 + 10×tricks · Miss: -10/diff' : '精准命中 +20 + 10×墩 · 偏差每墩 -10'}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${
                  state.players.length === 4
                    ? 'lg:grid-cols-4'
                    : 'lg:grid-cols-3'
                }`}
              >
                {state.players.map((player) => {
                  const res = latestRound.results.find(
                    (entry) => entry.playerId === player.id
                  );
                  if (!res) return null;
                  const cloudChanged = res.originalBid !== res.bid;
                  const displayName = getPlayerDisplayName(player, lang);
                  return (
                    <div
                      key={player.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                        res.hit
                          ? 'border-[#15803d]/45 bg-[#ecfdf5]/85'
                          : 'border-[#c82829]/40 bg-[#fef2f2]/85'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <CharacterAvatar
                          avatarKey={getAvatarKey(player)}
                          name={displayName}
                          accentColor={player.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#2a1d14]">
                              {displayName}
                            </span>
                            {isLocalPlayer(player) && (
                              <span className="rounded bg-[#2a1d14] px-1 py-0.5 text-[10px] font-bold text-[#f5dfab]">
                                {isEn ? 'You' : '你'}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#4b3a2c]">
                            <span className="font-mono-num font-semibold">
                              {isEn
                                ? `Bid ${res.bid} · Won ${res.tricksWon}`
                                : `叫 ${res.bid} 吃 ${res.tricksWon}`}
                            </span>
                            {cloudChanged && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[#dbeafe] px-1.5 py-0.5 text-[10px] font-semibold text-[#1e40af]">
                                <Cloud className="h-2.5 w-2.5" />
                                {isEn ? 'Cloud' : '云朵'} {res.originalBid}→{res.bid}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-num text-xs font-bold ${
                            res.hit
                              ? 'bg-[#14532d] text-[#ecfdf5]'
                              : 'bg-[#991b1b] text-[#fef2f2]'
                          }`}
                        >
                          {res.hit ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {res.delta >= 0 ? `+${res.delta}` : res.delta}{isEn ? '' : ' 分'}
                        </span>
                        <span className="mt-0.5 font-num text-xs font-bold text-[#3f2d1f]">
                          {isEn ? `Total ${res.cumulativeScore}` : `总计 ${res.cumulativeScore}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Content Area: Table / Chart / Split */}
          <div
            className={
              viewMode === 'split'
                ? 'grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start'
                : 'flex flex-col gap-4'
            }
          >
            {(viewMode === 'table' || viewMode === 'split') && (
              <div className={viewMode === 'split' ? 'lg:col-span-7' : 'w-full'}>
                <div className="overflow-x-auto rounded-xl border border-[#b48940]/70 bg-[#fdf9ef]/90 shadow-sm">
                  <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b-2 border-[#a87e38]/75 bg-[#efe0be]">
                        <th className="px-2.5 py-2.5 font-display text-xs font-bold text-[#2a1d14]">
                          {isEn ? 'Rd' : '轮次'}
                        </th>
                        <th className="px-2 py-2.5 text-center font-display text-xs font-bold text-[#2a1d14]">
                          {isEn ? 'Cards' : '张数'}
                        </th>
                        <th className="px-2 py-2.5 text-center font-display text-xs font-bold text-[#2a1d14]">
                          {isEn ? 'Trump' : '王牌'}
                        </th>
                        {state.players.map((player) => (
                          <th
                            key={player.id}
                            className={`border-l border-[#c8ae7d]/60 px-2.5 py-2 text-center ${
                              isLocalPlayer(player) ? 'bg-[#e8d2a2]/65' : ''
                            }`}
                          >
                            <div className="flex flex-col items-center gap-0.5">
                              <div className="flex items-center gap-1">
                                <span
                                  className="h-2.5 w-2.5 rounded-full ring-1 ring-black/20"
                                  style={{ backgroundColor: player.accentColor }}
                                />
                                <span className="max-w-[88px] truncate text-xs font-bold text-[#2a1d14]">
                                  {getPlayerDisplayName(player, lang)}
                                </span>
                              </div>
                              <span className="text-[10px] font-medium text-[#5d4a3a]">
                                {isEn ? 'Bid/Won · Δ · Total' : '预/实 · 增减 · 累计'}
                              </span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {state.roundHistory.map((round, rowIdx) => {
                        const isLatest =
                          isRoundEndGate && rowIdx === state.roundHistory.length - 1;
                        return (
                          <tr
                            key={round.roundNumber}
                            className={`border-b border-[#d5be93]/65 transition-colors ${
                              isLatest
                                ? 'bg-[#f6e4b8]/90'
                                : rowIdx % 2 === 0
                                  ? 'bg-[#fdf9ef]/80'
                                  : 'bg-[#f6ecd7]/70'
                            }`}
                          >
                            <td className="px-2.5 py-2 font-mono-num text-xs font-bold text-[#2a1d14]">
                              R{round.roundNumber}
                            </td>
                            <td className="px-2 py-2 text-center font-mono-num text-xs font-semibold text-[#5d4a3a]">
                              {round.cardsDealt}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <span
                                className="inline-flex items-center justify-center"
                                title={
                                  round.trumpSuit
                                    ? getSuitName(round.trumpSuit, lang)
                                    : isEn ? 'No Trump' : '无王牌'
                                }
                              >
                                {round.trumpSuit ? (
                                  <SuitCrest suit={round.trumpSuit} size={16} />
                                ) : (
                                  <NoTrumpCrest size={16} />
                                )}
                              </span>
                            </td>

                            {state.players.map((player) => {
                              const res = round.results.find(
                                (item) => item.playerId === player.id
                              );
                              if (!res) {
                                return (
                                  <td
                                    key={player.id}
                                    className="border-l border-[#d5be93]/60 px-2 py-2 text-center text-xs text-[#8b745d]"
                                  >
                                    —
                                  </td>
                                );
                              }
                              const cloudChanged = res.originalBid !== res.bid;
                              return (
                                <td
                                  key={player.id}
                                  className={`border-l border-[#d5be93]/60 px-2 py-1.5 text-center ${
                                    isLocalPlayer(player) ? 'bg-[#f3e3bd]/35' : ''
                                  }`}
                                >
                                  <div className="flex items-center justify-center gap-1.5">
                                    <span
                                      className="inline-flex items-center gap-0.5 rounded border border-[#c6ad7c] bg-[#fffaf0] px-1.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#3f2d1f]"
                                      title={
                                        cloudChanged
                                          ? isEn
                                            ? `Cloud adjusted bid: ${res.originalBid} -> ${res.bid}, won ${res.tricksWon}`
                                            : `云朵调叫：原预测 ${res.originalBid} -> ${res.bid}，实赢 ${res.tricksWon}`
                                          : isEn
                                            ? `Bid ${res.bid}, won ${res.tricksWon}`
                                            : `预测 ${res.bid}，实赢 ${res.tricksWon}`
                                      }
                                    >
                                      {res.bid}/{res.tricksWon}
                                      {cloudChanged && (
                                        <Cloud className="h-2.5 w-2.5 text-[#1d4ed8]" />
                                      )}
                                    </span>
                                    <span
                                      className={`font-mono-num text-[11px] font-bold ${
                                        res.hit ? 'text-[#14532d]' : 'text-[#991b1b]'
                                      }`}
                                    >
                                      {res.delta >= 0 ? `+${res.delta}` : res.delta}
                                    </span>
                                    <span className="min-w-[34px] text-right font-num text-sm font-bold text-[#2a1d14]">
                                      {res.cumulativeScore}
                                    </span>
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}

                      {/* Current active in-progress round row */}
                      {isInProgressRoundVisible && (
                        <tr className="border-b border-dashed border-[#b48940]/75 bg-[#efe4ca]/70">
                          <td className="px-2.5 py-2 font-mono-num text-xs font-bold text-[#7d5c24]">
                            R{state.roundIndex + 1}*
                          </td>
                          <td className="px-2 py-2 text-center font-mono-num text-xs font-semibold text-[#5d4a3a]">
                            {state.roundSchedule[state.roundIndex] ?? '—'}
                          </td>
                          <td className="px-2 py-2 text-center">
                            {state.trumpSuit ? (
                              <SuitCrest suit={state.trumpSuit} size={16} />
                            ) : (
                              <NoTrumpCrest size={16} />
                            )}
                          </td>
                          {state.players.map((player) => {
                            const canShowBid =
                              state.bidsRevealed || isLocalPlayer(player);
                            const bidLabel =
                              player.bid === null
                                ? '?'
                                : canShowBid
                                  ? String(player.bid)
                                  : isEn ? '•' : '密';
                            return (
                              <td
                                key={player.id}
                                className="border-l border-[#d5be93]/60 px-2 py-2 text-center font-mono-num text-xs text-[#5d4a3a]"
                              >
                                <span className="rounded border border-dashed border-[#a88a56] bg-[#fffaf0]/80 px-1.5 py-0.5 font-semibold">
                                  {bidLabel}/{player.tricksWon}
                                </span>
                                <span className="ml-1.5 text-[11px] text-[#7d5c24]">
                                  {isEn ? 'Live' : '进行中'}
                                </span>
                              </td>
                            );
                          })}
                        </tr>
                      )}

                      {state.roundHistory.length === 0 && !isInProgressRoundVisible && (
                        <tr>
                          <td
                            colSpan={3 + state.players.length}
                            className="px-4 py-8 text-center text-sm text-[#5d4a3a]"
                          >
                            {isEn
                              ? 'No completed rounds yet. Scores will be recorded after Round 1.'
                              : '尚无已完成回合记录。完成首轮后将在此逐轮记账。'}
                          </td>
                        </tr>
                      )}
                    </tbody>

                    {/* Footer Total, Rank & Accuracy Summary */}
                    <tfoot>
                      <tr className="border-t-2 border-[#a87e38]/85 bg-[#ead5a7]">
                        <td
                          colSpan={3}
                          className="px-3 py-2.5 font-display text-xs font-bold text-[#2a1d14]"
                        >
                          {isEn ? 'Total · Rank · Accuracy' : '当前总分 · 排名 · 命中率'}
                        </td>
                        {state.players.map((player) => {
                          const rank = rankByPlayerId.get(player.id) ?? 1;
                          const rate =
                            player.totalBidsMade > 0
                              ? Math.round(
                                  (player.totalExactBids / player.totalBidsMade) * 100
                                )
                              : 0;
                          return (
                            <td
                              key={player.id}
                              className={`border-l border-[#c8ae7d]/80 px-2.5 py-2 text-center ${
                                isLocalPlayer(player) ? 'bg-[#e1c68b]/75' : ''
                              }`}
                            >
                              <div className="flex flex-col items-center">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                                      rank === 1
                                        ? 'bg-[#2a1d14] text-[#f5dfab]'
                                        : 'bg-[#d4bc8c] text-[#2a1d14]'
                                    }`}
                                  >
                                    #{rank}
                                  </span>
                                  <span className="font-num text-base font-bold text-[#2a1d14]">
                                    {player.score}
                                  </span>
                                </div>
                                <span className="mt-0.5 font-mono-num text-[10px] font-semibold text-[#5d4a3a]">
                                  {isEn ? 'Exact ' : '精准 '}
                                  {player.totalExactBids}/{player.totalBidsMade} (
                                  {player.totalBidsMade > 0 ? `${rate}%` : '—'})
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {(viewMode === 'chart' || viewMode === 'split') && (
              <div className={viewMode === 'split' ? 'lg:col-span-5' : 'w-full'}>
                <div className="rounded-xl border border-[#b48940]/70 bg-[#f8eed6]/90 p-3.5 shadow-sm">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                      {isEn ? 'Score Progression' : '积分走势折线图'}
                    </h3>
                    <span className="text-[11px] text-[#5d4a3a]">
                      {isEn ? 'Hover rounds to inspect deltas' : '悬停轮次列可查看各轮分差'}
                    </span>
                  </div>
                  <ScoreProgressionChart
                    players={state.players}
                    roundHistory={state.roundHistory}
                    localPlayerId={localPlayerId}
                    theme="parchment"
                    compact={viewMode === 'split'}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Walnut Footer Action Bar */}
        <div className="walnut-surface flex flex-wrap items-center justify-between gap-3 border-t border-[#c99c4a]/55 px-5 py-3">
          {isRoundEndGate ? (
            <>
              <div className="text-xs text-[#d9c7a3]">
                {isFinalRoundDone ? (
                  isEn ? (
                    <span>
                      All{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        {totalRounds}
                      </span>{' '}
                      rounds finished — ready to unveil final standings &amp; badges.
                    </span>
                  ) : (
                    <span>
                      全部{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        {totalRounds}
                      </span>{' '}
                      轮已结束，准备揭晓最终排名与成就。
                    </span>
                  )
                ) : isEn ? (
                  <span>
                    Next: Round{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {state.roundIndex + 2}
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {nextCardsCount ?? state.roundIndex + 2}
                    </span>{' '}
                    cards each
                  </span>
                ) : (
                  <span>
                    下一轮：第{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {state.roundIndex + 2}
                    </span>{' '}
                    轮 · 每位玩家发{' '}
                    <span className="font-mono-num font-bold text-[#f5dfab]">
                      {nextCardsCount ?? state.roundIndex + 2}
                    </span>{' '}
                    张牌
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onlineRoundSync && (
                  <span className="rounded-lg border border-[#c99c4a]/45 bg-[#122620]/90 px-2.5 py-1 font-mono-num text-xs font-semibold text-[#f5dfab]">
                    {isEn ? 'Ready ' : '已就绪 '}
                    {onlineRoundSync.readyIds.length}/{onlineRoundSync.totalActiveHumans}
                    {countdownSec !== null
                      ? isEn ? ` · auto in ${countdownSec}s` : ` · ${countdownSec}s 后自动继续`
                      : ''}
                  </span>
                )}

                {onlineRoundSync?.isHost && onlineRoundSync.onForceNextRound && (
                  <button
                    type="button"
                    onClick={onlineRoundSync.onForceNextRound}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#c99c4a]/65 bg-[#2a1b12] px-4 py-2.5 text-xs font-bold text-[#f5dfab] transition-colors hover:bg-[#3a2619]"
                  >
                    <span>{isEn ? 'Host Continue Now' : '房主立即继续'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-primary-cta="true"
                  disabled={Boolean(onlineRoundSync?.isLocalReady)}
                  onClick={onNextRound}
                  className={`inline-flex items-center gap-2 rounded-xl border px-6 py-2.5 font-display text-sm font-bold shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-transform ${
                    onlineRoundSync?.isLocalReady
                      ? 'cursor-default border-emerald-400/70 bg-emerald-950/90 text-emerald-100'
                      : 'border-[#fff0be] text-[#1c1208] hover:brightness-105 active:scale-[0.98]'
                  }`}
                  style={
                    onlineRoundSync?.isLocalReady
                      ? undefined
                      : {
                          background:
                            'linear-gradient(180deg, #f5dfab 0%, #d8ab54 55%, #b5842e 100%)',
                        }
                  }
                >
                  {onlineRoundSync?.isLocalReady ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                      <span>
                        {isEn ? 'Ready · Waiting for friends' : '已就绪 · 等待其他好友'}
                      </span>
                    </>
                  ) : isFinalRoundDone ? (
                    <>
                      <Trophy className="h-4 w-4" />
                      <span>
                        {onlineRoundSync
                          ? isEn ? 'Ready for Final Podium' : '准备揭晓最终冠军'
                          : isEn ? 'Reveal Champion' : '揭晓最终冠军'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {onlineRoundSync
                          ? isEn
                            ? `Ready for Round ${state.roundIndex + 2}`
                            : `准备开始第 ${state.roundIndex + 2} 轮`
                          : isEn
                            ? `Start Round ${state.roundIndex + 2}`
                            : `开始第 ${state.roundIndex + 2} 轮`}
                      </span>
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs text-[#cbb894]">
                {isEn ? (
                  <>
                    Tip: Press <kbd className="rounded border border-[#c99c4a]/45 bg-[#120b07] px-1.5 py-0.5 font-mono-num text-[11px] text-[#f5dfab]">Tab</kbd> anytime to toggle the Pad of Truth
                  </>
                ) : (
                  <>
                    提示：对局中随时可按 <kbd className="rounded border border-[#c99c4a]/45 bg-[#120b07] px-1.5 py-0.5 font-mono-num text-[11px] text-[#f5dfab]">Tab</kbd> 查阅真理之书
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c99c4a]/65 bg-[#2a1b12] px-4 py-2 text-sm font-semibold text-[#f5dfab] transition-colors hover:bg-[#3a2619]"
              >
                <X className="h-4 w-4" />
                <span>{isEn ? 'Close (Esc / Tab)' : '关闭记分板 (Esc / Tab)'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
