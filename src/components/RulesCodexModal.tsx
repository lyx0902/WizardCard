import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Compass,
  HelpCircle,
  Keyboard,
  Layers,
  Scale,
  Shield,
  Sliders,
  Sparkles,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import {
  ALL_SPECIAL_CARDS,
  SUITS,
  SUIT_META,
  type Card,
  type SpecialCardKind,
} from '../engine/types';
import { SPECIAL_CARD_META } from '../engine/deck';
import { PlayingCard } from './PlayingCard';
import { NoTrumpCrest, SpecialCrest, SuitCrest } from './SuitCrest';

export type RulesCodexTab = 'core' | 'variants' | 'anniversary' | 'strategy';

export interface RulesCodexModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: RulesCodexTab;
}

const DEMO_WIZARD_CARD: Card = {
  id: 'codex-wiz-blue',
  kind: 'wizard',
  variant: 'blue',
};

const DEMO_JESTER_CARD: Card = {
  id: 'codex-jes-red',
  kind: 'jester',
  variant: 'red',
};

const DEMO_SPECIAL_CARDS: Record<SpecialCardKind, Card> = {
  dragon: { id: 'codex-spc-dragon', kind: 'special', special: 'dragon' },
  fairy: { id: 'codex-spc-fairy', kind: 'special', special: 'fairy' },
  bomb: { id: 'codex-spc-bomb', kind: 'special', special: 'bomb' },
  werewolf: { id: 'codex-spc-werewolf', kind: 'special', special: 'werewolf' },
  juggler: { id: 'codex-spc-juggler', kind: 'special', special: 'juggler' },
  cloud: { id: 'codex-spc-cloud', kind: 'special', special: 'cloud' },
  shapeshifter: {
    id: 'codex-spc-shapeshifter',
    kind: 'special',
    special: 'shapeshifter',
  },
};

const TABS: ReadonlyArray<{
  id: RulesCodexTab;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'core', label: '核心规则', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'variants', label: 'BGA 变体选项', icon: <Sliders className="h-3.5 w-3.5" /> },
  {
    id: 'anniversary',
    label: '25周年特殊牌图鉴',
    icon: <Wand2 className="h-3.5 w-3.5" />,
  },
  {
    id: 'strategy',
    label: '边界裁定与高阶技巧',
    icon: <Compass className="h-3.5 w-3.5" />,
  },
];

