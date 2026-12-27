import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crown,
  History,
  Layers,
  ScrollText,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  type AiThoughtTrace,
  type GameLogEntry,
  type GameState,
  type PlayedCard,
  type TrickRecord,
} from '../engine/types';
import {
  formatCardName,
  getPlayerDisplayName,
  getSuitRace,
  localizeCandidateLabel,
  localizeLogMessage,
  localizeThoughtSummary,
  useLanguage,
} from '../i18n';
import { CharacterAvatar } from './CharacterAvatar';
import { PlayingCard } from './PlayingCard';
import { SpecialCrest, SuitCrest } from './SuitCrest';

export type SidePanelTab = 'lastTrick' | 'log' | 'aiThoughts';

export interface SidePanelProps {
  state: GameState;
  isOpen: boolean;
  onClose: () => void;
  onOpenTruthPad: () => void;
  requestedTab?: { tab: SidePanelTab; nonce: number } | null;
}

const THOUGHT_PHASE_LABEL: Record<AiThoughtTrace['phase'], { zh: string; en: string }> = {
  bidding: { zh: '叫分推演', en: 'Bid Eval' },
  playing: { zh: '出牌决策', en: 'Card Play' },
  trump: { zh: '定王选择', en: 'Trump Pick' },
  cloud: { zh: '云朵调分', en: 'Cloud Adjust' },
  juggler: { zh: '杂耍传牌', en: 'Juggler Pass' },
};

function getLogTone(type: GameLogEntry['type']): string {
  switch (type) {
    case 'round':
      return 'border-l-[#e2be76] bg-[#2a1f12]/55 text-[#f5dfab]';
    case 'trump':
    case 'werewolf':
      return 'border-l-violet-400 bg-violet-950/35 text-violet-100';
    case 'bid':
      return 'border-l-sky-400 bg-sky-950/30 text-sky-100';
    case 'trick':
      return 'border-l-emerald-400 bg-emerald-950/35 text-emerald-100';
    case 'special':
      return 'border-l-amber-400 bg-amber-950/40 text-amber-100';
    case 'score':
      return 'border-l-[#fde68a] bg-[#362811]/65 text-[#fff2cc]';
    default:
      return 'border-l-[#7a694c] bg-[#0f241e]/60 text-[#dfd3b8]';
  }
}

