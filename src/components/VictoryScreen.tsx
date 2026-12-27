import React, { useMemo } from 'react';
import {
  Award,
  BookOpen,
  Crown,
  Eye,
  Feather,
  Flame,
  Home,
  Medal,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Wand2,
} from 'lucide-react';
import type { GameLengthMode, GameState, Player, UiTheme } from '../engine/types';
import { getSortedStandings } from '../engine/scoring';
import { ACHIEVEMENTS } from '../storage/persistence';
import {
  getAchievementLocalized,
  getPlayerDisplayName,
  useLanguage,
} from '../i18n';
import { CharacterAvatar } from './CharacterAvatar';
import { ScoreProgressionChart } from './TruthPadModal';

export interface VictoryScreenProps {
  state: GameState;
  localPlayerId?: string;
  uiTheme?: UiTheme;
  isOnlineMode?: boolean;
  isOnlineHost?: boolean;
  newlyUnlockedAchievementIds: string[];
  onPlayAgain: () => void;
  onReturnOnlineRoom?: () => void;
  onReturnLobby: () => void;
  onOpenTruthPad: () => void;
}

const LENGTH_MODE_LABELS: Record<GameLengthMode, { zh: string; en: string }> = {
  standard: { zh: '标准完整局', en: 'Standard Full' },
  amigoTournament: { zh: 'AMIGO 锦标赛', en: 'AMIGO Tournament' },
  special6: { zh: 'BGA 精选 6 轮', en: 'BGA Special 6' },
  first5: { zh: '前 5 轮快速', en: 'First 5 Quick' },
  first7: { zh: '前 7 轮进阶', en: 'First 7 Classic' },
  custom: { zh: '自定义轮次', en: 'Custom Rounds' },
};

function renderAchievementIcon(iconName: string) {
  const cls = 'h-4 w-4 shrink-0';
  switch (iconName) {
    case 'Trophy':
      return <Trophy className={cls} />;
    case 'Eye':
      return <Eye className={cls} />;
    case 'Sparkles':
      return <Sparkles className={cls} />;
    case 'Feather':
      return <Feather className={cls} />;
    case 'Flame':
      return <Flame className={cls} />;
    case 'Crown':
      return <Crown className={cls} />;
    case 'Award':
      return <Award className={cls} />;
    case 'Wand2':
      return <Wand2 className={cls} />;
    case 'ShieldCheck':
      return <ShieldCheck className={cls} />;
    case 'Swords':
      return <Swords className={cls} />;
    case 'BookOpen':
      return <BookOpen className={cls} />;
    default:
      return <Star className={cls} />;
  }
}