export const RulesCodexModal: React.FC<RulesCodexModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'core',
}) => {
  const [activeTab, setActiveTab] = useState<RulesCodexTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="巫师牌官方规则与图鉴"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-2xl border-2 border-[#c99c4a]/80 bg-[#1a110b] shadow-[0_24px_64px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Walnut & Brass Book Header */}
        <div className="walnut-surface flex flex-wrap items-center justify-between gap-3 border-b border-[#c99c4a]/50 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2be76]/75 bg-[#2d1d10] text-[#f5dfab]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#f5dfab] sm:text-xl">
                巫师牌典藏法典 · 规则与图鉴
              </h2>
              <p className="text-xs text-[#cbb894]">
                完整收录官方 AMIGO 标准、Board Game Arena 变体与 25 周年纪念特殊牌
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭规则图鉴"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#c99c4a]/45 bg-[#22150e] text-[#e2be76] transition-colors hover:bg-[#362317] hover:text-[#fff3cf]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#c99c4a]/45 bg-[#150d08] px-4 py-2.5 sm:px-5">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all sm:text-sm ${
                  active
                    ? 'border-[#fff0be] bg-[#d8ab54] text-[#1a1109] shadow-sm'
                    : 'border-[#c99c4a]/30 bg-[#21150d] text-[#d9c7a3] hover:border-[#c99c4a]/70 hover:text-[#f5dfab]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Illuminated Parchment Content Pages */}
        <div className="parchment-surface flex-1 overflow-y-auto px-5 py-5 text-[#2a1d14] sm:px-7">
          {/* ===================== TAB 1: 核心规则 ===================== */}
          {activeTab === 'core' && (
            <div className="space-y-5">
              {/* Deck Composition */}
              <section className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#7d5c24]" />
                  <h3 className="font-display text-base font-bold text-[#2a1d14]">
                    一、牌组构成（标准 60 张）
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-[#3d2d20]">
                  经典巫师牌由 <strong>52 张阵营数字牌</strong>（四大奇幻种族各 1–13 点）与{' '}
                  <strong>4 张巫师 (W)</strong>、<strong>4 张小丑 (N)</strong> 组成。开启 25 周年纪念扩展后可额外加入最多 7 张特殊牌（总计 67 张）。
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {SUITS.map((suit) => {
                    const meta = SUIT_META[suit];
                    return (
                      <div
                        key={suit}
                        className="flex items-center gap-2.5 rounded-lg border border-[#c8ae7d]/70 bg-[#faf2df] px-3 py-2"
                      >
                        <SuitCrest suit={suit} size={22} />
                        <div>
                          <div className="font-display text-xs font-bold text-[#2a1d14]">
                            {meta.nameZh}
                          </div>
                          <div className="font-mono-num text-[11px] text-[#5d4a3a]">
                            1 – 13 点
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Round Progression & Trump */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Target className="h-4 w-4 text-[#7d5c24]" />
                    <h3 className="font-display text-base font-bold text-[#2a1d14]">
                      二、轮次推进与定主规则
                    </h3>
                  </div>
                  <ul className="space-y-1.5 text-sm leading-relaxed text-[#3d2d20]">
                    <li>
                      • <strong>逐轮递增发牌</strong>：第 1 轮每人 1 张，第 2 轮每人 2 张……直至牌堆发完（3人 20 轮 / 4人 15 轮 / 5人 12 轮 / 6人 10 轮）。
                    </li>
                    <li>
                      • <strong>翻开王牌</strong>：发完手牌后翻开牌堆顶 1 张决定本轮王牌花色：
                      <ul className="mt-1 space-y-1 pl-4 text-xs text-[#4b3a2c]">
                        <li>1. 翻出数字牌 → 该花色为本轮王牌。</li>
                        <li>2. 翻出巫师 → 由本轮庄家自由指定一种王牌花色。</li>
                        <li className="flex items-center gap-1">
                          <span>3. 翻出小丑或最后一轮无余牌 → 本轮无王牌</span>
                          <NoTrumpCrest size={13} />
                          <span>。</span>
                        </li>
                      </ul>
                    </li>
                  </ul>
                </section>

                <section className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-[#7d5c24]" />
                    <h3 className="font-display text-base font-bold text-[#2a1d14]">
                      三、跟花与比大小顺位
                    </h3>
                  </div>
                  <ul className="space-y-1.5 text-sm leading-relaxed text-[#3d2d20]">
                    <li>
                      • <strong>必须跟花</strong>：手中有领出花色的数字牌时，出数字牌必须跟出该花色；无该花色时可垫任意牌或出王牌毙吃。
                    </li>
                    <li>
                      • <strong>豁免特权</strong>：<strong>巫师、小丑与全部 25 周年特殊牌</strong>可在任意时机无视领出花色打出！
                    </li>
                    <li>
                      • <strong>胜负层级（由高到低）</strong>：
                      <div className="mt-1.5 rounded-lg border border-[#c8ae7d] bg-[#f4e7ca] px-2.5 py-1.5 font-semibold text-xs text-[#2a1d14]">
                        最先打出的巫师 &gt; 最大王牌数字 &gt; 最大领出花色数字 &gt; 全场皆小丑时最先出小丑者胜
                      </div>
                    </li>
                  </ul>
                </section>
              </div>

              {/* Official Scoring Formula */}
              <section className="rounded-xl border border-[#b48940]/80 bg-[#f6e8c8]/90 p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <Scale className="h-4 w-4 text-[#7d5c24]" />
                  <h3 className="font-display text-base font-bold text-[#2a1d14]">
                    四、官方计分公式（真理之书规则）
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#15803d]/45 bg-[#ecfdf5]/90 p-3">
                    <div className="font-display text-sm font-bold text-[#14532d]">
                      精准命中（实赢 = 预测）
                    </div>
                    <div className="mt-1 font-mono-num text-base font-bold text-[#14532d]">
                      +20 + 10 × 赢墩数
                    </div>
                    <p className="mt-1 text-xs text-[#1f5c35]">
                      示例：叫 0 吃 0 得 <strong>+20 分</strong>；叫 3 吃 3 得{' '}
                      <strong>+50 分</strong>；叫 5 吃 5 得 <strong>+70 分</strong>。
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#c82829]/45 bg-[#fef2f2]/90 p-3">
                    <div className="font-display text-sm font-bold text-[#991b1b]">
                      预测失手（实赢 ≠ 预测）
                    </div>
                    <div className="mt-1 font-mono-num text-base font-bold text-[#991b1b]">
                      -10 × |实赢 - 预测|
                    </div>
                    <p className="mt-1 text-xs text-[#7f1d1d]">
                      示例：叫 3 吃 1 扣 <strong>-20 分</strong>；叫 0 吃 2 扣{' '}
                      <strong>-20 分</strong>；差 1 墩扣 <strong>-10 分</strong>。
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* ===================== TAB 2: BGA 变体选项 ===================== */}
          {activeTab === 'variants' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  AMIGO 锦标赛（10 轮官方赛制）
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  国际锦标赛与 BGA 排位赛常用节奏，固定进行 10 轮，跳开前期纯运气低张或均匀提速：
                </p>
                <div className="mt-2.5 space-y-1 font-mono-num text-xs text-[#4b3a2c]">
                  <div>• 3人局：2, 4, 6, 8, 10, 12, 14, 16, 18, 20 张</div>
                  <div>• 4人局：1, 3, 5, 7, 9, 11, 12, 13, 14, 15 张</div>
                  <div>• 5人局：2, 4, 5, 6, 7, 8, 9, 10, 11, 12 张</div>
                  <div>• 6人局：1, 2, 3, 4, 5, 6, 7, 8, 9, 10 张</div>
                </div>
              </article>

              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  BGA 精选 6 轮 / 前 5 轮 / 前 7 轮
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  <strong>精选 6 轮（Special 6）</strong>跨越开局、中盘与满张决战（例如 4 人局为 2, 5, 8, 10, 13, 15 张），在 15 分钟内体验完整策略梯度；前 5/7 轮则适合轻量快速热身。
                </p>
              </article>

              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  BGA ±1 不可相等（Hook Rule）
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  每轮最后叫分的庄家所叫墩数，<strong>不得令全场总叫墩数恰好等于本轮发牌数</strong>。这迫使每轮至少有一位玩家必然失手，大幅提升抢墩与破局对抗性！
                </p>
              </article>

              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  官方加拿大规则（Canadian Rule）
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  源自北美冠军赛的平衡禁平机制，仅在同时满足以下两条时限制庄家：
                </p>
                <ul className="mt-1.5 space-y-1 text-xs text-[#4b3a2c]">
                  <li>1. 庄家当前积分必须处于<strong>严格独自第一名</strong>（并列第一不受限）。</li>
                  <li>2. <strong>叫 0 墩永远合法</strong>，绝不会被禁止。</li>
                </ul>
              </article>

              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  隐藏叫分 vs 绝密叫分（Hidden / Secret）
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  全员同时在暗中提交本轮预测，彻底消除顺位先后手信息差：
                </p>
                <ul className="mt-1.5 space-y-1 text-xs text-[#4b3a2c]">
                  <li>• <strong>隐藏叫分</strong>：全员提交完毕后，在第 1 墩出牌前统一亮出。</li>
                  <li>• <strong>绝密叫分</strong>：整轮出牌期间持续保密，直至轮末计分才全部揭晓！</li>
                </ul>
              </article>

              <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/90 p-4">
                <h3 className="font-display text-base font-bold text-[#2a1d14]">
                  BGA 预见变体（Foresight Round 1）
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#3d2d20]">
                  仅在第 1 轮（每人 1 张牌）生效：你能清楚看见<strong>所有对手</strong>亮出的那张牌，却看不见自己手里拿的是什么（印第安扑克式推演），据此推断对手牌力并决定叫 0 还是叫 1！
                </p>
              </article>
            </div>
          )}

          {/* ===================== TAB 3: 25周年特殊牌图鉴 ===================== */}
          {activeTab === 'anniversary' && (
            <div className="space-y-5">
              {/* Classic Special Anchors: Wizard & Jester */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-2 font-display text-base font-bold text-[#2a1d14]">
                  <Sparkles className="h-4 w-4 text-[#7d5c24]" />
                  <span>基础核心特殊牌（标准 60 张常驻）</span>
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="flex items-center gap-3.5 rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-3.5">
                    <PlayingCard
                      card={DEMO_WIZARD_CARD}
                      size="md"
                      styleMode="original"
                      className="shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <SpecialCrest kind="wizard" size={16} />
                        <span className="font-display text-sm font-bold text-[#2a1d14]">
                          巫师 · Wizard（牌组共 4 张）
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#4b3a2c]">
                        任意时机无视跟花打出。压倒全部数字牌与王牌；同墩若有多张巫师，<strong>最先打出者</strong>获胜（后出巫师安全弃墩）。
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5 rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-3.5">
                    <PlayingCard
                      card={DEMO_JESTER_CARD}
                      size="md"
                      styleMode="original"
                      className="shrink-0"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <SpecialCrest kind="jester" size={16} />
                        <span className="font-display text-sm font-bold text-[#2a1d14]">
                          小丑 · Jester（牌组共 4 张）
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#4b3a2c]">
                        任意时机无视跟花打出，且不设定领出花色。通常必输用于控墩；唯有当同墩全员都打出小丑时，<strong>最先出小丑者</strong>赢得该墩。
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* All 7 25th Anniversary Special Cards */}
              <div>
                <h3 className="mb-2.5 flex items-center gap-2 font-display text-base font-bold text-[#2a1d14]">
                  <Wand2 className="h-4 w-4 text-[#7d5c24]" />
                  <span>25 周年纪念扩展 7 张秘法特殊牌</span>
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {ALL_SPECIAL_CARDS.map((kind) => {
                    const meta = SPECIAL_CARD_META[kind];
                    return (
                      <div
                        key={kind}
                        className="flex items-start gap-3.5 rounded-xl border border-[#b99b66]/75 bg-[#fdf9ee]/92 p-3.5 shadow-sm"
                      >
                        <PlayingCard
                          card={DEMO_SPECIAL_CARDS[kind]}
                          size="md"
                          styleMode="illustrated"
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <SpecialCrest kind={kind} size={16} />
                            <span className="font-display text-sm font-bold text-[#2a1d14]">
                              {meta.nameZh}
                            </span>
                            <span className="text-xs font-medium text-[#6c5743]">
                              {meta.nameEn}
                            </span>
                            <span className="rounded bg-[#2a1d14] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#f5dfab]">
                              {meta.badge}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#7d5c24]">
                            {meta.shortRuleZh}
                          </div>
                          <p className="text-xs leading-relaxed text-[#4b3a2c]">
                            {meta.detailedRuleZh}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Official Combo Interactions Box */}
              <section className="rounded-xl border-2 border-[#a87e38]/75 bg-[#f4e4bf]/90 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-[#991b1b]" />
                  <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                    特殊牌经典联动与冲突裁定（官方标准）
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed text-[#3a2a1e]">
                  <li>
                    • <strong>巨龙 + 仙女</strong>：同墩同时出现时触发「以柔克刚」，<strong>仙女反杀巨龙赢得本墩</strong>（即使同墩还有巫师或王牌，依然由仙女获胜）。
                  </li>
                  <li>
                    • <strong>炸弹 + 云朵</strong>：炸弹将本墩作废且无人获胜，因此<strong>云朵的 ±1 改叫效果不触发</strong>。
                  </li>
                  <li>
                    • <strong>炸弹 + 杂耍者</strong>：即使本墩被炸弹取消，只要玩家手中仍有余牌，<strong>杂耍者的全员向左传 1 张牌依然正常触发</strong>！
                  </li>
                  <li>
                    • <strong>炸弹与下一墩领出权</strong>：被炸弹取消的这一墩不计入任何人的赢墩数，但原本按牌力应赢下该墩的玩家仍获得下一墩的优先领出权。
                  </li>
                </ul>
              </section>
            </div>
          )}

          {/* ===================== TAB 4: 边界裁定与高阶技巧 ===================== */}
          {activeTab === 'strategy' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-4">
                  <div className="flex items-start gap-2">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7d5c24]" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                        Q1：首家出小丑、次家出巫师，第三家是否还定花色？
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4b3a2c]">
                        <strong>是的（AMIGO / BGA 默认标准）！</strong>
                        只有当巫师作为「首家第一张牌」领出时本墩才无领出花色。若首家是小丑、第二家接巫师，第三家打出的第一张数字牌依然会确立领出花色，迫使后续玩家必须跟出该花色（也可在大厅关闭此开关）。
                      </p>
                    </div>
                  </div>
                </article>

                <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-4">
                  <div className="flex items-start gap-2">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7d5c24]" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                        Q2：全员都出小丑（或仙女）时由谁赢墩？
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4b3a2c]">
                        若全场只出了小丑，由<strong>最先打出小丑的玩家</strong>赢得本墩。若同时出现仙女但没有巨龙，由于仙女严格弱于小丑，仍由最先打出的小丑（或非仙女零牌）获胜。
                      </p>
                    </div>
                  </div>
                </article>

                <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-4">
                  <div className="flex items-start gap-2">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7d5c24]" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                        Q3：桌上已有巫师时，打出第二张巫师会怎样？
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4b3a2c]">
                        <strong>第二张巫师绝不会赢墩！</strong>
                        这是高阶控墩核心技巧：当你已经达成目标墩数（或叫 0 墩）却担心手里残留巫师在尾局被迫领出爆墩时，趁对手先出巫师的回合果断跟出第二张巫师即可安全卸货。
                      </p>
                    </div>
                  </div>
                </article>

                <article className="rounded-xl border border-[#b99b66]/70 bg-[#fdf9ee]/92 p-4">
                  <div className="flex items-start gap-2">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#7d5c24]" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                        Q4：超叫局与欠叫局的核心战术差异
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#4b3a2c]">
                        • <strong>超叫局（总叫 &gt; 本轮墩数）</strong>：全场抢墩激烈，大牌频出，中等点数的边花牌反而容易安全逃脱，但手中需要吃墩的高牌要尽早兑现。<br />
                        • <strong>欠叫局（总叫 &lt; 本轮墩数）</strong>：人人都在丢大牌避墩，此时手里留着中等王牌或单张大牌极易在残局被「塞墩」，建议及早主动清理危险高牌。
                      </p>
                    </div>
                  </div>
                </article>
              </div>

              {/* Keyboard Shortcuts Reference */}
              <section className="rounded-xl border border-[#b48940]/75 bg-[#f6e8c8]/90 p-4">
                <div className="mb-2.5 flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-[#7d5c24]" />
                  <h3 className="font-display text-sm font-bold text-[#2a1d14]">
                    快捷键与操作指南
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { key: 'Tab', desc: '随时打开 / 关闭真理之书计分板' },
                    { key: 'Esc', desc: '关闭当前规则、图鉴或选牌弹窗' },
                    { key: '点击手牌', desc: '高亮合法牌面，悬停查看不可出原因' },
                    { key: 'AI 思路透视', desc: '在大厅开启后可实时学习 AI 决策评分' },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col gap-1 rounded-lg border border-[#c8ae7d] bg-[#fffaf0] px-3 py-2"
                    >
                      <kbd className="w-fit rounded bg-[#2a1d14] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#f5dfab]">
                        {item.key}
                      </kbd>
                      <span className="text-[#4b3a2c]">{item.desc}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="walnut-surface flex items-center justify-between border-t border-[#c99c4a]/45 px-5 py-3">
          <span className="text-xs text-[#cbb894]">
            所有规则裁定均由确定性引擎严格执行并通过单元测试验证
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#e2be76]/70 bg-[#2c1c11] px-4 py-1.5 text-xs font-bold text-[#f5dfab] transition-colors hover:bg-[#3e2818]"
          >
            我已了解 · 返回牌桌
          </button>
        </div>
      </div>
    </div>
  );
};