function isTrickPlayTrump(play: PlayedCard, state: GameState): boolean {
  if (state.trumpSuit === null) return false;
  if (play.card.kind === 'number') {
    return play.card.suit === state.trumpSuit;
  }
  if (
    play.card.kind === 'special' &&
    (play.card.special === 'juggler' || play.card.special === 'cloud') &&
    play.options?.declaredSuit === state.trumpSuit
  ) {
    return true;
  }
  return false;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  state,
  isOpen,
  onClose,
  onOpenTruthPad,
  requestedTab,
}) => {
  const { lang, isEn } = useLanguage();
  const [activeTab, setActiveTab] = useState<SidePanelTab>('lastTrick');
  const [viewedTrickOffset, setViewedTrickOffset] = useState<number>(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Sync external tab requests (e.g. clicking "上一墩" in TrickArea)
  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab.tab);
      if (requestedTab.tab === 'lastTrick') {
        setViewedTrickOffset(0);
      }
    }
  }, [requestedTab]);

  // Reset trick stepper to latest whenever a new trick completes
  useEffect(() => {
    setViewedTrickOffset(0);
  }, [state.roundIndex, state.roundTricks.length]);

  // Auto-scroll Action Log to latest event
  useEffect(() => {
    if (isOpen && activeTab === 'log') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isOpen, activeTab, state.actionLog.length]);

  const playerMap = useMemo(
    () => new Map(state.players.map((p) => [p.id, p])),
    [state.players],
  );

  const aiPlayers = useMemo(
    () => state.players.filter((p) => !p.isHuman),
    [state.players],
  );

  if (!isOpen) return null;

  // Determine which completed trick to inspect (defaults to lastCompletedTrick)
  const completedTricks = state.roundTricks;
  const maxOffset = Math.max(0, completedTricks.length - 1);
  const clampedOffset = Math.min(viewedTrickOffset, maxOffset);
  const inspectedTrick: TrickRecord | null =
    completedTricks.length > 0
      ? completedTricks[completedTricks.length - 1 - clampedOffset]
      : state.lastCompletedTrick;

  const inspectedWinner = inspectedTrick?.winnerId
    ? playerMap.get(inspectedTrick.winnerId)
    : undefined;
  const inspectedNextLeader = inspectedTrick
    ? playerMap.get(inspectedTrick.nextLeaderId)
    : undefined;

  return (
    <>
      {/* Subtle backdrop on < xl viewports where SidePanel slides over the table */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-x-0 top-12 bottom-0 z-30 bg-black/45 backdrop-blur-[1px] xl:hidden"
      />

      <aside
        aria-label={isEn ? 'Match Activity Panel' : '对局实况侧边栏'}
        className="fixed top-12 right-0 bottom-0 z-40 flex w-[300px] shrink-0 flex-col border-l border-[#c99c4a]/40 bg-[#0d1f1a]/98 shadow-[-10px_0_32px_rgba(0,0,0,0.62)] xl:static xl:top-auto xl:z-20 xl:h-full xl:shadow-none"
      >
        {/* Walnut Drawer Header */}
        <div className="walnut-surface flex items-center justify-between border-b border-[#c99c4a]/35 px-3 py-2.5 shrink-0">
          <h2 className="font-display text-sm font-bold tracking-wider text-[#f5dfab]">
            {isEn ? 'Match Feed' : '对局实况'}
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenTruthPad}
              title={isEn ? 'Open Pad of Truth Scoreboard (Tab)' : '打开真理之书记分簿 (Tab)'}
              className="inline-flex items-center gap-1 rounded-md border border-[#c99c4a]/45 bg-[#19352b] px-2 py-1 text-[11px] font-semibold text-[#f5dfab] transition-colors hover:border-[#f5dfab] hover:bg-[#23493b]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{isEn ? 'Scoreboard' : '真理之书'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close side panel' : '关闭实况面板'}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#c99c4a]/30 bg-[#1a120c] text-[#cbb894] transition-colors hover:border-[#e2be76] hover:text-[#fff2cc]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Three Crisp Tabs */}
        <div className="grid grid-cols-3 border-b border-[#c99c4a]/30 bg-[#150f0a] p-1 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('lastTrick')}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'lastTrick'
                ? 'border border-[#e2be76]/65 bg-[#1b3d31] text-[#fff2cc] shadow-sm'
                : 'border border-transparent text-[#b9a886] hover:bg-[#1e150e] hover:text-[#e9dbb9]'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? 'Last Trick' : '上一墩'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'log'
                ? 'border border-[#e2be76]/65 bg-[#1b3d31] text-[#fff2cc] shadow-sm'
                : 'border border-transparent text-[#b9a886] hover:bg-[#1e150e] hover:text-[#e9dbb9]'
            }`}
          >
            <ScrollText className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? 'Log' : '实录'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('aiThoughts')}
            className={`relative inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              activeTab === 'aiThoughts'
                ? 'border border-[#e2be76]/65 bg-[#1b3d31] text-[#fff2cc] shadow-sm'
                : 'border border-transparent text-[#b9a886] hover:bg-[#1e150e] hover:text-[#e9dbb9]'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5 shrink-0" />
            <span>{isEn ? 'AI Mind' : 'AI 透视'}</span>
            {state.config.showAiThoughts && (
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]"
              />
            )}
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-3 min-h-0">
          {/* ==================== TAB 1: LAST TRICK ==================== */}
          {activeTab === 'lastTrick' && (
            <div className="space-y-3">
              {!inspectedTrick ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c99c4a]/30 bg-[#0a1b16]/75 px-4 py-10 text-center">
                  <Layers className="h-8 w-8 text-[#8f7d5b] mb-2" />
                  <p className="text-xs font-semibold text-[#d9caa9]">
                    {isEn ? 'No completed tricks yet' : '尚无已完成的墩'}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#948469]">
                    {isEn
                      ? `Round ${state.roundIndex + 1}, Trick ${state.trickNumber} in progress. Completed tricks appear here.`
                      : `当前正在进行第 ${state.roundIndex + 1} 轮第 ${state.trickNumber} 墩，本墩结算后将在此保留完整牌面回看。`}
                  </p>
                </div>
              ) : (
                <>
                  {/* Trick Header & Stepper */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#c99c4a]/35 bg-[#122a22]/90 px-2.5 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num text-xs font-bold text-[#f5dfab]">
                        {isEn ? `Trick ${inspectedTrick.trickNumber}` : `第 ${inspectedTrick.trickNumber} 墩`}
                      </span>
                      {inspectedTrick.ledSuit ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/35 bg-[#0c1d18] px-2 py-0.5 text-[10px] text-[#e7d8b7]">
                          <SuitCrest suit={inspectedTrick.ledSuit} size={11} />
                          <span>{getSuitRace(inspectedTrick.ledSuit, lang)}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#c99c4a]/25 bg-[#0c1d18] px-2 py-0.5 text-[10px] text-[#b4a483]">
                          <Compass className="h-2.5 w-2.5" />
                          <span>{isEn ? 'Free' : '自由'}</span>
                        </span>
                      )}
                    </div>

                    {completedTricks.length > 1 && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={clampedOffset >= maxOffset}
                          onClick={() =>
                            setViewedTrickOffset((v) =>
                              Math.min(maxOffset, v + 1),
                            )
                          }
                          title={isEn ? 'Previous trick' : '查看更早一墩'}
                          className="rounded p-1 text-[#cbb894] hover:bg-[#1e4035] disabled:opacity-35"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={clampedOffset <= 0}
                          onClick={() =>
                            setViewedTrickOffset((v) => Math.max(0, v - 1))
                          }
                          title={isEn ? 'Next trick' : '查看更近一墩'}
                          className="rounded p-1 text-[#cbb894] hover:bg-[#1e4035] disabled:opacity-35"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Winner / Bomb / Inversion Summary Banner */}
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                      inspectedTrick.wasBombed
                        ? 'border-orange-400/60 bg-orange-950/60 text-orange-100'
                        : inspectedTrick.hadDragonFairyInversion
                          ? 'border-sky-400/65 bg-sky-950/60 text-sky-100'
                          : 'border-[#e2be76]/55 bg-[#233a2e]/80 text-[#fff1cb]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {inspectedTrick.wasBombed ? (
                        <>
                          <SpecialCrest kind="bomb" size={14} />
                          <span>
                            {isEn
                              ? `Bombed · ${inspectedNextLeader ? getPlayerDisplayName(inspectedNextLeader, 'en') : 'Next'} leads`
                              : `炸弹作废 · 下墩由 ${inspectedNextLeader?.name ?? '下一位'} 领出`}
                          </span>
                        </>
                      ) : inspectedTrick.hadDragonFairyInversion ? (
                        <>
                          <SpecialCrest kind="fairy" size={14} />
                          <span>
                            {isEn
                              ? `Fairy slew Dragon! ${inspectedWinner ? getPlayerDisplayName(inspectedWinner, 'en') : 'Winner'} won`
                              : `仙女反杀巨龙！${inspectedWinner?.name ?? '胜者'} 获胜`}
                          </span>
                        </>
                      ) : (
                        <>
                          <Trophy className="h-3.5 w-3.5 shrink-0 text-[#fde68a]" />
                          <span>
                            {isEn
                              ? `${inspectedWinner ? getPlayerDisplayName(inspectedWinner, 'en') : 'Winner'} won the trick`
                              : `${inspectedWinner?.name ?? '胜者'} 赢得本墩`}
                          </span>
                        </>
                      )}
                    </div>

                    {(inspectedTrick.triggeredCloud ||
                      inspectedTrick.triggeredJuggler) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {inspectedTrick.triggeredCloud && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/50 bg-sky-950/80 px-2 py-0.5 text-[10px] text-sky-200">
                            <SpecialCrest kind="cloud" size={10} />
                            <span>{isEn ? 'Cloud Adjust' : '云朵调分'}</span>
                          </span>
                        )}
                        {inspectedTrick.triggeredJuggler && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-950/80 px-2 py-0.5 text-[10px] text-amber-200">
                            <SpecialCrest kind="juggler" size={10} />
                            <span>{isEn ? 'Juggler Pass' : '杂耍传牌'}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Played Cards List with mini PlayingCard size="xs" */}
                  <div className="space-y-2">
                    {inspectedTrick.plays.map((play, idx) => {
                      const p = playerMap.get(play.playerId);
                      const isWinner =
                        !inspectedTrick.wasBombed &&
                        inspectedTrick.winnerId === play.playerId;
                      const isLeader = idx === 0;

                      return (
                        <div
                          key={`${inspectedTrick.trickNumber}-${play.playerId}-${play.card.id}`}
                          className={`flex items-center gap-2.5 rounded-lg border p-2 ${
                            isWinner
                              ? 'border-[#e2be76]/70 bg-[#24392c]/80'
                              : 'border-[#c99c4a]/22 bg-[#0c201a]/85'
                          }`}
                        >
                          <PlayingCard
                            card={play.card}
                            options={play.options}
                            size="xs"
                            styleMode={state.config.cardStyle}
                            isTrump={isTrickPlayTrump(play, state)}
                            isWinning={isWinner}
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate text-xs font-semibold text-[#f5ebd4]">
                                {p ? getPlayerDisplayName(p, lang) : play.playerId}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {isLeader && (
                                  <span className="rounded border border-[#c99c4a]/40 bg-[#1a2f27] px-1.5 py-[1px] text-[9px] font-medium text-[#e2be76]">
                                    {isEn ? 'Lead' : '领出'}
                                  </span>
                                )}
                                {isWinner && (
                                  <span className="inline-flex items-center gap-0.5 rounded border border-[#fde68a]/80 bg-[#52370f] px-1.5 py-[1px] text-[9px] font-bold text-[#fff3cd]">
                                    <Crown className="h-2.5 w-2.5 text-[#fde68a]" />
                                    <span>{isEn ? 'Win' : '胜'}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <p className="mt-1 text-[11px] font-medium text-[#c9b998]">
                              {formatCardName(play.card, lang, play.options)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ==================== TAB 2: ACTION LOG ==================== */}
          {activeTab === 'log' && (
            <div className="space-y-1.5">
              {state.actionLog.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#c99c4a]/25 bg-[#0a1b16]/75 px-4 py-8 text-center text-xs text-[#948469]">
                  {isEn ? 'Match events will appear here in real time' : '对局实录将随出牌实时记录'}
                </div>
              ) : (
                state.actionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-r-md border-l-2 px-2.5 py-1.5 text-[11px] leading-relaxed ${getLogTone(entry.type)}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[10px] opacity-80">
                      <span className="font-mono-num font-bold">
                        R{entry.roundNumber}
                        {entry.trickNumber !== undefined
                          ? `·T${entry.trickNumber}`
                          : ''}
                      </span>
                    </div>
                    <p>{localizeLogMessage(entry.messageZh, lang)}</p>
                  </div>
                ))
              )}
              <div ref={logEndRef} />
            </div>
          )}

          {/* ==================== TAB 3: AI THOUGHTS INSPECTOR ==================== */}
          {activeTab === 'aiThoughts' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 rounded-lg border border-[#c99c4a]/25 bg-[#0a1d17]/85 px-2.5 py-1.5 text-[11px] text-[#cbb995]">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#e2be76]" />
                <span>
                  {state.config.showAiThoughts
                    ? isEn ? 'On-table AI thought bubbles active' : 'AI 桌面思考透视已开启'
                    : isEn
                      ? 'Table bubbles hidden; full AI scores shown below'
                      : '桌面气泡已隐藏，仍可在此检视 AI 决策评分'}
                </span>
              </div>

              {aiPlayers.map((ai) => {
                const trace = state.lastAiThought[ai.id];
                const candidates = trace?.candidateScores?.slice(0, 5) ?? [];
                const aiName = getPlayerDisplayName(ai, lang);

                let minScore = 0;
                let maxScore = 1;
                if (candidates.length > 0) {
                  const vals = candidates.map((c) => c.score);
                  minScore = Math.min(...vals);
                  maxScore = Math.max(...vals);
                }
                const span = maxScore - minScore;

                return (
                  <div
                    key={ai.id}
                    className="rounded-xl border border-[#c99c4a]/30 bg-[#0b211b]/90 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CharacterAvatar
                          avatarKey={ai.personaId ?? 'player'}
                          name={aiName}
                          accentColor={ai.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#f6ecd6]">
                            {aiName}
                          </div>
                          {trace && (
                            <span className="inline-block text-[10px] text-emerald-300/90">
                              {THOUGHT_PHASE_LABEL[trace.phase][lang]}
                            </span>
                          )}
                        </div>
                      </div>

                      {trace?.expectedTricks !== undefined && (
                        <span className="shrink-0 rounded-full border border-emerald-400/45 bg-emerald-950/75 px-2 py-0.5 font-mono-num text-[10px] font-semibold text-emerald-200">
                          {isEn
                            ? `Est. ${trace.expectedTricks.toFixed(2)}`
                            : `预期 ${trace.expectedTricks.toFixed(2)} 墩`}
                        </span>
                      )}
                    </div>

                    {trace ? (
                      <>
                        <p className="mt-2 rounded-md border border-[#c99c4a]/18 bg-[#081713]/85 px-2 py-1.5 text-[11px] leading-relaxed text-[#e6d9bc]">
                          {localizeThoughtSummary(trace.summaryZh, lang)}
                        </p>

                        {candidates.length > 0 && (
                          <div className="mt-2 space-y-1.5">
                            {candidates.map((cand, idx) => {
                              const pct =
                                span > 0.0001
                                  ? Math.round(
                                      18 + ((cand.score - minScore) / span) * 82,
                                    )
                                  : 100;
                              const isTop = idx === 0;
                              return (
                                <div key={`${cand.label}-${idx}`} className="space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 text-[10px]">
                                    <span
                                      className={`truncate font-medium ${
                                        isTop
                                          ? 'text-[#fde68a]'
                                          : 'text-[#c2b293]'
                                      }`}
                                    >
                                      {localizeCandidateLabel(cand.label, lang)}
                                    </span>
                                    <span className="shrink-0 font-mono-num text-[#d8c8a8]">
                                      {cand.score.toFixed(2)}
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#06120f]">
                                    <div
                                      style={{ width: `${pct}%` }}
                                      className={`h-full rounded-full transition-all duration-300 ${
                                        isTop
                                          ? 'bg-gradient-to-r from-emerald-500 to-[#e2be76]'
                                          : 'bg-[#467563]'
                                      }`}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="mt-2 text-[11px] text-[#8d7d62]">
                        {isEn
                          ? "Awaiting this AI's next decision..."
                          : '等待该 AI 下一次思考决策...'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