function getAvatarKey(player: Player) {
  return player.isHuman ? ('player' as const) : (player.personaId ?? 'luna');
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  state,
  localPlayerId,
  uiTheme = 'emerald',
  isOnlineMode = false,
  isOnlineHost = false,
  newlyUnlockedAchievementIds,
  onPlayAgain,
  onReturnOnlineRoom,
  onReturnLobby,
  onOpenTruthPad,
}) => {
  const { lang, isEn } = useLanguage();
  const isLocalPlayer = (player: Player) =>
    localPlayerId ? player.id === localPlayerId : player.isHuman;
  const standings = useMemo(
    () => getSortedStandings(state.players),
    [state.players]
  );

  const bestRoundDeltaByPlayer = useMemo(() => {
    const map = new Map<string, number>();
    for (const player of state.players) {
      let best = Number.NEGATIVE_INFINITY;
      for (const round of state.roundHistory) {
        const res = round.results.find((entry) => entry.playerId === player.id);
        if (res && res.delta > best) {
          best = res.delta;
        }
      }
      map.set(player.id, best === Number.NEGATIVE_INFINITY ? 0 : best);
    }
    return map;
  }, [state.players, state.roundHistory]);

  const champion = standings[0];
  const topScore = champion?.score ?? 0;
  const coChampions = standings.filter((p) => p.score === topScore);
  const human =
    (localPlayerId ? state.players.find((p) => p.id === localPlayerId) : undefined) ??
    state.players.find((p) => p.isHuman) ??
    standings[0];
  const humanRank =
    1 + state.players.filter((p) => p.score > (human?.score ?? 0)).length;
  const humanWon = human ? human.score === topScore : false;

  const unlockedAchievements = useMemo(() => {
    const idSet = new Set(newlyUnlockedAchievementIds);
    return ACHIEVEMENTS.filter((item) => idSet.has(item.id));
  }, [newlyUnlockedAchievementIds]);

  return (
    <div className="baize-surface flex app-viewport w-full flex-col overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1260px] flex-col gap-5">
        {/* Champion Spotlight Guild Hall Banner */}
        <section className="walnut-surface brass-frame relative overflow-hidden rounded-2xl px-6 py-5 sm:px-8 sm:py-6">
          <div className="flex flex-col items-center justify-between gap-5 md:flex-row">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              {champion && (
                <CharacterAvatar
                  avatarKey={getAvatarKey(champion)}
                  name={getPlayerDisplayName(champion, lang)}
                  accentColor={champion.accentColor}
                  size="xl"
                  isActive
                />
              )}

              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-[#e2be76]/60 bg-[#2e1e10] px-3 py-1 text-xs font-bold text-[#f5dfab]">
                  <Crown className="h-3.5 w-3.5 text-[#f5dfab]" />
                  <span>
                    {coChampions.length > 1
                      ? isEn
                        ? `Co-Champions (${coChampions.length})`
                        : `并列冠军（${coChampions.length} 位）`
                      : isEn ? 'Match Champion' : '本局桂冠得主'}
                  </span>
                </div>

                <h1 className="mt-2 font-display text-2xl font-bold tracking-wide text-[#faf3e2] sm:text-3xl">
                  {coChampions.length > 1
                    ? coChampions.map((p) => getPlayerDisplayName(p, lang)).join(' · ')
                    : champion
                      ? getPlayerDisplayName(champion, lang)
                      : '—'}
                </h1>

                <p className="mt-1.5 text-sm font-medium text-[#d9c7a3]">
                  {humanWon ? (
                    <span className="font-bold text-[#86efac]">
                      {isEn
                        ? 'Crowned Champion! Your predictions and card play ruled the table.'
                        : '荣耀加冕！你以精准预言与高超牌技摘得本局桂冠。'}
                    </span>
                  ) : isEn ? (
                    <span>
                      You finished{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        #{humanRank}
                      </span>{' '}
                      with{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        {human?.score ?? 0}
                      </span>{' '}
                      pts (
                      <span className="font-mono-num font-bold text-[#fca5a5]">
                        {topScore - (human?.score ?? 0)}
                      </span>{' '}
                      behind 1st).
                    </span>
                  ) : (
                    <span>
                      你本局以{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        {human?.score ?? 0}
                      </span>{' '}
                      分位列第{' '}
                      <span className="font-mono-num font-bold text-[#f5dfab]">
                        {humanRank}
                      </span>{' '}
                      名（距冠军差{' '}
                      <span className="font-mono-num font-bold text-[#fca5a5]">
                        {topScore - (human?.score ?? 0)}
                      </span>{' '}
                      分）。
                    </span>
                  )}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs sm:justify-start">
                  <span className="rounded-md border border-[#c99c4a]/40 bg-[#120b07] px-2.5 py-1 text-[#d9c7a3]">
                    {isEn ? `${state.players.length} Players` : `${state.players.length} 人对局`}
                  </span>
                  <span className="rounded-md border border-[#c99c4a]/40 bg-[#120b07] px-2.5 py-1 text-[#d9c7a3]">
                    {LENGTH_MODE_LABELS[state.config.lengthMode][lang]} ·{' '}
                    {isEn ? `${state.roundHistory.length}R` : `${state.roundHistory.length} 轮`}
                  </span>
                  {state.config.enableAnniversaryCards && (
                    <span className="rounded-md border border-[#e2be76]/55 bg-[#2d2110] px-2.5 py-1 font-semibold text-[#f5dfab]">
                      {isEn
                        ? `25th Anniversary (${state.config.enabledSpecialCards.length} specials)`
                        : `25周年扩展 (${state.config.enabledSpecialCards.length} 张特殊牌)`}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Champion Score Plaque */}
            <div className="flex flex-col items-center rounded-2xl border border-[#e2be76]/60 bg-[#130c08]/90 px-6 py-4 text-center shadow-inner">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#cbb894]">
                <Trophy className="h-4 w-4 text-[#e2be76]" />
                <span>{isEn ? 'Winning Score' : '冠军最终得分'}</span>
              </div>
              <div className="mt-1 font-num text-4xl font-bold text-[#f5dfab]">
                {topScore}
              </div>
              <div className="mt-1 font-mono-num text-xs text-[#b8a581]">
                {isEn
                  ? `Exact bids: ${champion?.totalExactBids ?? 0} / ${champion?.totalBidsMade ?? state.roundHistory.length}`
                  : `精准命中 ${champion?.totalExactBids ?? 0} / ${champion?.totalBidsMade ?? state.roundHistory.length} 轮`}
              </div>
            </div>
          </div>
        </section>

        {/* Newly Unlocked Achievements Banner */}
        {unlockedAchievements.length > 0 && (
          <section className="rounded-2xl border border-[#e2be76]/70 bg-[#1e150c]/92 p-4 shadow-lg">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#f5dfab]" />
              <h2 className="font-display text-base font-bold text-[#f5dfab]">
                {isEn
                  ? `New Achievements Unlocked (+${unlockedAchievements.length})`
                  : `本局解锁新成就（+${unlockedAchievements.length}）`}
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {unlockedAchievements.map((ach) => {
                const loc = getAchievementLocalized(ach, lang);
                return (
                  <div
                    key={ach.id}
                    className="flex items-start gap-3 rounded-xl border border-[#c99c4a]/65 bg-[#2a1d11] px-3.5 py-2.5"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#f5dfab]/70 bg-[#462f14] text-[#f5dfab]">
                      {renderAchievementIcon(ach.iconName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[#fff3cf]">
                        {loc.title}
                      </div>
                      <p className="mt-0.5 text-xs text-[#d6c5a3]">{loc.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Standings Table & Full Score Trajectory Chart */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Complete Ranked Standings Table */}
          <section className="walnut-surface brass-frame overflow-hidden rounded-2xl lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#c99c4a]/40 px-4 py-3">
              <div className="flex items-center gap-2">
                <Medal className="h-4 w-4 text-[#e2be76]" />
                <h2 className="font-display text-base font-bold text-[#f5dfab]">
                  {isEn ? 'Final Standings' : '最终战绩排名'}
                </h2>
              </div>
              <span className="text-xs text-[#cbb894]">
                {isEn ? 'Tie-break: exact-bid rounds' : '同分按精准命中轮次优先'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#c99c4a]/30 bg-[#140d08] text-xs text-[#cbb894]">
                    <th className="px-3.5 py-2.5 font-semibold">{isEn ? 'Rank' : '排名'}</th>
                    <th className="px-3 py-2.5 font-semibold">{isEn ? 'Player' : '玩家'}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{isEn ? 'Score' : '最终总分'}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{isEn ? 'Exact' : '精准命中'}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{isEn ? 'Rate' : '命中率'}</th>
                    <th className="px-3.5 py-2.5 text-right font-semibold">{isEn ? 'Best Rd' : '单轮最高'}</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((player) => {
                    const rank =
                      1 +
                      state.players.filter((other) => other.score > player.score)
                        .length;
                    const hitRate =
                      player.totalBidsMade > 0
                        ? Math.round(
                            (player.totalExactBids / player.totalBidsMade) * 100
                          )
                        : 0;
                    const bestDelta = bestRoundDeltaByPlayer.get(player.id) ?? 0;
                    const displayName = getPlayerDisplayName(player, lang);

                    return (
                      <tr
                        key={player.id}
                        className={`border-b border-[#c99c4a]/20 transition-colors ${
                          player.isHuman
                            ? 'bg-[#2a3b2f]/60'
                            : rank === 1
                              ? 'bg-[#2e2011]/70'
                              : 'hover:bg-[#231710]/70'
                        }`}
                      >
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex h-6 min-w-[28px] items-center justify-center rounded-md px-1.5 font-mono-num text-xs font-bold ${
                              rank === 1
                                ? 'bg-[#e2be76] text-[#1c1208]'
                                : rank === 2
                                  ? 'bg-[#cbd5e1] text-[#1e293b]'
                                  : rank === 3
                                    ? 'bg-[#c97e48] text-[#1c1208]'
                                    : 'bg-[#2c1f16] text-[#cbb894]'
                            }`}
                          >
                            #{rank}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <CharacterAvatar
                              avatarKey={getAvatarKey(player)}
                              name={displayName}
                              accentColor={player.accentColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-[#faf3e2]">
                                  {displayName}
                                </span>
                                {isLocalPlayer(player) && (
                                  <span className="rounded bg-[#c99c4a] px-1.5 py-0.5 text-[10px] font-bold text-[#1a1109]">
                                    {isEn ? 'You' : '你'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-num text-base font-bold text-[#f5dfab]">
                          {player.score}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-xs text-[#e5dcc9]">
                          {player.totalExactBids} / {player.totalBidsMade}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-xs font-semibold text-[#86efac]">
                          {hitRate}%
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono-num text-xs font-semibold text-[#f5dfab]">
                          {bestDelta >= 0 ? `+${bestDelta}` : bestDelta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Full Match Score Trajectory Chart */}
          <section className="walnut-surface brass-frame rounded-2xl p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#f5dfab]">
                {isEn ? 'Full Match Score Trajectory' : '全场积分走势图'}
              </h2>
              <span className="text-xs text-[#cbb894]">
                {isEn ? 'Hover to inspect any round' : '悬停可回看任意回合分数'}
              </span>
            </div>
            <ScoreProgressionChart
              players={state.players}
              roundHistory={state.roundHistory}
              localPlayerId={localPlayerId}
              theme={uiTheme === 'azure' ? 'parchment' : 'dark'}
            />
          </section>
        </div>

        {/* Bottom Action Controls */}
        <footer className="flex flex-wrap items-center justify-center gap-3 pb-2 pt-1">
          {!isOnlineMode || isOnlineHost ? (
            <button
              type="button"
              data-primary-cta="true"
              onClick={onPlayAgain}
              className="inline-flex items-center gap-2 rounded-xl border border-[#fff0be] px-6 py-3 font-display text-sm font-bold text-[#1a1109] shadow-[0_8px_22px_rgba(0,0,0,0.5)] transition-transform hover:brightness-105 active:scale-[0.98]"
              style={{
                background:
                  'linear-gradient(180deg, #f5dfab 0%, #d8ab54 55%, #b5842e 100%)',
              }}
            >
              <RefreshCw className="h-4 w-4" />
              <span>
                {isOnlineMode
                  ? isEn ? 'Host Start Next Match' : '房主开启下一局'
                  : isEn ? 'Play Again (Same Table)' : '原班人马再来一局'}
              </span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#c99c4a]/50 bg-[#1a110b] px-5 py-3 text-sm font-semibold text-[#f5dfab]">
              <span>
                {isEn
                  ? 'Waiting for host to start next match or return to room…'
                  : '等待房主开启下一局或返回房间…'}
              </span>
            </div>
          )}

          {isOnlineMode && isOnlineHost && onReturnOnlineRoom && (
            <button
              type="button"
              onClick={onReturnOnlineRoom}
              className="inline-flex items-center gap-2 rounded-xl border border-[#c99c4a]/65 bg-[#281a11] px-5 py-3 text-sm font-semibold text-[#f5dfab] shadow-md transition-colors hover:bg-[#382518]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>{isEn ? 'Back to Room Settings' : '回到联机房间调规则'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenTruthPad}
            className="inline-flex items-center gap-2 rounded-xl border border-[#c99c4a]/65 bg-[#281a11] px-5 py-3 text-sm font-semibold text-[#f5dfab] shadow-md transition-colors hover:bg-[#382518]"
          >
            <ScrollText className="h-4 w-4" />
            <span>{isEn ? 'View Full Scoreboard' : '查看完整真理之书'}</span>
          </button>

          <button
            type="button"
            onClick={onReturnLobby}
            className="inline-flex items-center gap-2 rounded-xl border border-[#c99c4a]/45 bg-[#112c24] px-5 py-3 text-sm font-semibold text-[#e6dfd1] shadow-md transition-colors hover:border-[#e2be76]/75 hover:bg-[#193d32]"
          >
            <Home className="h-4 w-4" />
            <span>
              {isOnlineMode
                ? isEn ? 'Leave Room to Lobby' : '离开房间回大厅'
                : isEn ? 'Return to Lobby' : '返回牌桌大厅'}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
};
