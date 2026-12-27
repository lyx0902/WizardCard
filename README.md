<div align="center">
  <img src="public/assets/app-icon.png" width="76" height="76" alt="WizardCard Logo" />
  <h1>WizardCard · 巫师牌</h1>
  <p><strong>完整复刻 BoardGameArena &amp; AMIGO 官方规则与 25 周年纪念扩展的桌面单机 &amp; 好友联机巫师牌</strong></p>
  <p>原版 60 张实绘卡面、25 周年 7 张特殊牌、六大策略 AI（ISMCTS）、GitHub Pages 网页直玩 &amp; Supabase 零后端好友联机、浅蓝极简 / 翡翠典藏双主题瞬切、全 68 张卡牌图鉴、单文件 .exe 开箱即玩</p>
  <p>v1.3.0 | <a href="LICENSE">MIT License</a> | Windows 桌面版 · Android APK · PWA 网页版 | <a href="https://lyx0902.github.io/WizardCard/">在线直玩</a></p>
  <p><strong>简体中文</strong> | <a href="README_EN.md">English</a></p>
  <p>
    <a href="#界面预览">界面预览</a> |
    <a href="#主要功能">主要功能</a> |
    <a href="#六大策略-ai-阵容与实测基准">六大策略 AI 与基准</a> |
    <a href="#快速启动与构建">快速启动</a> |
    <a href="#工程架构特殊牌数值与数据目录">架构与特殊牌速查</a> |
    <a href="#版权说明与致谢">版权说明</a>
  </p>
</div>

<p align="center">
  <img src="docs/images/hero-tabletop.png" alt="WizardCard 浅蓝极简主题实战牌桌全景" width="100%" />
</p>

> 基于 Electron + React + TypeScript 打造的纯本地离线单机《巫师牌》桌面应用，参照 [BoardGameArena《巫师牌》](https://zh-cn.boardgamearena.com/gamepanel?game=wizard)、AMIGO 官方标准规则与 **25 周年纪念扩展** 完整实现。无需联网、无需配置运行环境，前往 [GitHub Releases](https://github.com/lyx0902/WizardCard/releases/latest) 下载 **`WizardCard.exe`** 双击即可畅玩；支持原子级自动存档断点续玩，所有对局与生涯数据均安全保存在本机。

---

## 界面预览

<table>
  <tr>
    <th width="50%">浅蓝极简大厅：3–6 人组桌、AI 阵容与 BGA 全变体配置</th>
    <th width="50%">双页面主题瞬切：原样保留的「翡翠典藏」经典毛毡底座</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-lobby-azure.png" alt="浅蓝极简主题下的牌桌大厅与 BGA 全变体配置" width="100%" />
      <p>默认采用清透的<strong>浅蓝极简</strong>白蓝底座。左侧支持自定义昵称、3–6 人牌桌、快捷阵容预设与 6 位策略 AI 自由选座；右侧涵盖 BGA 全套局数模式、叫分变体与 25 周年扩展开关，底部固定吸底操作栏一键「发牌开局」。</p>
    </td>
    <td>
      <img src="docs/images/card-theme-emerald.png" alt="顶部一键切回经典翡翠典藏毛毡胡桃木桌面风格" width="100%" />
      <p>大厅与对局顶部栏均支持一键在<strong>「浅蓝极简」</strong>与<strong>「翡翠典藏」</strong>间无闪烁瞬切。浅蓝主题样式表采用物理动态挂载/卸载隔离，切回翡翠典藏时完整还原深翡翠毛毡、胡桃木与仿古黄铜质感，零串色且自动记忆偏好。</p>
    </td>
  </tr>
  <tr>
    <th>BGA 叫分浮盘：快捷键报墩与 ±1 / 加拿大禁叫规则</th>
    <th>AMIGO 原版卡牌图鉴：全 68 张原版实绘卡面与卡背全览</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-bidding-rules.png" alt="浅蓝极简牌桌中的 BGA 叫分浮盘与前家报墩汇总" width="100%" />
      <p>叫分阶段自动弹出清爽浮盘，支持 <code>0–9</code> 键盘快捷键单键报墩，实时汇总前家叫分与本轮总墩数差额；开启 <strong>BGA ±1 不可相等</strong>或<strong>官方加拿大规则</strong>时，自动锁死禁叫选项并给出清晰原因说明。</p>
    </td>
    <td>
      <img src="docs/images/card-gallery-all.png" alt="AMIGO 原版全 68 张卡牌典藏图鉴网格浏览" width="100%" />
      <p>大厅与牌桌顶部「规则图鉴」左侧均设有<strong>「卡牌图鉴」</strong>入口，完整收录 Franz Vohwinkel 绘制的 60 张 AMIGO 原版卡面（4 巫师、4 小丑、52 张四族插画）、经典裂纹熔岩卡背与 7 张 25 周年纪念牌，支持按种族分类筛选与三风格对比。</p>
    </td>
  </tr>
  <tr>
    <th>卡牌图鉴 1:1 高清放大灯箱与键盘翻页赏析</th>
    <th>真理之书记分簿与多轮积分走势折线图</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-gallery-zoom.png" alt="卡牌图鉴点击任意卡牌后的 1:1 高清放大赏析灯箱" width="100%" />
      <p>点击图鉴中任意一张卡牌即可进入 <strong>1:1 原生高清放大灯箱</strong>，清晰欣赏原版欧标修长画作、角标含义与完整规则说明，支持 <code>←</code> / <code>→</code> 方向键连续翻阅全部 68 张卡牌，按 <code>Esc</code> 逐层退出。</p>
    </td>
    <td>
      <img src="docs/images/card-truthpad.png" alt="真理之书纸质记分表与多玩家积分走势折线图并排对照" width="100%" />
      <p>完整还原 AMIGO / BGA 经典<strong>真理之书（Truth Pad）</strong>，每轮自动汇总每位玩家的预测/实吃命中印章与得分增减，并支持在「计分表 / 走势图 / 并排对照」之间切换，直观回看全场积分走势与逆转节点（对局中按 <code>Tab</code> 随时调出）。</p>
    </td>
  </tr>
  <tr>
    <th>25 周年纪念扩展 7 张特殊牌与全彩规则图鉴</th>
    <th>BGA 极清竞技牌面 + 右侧 AI 思路透视面板</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-codex-anniversary.png" alt="内置全彩中文规则书与 25 周年纪念扩展 7 张特殊牌图鉴" width="100%" />
      <p>内置四页签中文规则书（核心规则 / BGA 变体 / 25 周年特殊牌图鉴 / 边界裁定与高阶策略），详尽图解巨龙、仙女、炸弹、狼人、杂耍者、云朵与变形怪的精确点数与组合裁定。</p>
    </td>
    <td>
      <img src="docs/images/card-bga-classic-ai.png" alt="BGA 高对比极清牌面与右侧 AI 思考透视决策条" width="100%" />
      <p>对局顶部随时一键循环切换<strong>「原版 AMIGO / 典藏重绘 / BGA 极清」</strong>三种牌面风格；开启<strong>「AI 透视」</strong>后，可在右侧实况面板实时查看每位 AI 的期望赢墩估算、局势推演理由与候选出牌打分条。</p>
    </td>
  </tr>
  <tr>
    <th>好友共享联机等候室：6 位房间码、AI 补位与实时规则同步</th>
    <th>跨端联机实战牌桌：视角旋转、在线状态与快捷互动气泡</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-multiplayer-room.png" alt="浅蓝极简主题下的好友联机等候室、2x2 席位表与邀请链接" width="100%" />
      <p>支持 <strong>Windows 桌面 .exe 与 GitHub Pages 网页版跨端同桌</strong>。房主一键生成 6 位房间码与邀请链接发给好友，浏览器点开免下载入座；支持 3–6 人实时席位管理、空位随时指定 AI 补位以及房主动态同步 BGA 规则变体。</p>
    </td>
    <td>
      <img src="docs/images/card-multiplayer-table.png" alt="好友联机实战牌桌中的顶部房间码、在线好友状态灯与互动气泡" width="100%" />
      <p>每位好友始终以自己为底位顺时针旋转视角，手牌经 <strong>WebCrypto ECDH + AES-GCM</strong> 按席位独立加密下发防偷牌；顶部显示房间码快捷复制与快捷互动气泡，支持刷新自动重连以及好友掉线时房主一键切换 <strong>AI 临时托管</strong>。</p>
    </td>
  </tr>
</table>

---

## 主要功能

- **完整 BGA & AMIGO 官方规则引擎**：支持 **3 / 4 / 5 / 6 人**自由开桌，严格还原标准 60 张牌库（蓝·人类、绿·精灵、红·矮人、黄·巨人 `1–13` + 4 巫师 + 4 小丑）、王牌翻牌/庄家定王/末轮无王牌机制、跟花与小丑首出接巫师边界裁定，以及精确计分公式（命中 `+20 + 10×墩数`，误差 `-10×|差值|`）。
- **BGA 全套局数与叫分变体**：
  - **局数模式**：标准完整局（3–6 人对应 20 / 15 / 12 / 10 轮，启用纪念牌库自动适配 `floor(牌数/人数)`）、**AMIGO 官方锦标赛 10 轮**、**BGA 精选 6 轮**、前 5 轮快速局、前 7 轮进阶局与完全自定义轮次。
  - **叫分变体**：标准公开顺时针叫分、**BGA 隐藏叫分**（全员暗叫，第一墩前同时亮牌）、**BGA 绝密叫分**（整轮隐藏，轮末揭晓）、**BGA ±1 不可相等**、**官方加拿大规则**（仅独自领跑庄家受限且 `0` 永不禁止）及 **BGA 首轮预见盲牌变体（Foresight）**。
- **25 周年纪念扩展（7 张特殊牌可整体或单张开关）**：完整实装 **巨龙、仙女（同墩逆转斩巨龙）、炸弹（作废本墩并保留原胜者领出）、狼人（开局换王并重选王牌）、杂耍者（`7.5` 点 + 轮后全员向左暗传）、云朵（`9.75` 点 + 赢墩者立即 `±1` 改叫）、变形怪（化作巫师或小丑）**，连同炸弹+云朵+杂耍者等复杂连锁交互全部经过单元测试验证。
- **双页面主题 × 三风格牌面 × 全套原版图鉴**：
  - 顶部一键无闪烁切换 **「浅蓝极简」** 与 **「翡翠典藏」** 两大页面视觉底座。
  - 内置经过 `218×360` 高清插值与锐化优化的 **61 张 AMIGO 1996 原版实绘卡面与裂纹石卡背**，并可随时切换 **「典藏重绘版」** 与 **「BGA 极清竞技版」**。
  - 独立 **卡牌图鉴** 窗口展示全部 68 张卡面，支持分类筛选与 1:1 高清放大翻页。
- **零后端好友共享联机（Windows `.exe` × Android `.apk` × 网页端全端互通）**：基于 **Supabase Realtime（Broadcast + Presence）** 实现无需自建云主机与公网 IP 的 3–6 人实时约局（空位自动由 AI 补齐）；房主生成 6 位房间码与 GitHub Pages 邀请链接，好友浏览器或手机 App 点开即入座；内置 **WebCrypto ECDH + AES-GCM 端到端手牌加密**（防抓包偷牌）、断线令牌无缝重连与切屏回前台自动同步、离线 **AI 临时托管**、多端轮末就绪倒计时与快捷互动气泡，并附带免配置的「本机多标签回路」用于本地体验。
- **移动端横屏适配 × 离线 PWA × Android 原生 `.apk`**：针对手机横屏专门优化紧凑牌桌、安全区适配与**触屏两段防误触 / 上滑快出**交互；内置 PWA 离线缓存，安卓、iOS、鸿蒙手机浏览器均可「添加到主屏幕」离线全屏游玩；同步基于 **Capacitor** 提供横屏沉浸式 Android `.apk` 安装包（含物理返回键适配）。
- **桌面级视听与持久化体验**：内置实时总叫分超/欠叫提示条、上一墩回看、实时对局实录、真理之书记分簿与积分走势图、12 项生涯荣誉成就、零外部音频依赖的 **Web Audio API 程序化桌面音效**（洗牌、发牌、落牌、巫师奥术、小丑铃音、巨龙咆哮、仙女闪烁、炸弹爆破等），以及 Electron 原子写入自动存档与断点续玩。

---

## 六大策略 AI 阵容与实测基准

所有 AI 均严格通过 `getVisibleStateForPlayer` 信息隔离层进行决策，**绝不偷看隐藏手牌或绝密叫分**；在 BGA 预见首轮中亦遵循反转视野（看不见自己，通过枚举未知牌库对抗对手明牌计算精确胜率）。

### 六大策略性格矩阵

| AI 角色 | 称号 | 难度 | 核心决策算法 | 牌风标签 |
| :--- | :--- | :---: | :--- | :--- |
| **维克多 (Viktor)** | 奥林匹斯精算师 | **大师级** | 缺门记牌推理 + 蒙特卡洛期望叫分 + 约束采样 **ISMCTS**（140 迭代）+ 对手控墩阻击 | `ISMCTS 搜索` `缺门记牌` `期望精算` `精准阻击` |
| **卡米拉 (Camilla)** | 赤焰赌徒 | 高级 | 激进高叫偏置（`+0.28`）+ 蒙特卡洛叫分 + ISMCTS（70 迭代） | `激进高叫` `强清王牌` `巫师压制` |
| **艾琳 (Elene)** | 翡翠守护者 | 高级 | 稳健低方差叫分（`-0.22`）+ 零墩保分与高危牌安全垫出 + ISMCTS（80 迭代） | `零墩艺术` `稳健控分` `防爆专家` |
| **梅林 (Merlin)** | 星穹预言家 | 高级 | 高权重全场超/欠叫态势感知（`0.95`）+ 蒙特卡洛动态调优 + ISMCTS（65 迭代） | `态势感知` `超欠叫博弈` `精准控盘` |
| **菲利克斯 (Felix)** | 混沌小丑 | 中级 | 高破坏权重（`0.90`）+ 小丑与 25 周年特殊牌设伏战术 + ISMCTS（35 迭代） | `小丑陷阱` `特殊牌奇袭` `搅局大师` |
| **露娜 (Luna)** | 见习学徒 | 轻松 | 零搜索纯透明启发式叫分与出牌，节奏轻松友好 | `轻松热身` `透明启发式` `新手友好` |

### 自动化规则回归与 AI 实测基准（`npm test`）

基于 Vitest 运行全量规则单元测试、120 局跨人数全变体随机压测与 4 人对称强度对抗赛（320 轮/人）：

| 评测维度 | 实测结果 | 说明 |
| :--- | :---: | :--- |
| **引擎 + AI + 联机自动化测试** | **40 / 40 通过 (100%)** | 覆盖全部 BGA 变体、7 张 25 周年特殊牌连锁裁定、反作弊信息隔离、AI 战术及 ECDH 加密联机/断线重连/AI 托管全协议 |
| **120 局全变体压力测试** | **120 / 120 完赛（0 报错）** | 覆盖 3–6 人、标准/锦标赛/精选 6 轮、公开/隐藏/绝密、±1/加拿大、预见首轮及 60 局全开 25 周年扩展 |
| **压测累计规模与单步延迟** | **1,032 轮 · 36,207 次决策** | 峰值单步 AI 决策耗时 **`10.6 ms`**（远低于 45 ms 流畅预算），界面零卡顿 |
| **大师维克多 vs 休闲露娜（均分）** | **`248.4` vs `149.1`（+99.3 分/局）** | 16 场 4 人 AMIGO 锦标赛对称座次对照（各 32 席位 / 320 轮） |
| **精准叫牌命中率 / 对局胜率** | **`67.5%` / `81.3%`（13/16 胜）** | 露娜对照组精准率 `55.9%`、胜率 `18.8%`（3/16 胜），阶梯强度区分鲜明 |

---

## 快速启动与构建

### 方式一：浏览器零安装在线直玩 & 手机 PWA 离线安装（Android / iOS / 鸿蒙通用）

直接访问 GitHub Pages 静态网页版：**https://lyx0902.github.io/WizardCard/**（支持电脑与手机横屏零下载单机或联机；在手机浏览器中点击「添加到主屏幕」即可像原生 App 一样离线全屏运行）。

- **启用零后端跨网联机（3 步，无需服务器与公网 IP）**：
  1. 在 [Supabase](https://supabase.com) 免费创建一个项目（无需建表，仅使用自带的 Realtime Broadcast + Presence）。
  2. 在本仓库 **Settings → Secrets and variables → Actions → Variables** 中新增 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`（或在应用内「好友联机 → 配置 Supabase」直接填入保存）。
  3. 重新触发一次 `Deploy Web Edition to GitHub Pages` 工作流，之后你在 Windows `.exe`、Android `.apk` 或网页端建房复制邀请链接发给微信/QQ 好友，对方点开即可跨网同桌开黑。
  - **免费额度参考**：Supabase Free Plan 每月包含 **200 万条 Realtime 消息**、**200 峰值并发连接**与 **5 GB 出站流量**（折合约 **140–200 局** 4 人 15 轮全真人满局，或 **500+ 局** 2 真人 + 2 AI 对局；超额不扣费，连续 7 天无活动会自动休眠，在控制台点一下 Restore 即可恢复）。

### 方式二：Windows 桌面版 & Android 原生安装包

前往 [GitHub Releases](https://github.com/lyx0902/WizardCard/releases/latest) 直接下载对应平台产物（均已自动接入在线联机通道，且支持纯离线单机）：
- **Windows x64**：单文件便携版 **`WizardCard.exe`**（约 78 MB）或免解压压缩包 **`WizardCard-v1.3.0-win-x64-unpacked.zip`**。
- **Android（及鸿蒙 4 及以下）**：原生横屏沉浸式安装包 **`WizardCard-v1.3.0-android.apk`**（约 8–10 MB），下载安装即玩。

### 方式三：开发者从源码运行、测试与重新打包

> 环境要求：**Node.js `>= 20`**、**npm `>= 10`**（Windows x64 打包环境）。

```bash
# 1. 安装依赖
npm install

# 2. 运行全部规则单元测试与 AI 120 局全变体压测/强度基准
npm test

# 3. 启动浏览器开发热重载预览（http://localhost:5173）
npm run dev

# 4. 构建 Web 生产包与 Electron 主进程并本地拉起桌面窗口
npm run start:electron

# 5. 重新打包 Windows 单文件便携版（release/WizardCard.exe）与免解压目录版
npm run package:win
```

---

## 工程架构、特殊牌数值与数据目录

<details>
<summary><strong>展开查看目录结构、25 周年特殊牌精确裁定表、存档路径与全部快捷键</strong></summary>

### 1. 项目目录结构

| 路径 | 职责说明 |
| :--- | :--- |
| `src/engine/` | 纯不可变 TypeScript 规则引擎：`types.ts`、`deck.ts`、`variants.ts`、`rules.ts`、`scoring.ts`、`gameReducer.ts` 与 26 项单元测试 |
| `src/ai/` | 六大策略 AI 引擎：`personas.ts`、`cardTracker.ts`（缺门追踪与约束采样）、`handEvaluator.ts`、`bidding.ts`、`cardPlay.ts`、`ismcts.ts` 与 120 局压测/强度基准 |
| `src/multiplayer/` | 零后端好友联机层：`transport.ts`（Supabase Realtime + 本机多标签回路）、`crypto.ts`（WebCrypto ECDH + AES-GCM 端到端加密）、`roomManager.ts`（房主权威状态机、令牌重连与 AI 托管）、`config.ts` 与全协议测试 |
| `src/components/` | 全部界面组件：`LobbyScreen`、`MultiplayerLobbyModal`、`GameTable`、`PlayerSeat`、`TrickArea`、`PlayerHand`、`BiddingOverlay`、`SidePanel`、`PlayingCard`、`CardGalleryModal`、`TruthPadModal`、`RulesCodexModal`、`ActionModals`、`VictoryScreen`、`SuitCrest`、`CharacterAvatar` |
| `src/styles/` | 双视觉底座样式：`theme.css`（翡翠典藏原版样式与瞬切过渡抑制）与 `azure-theme.css`（按需动态挂载的浅蓝极简样式） |
| `src/audio/soundEngine.ts` | 零外部音频文件的 Web Audio API 程序化桌面 Foley 与奥术音效合成器（16 种情景音效） |
| `src/storage/persistence.ts` | 生涯统计、12 项成就判定、对局历史与断点自动存档持久化（Electron IPC / Web localStorage 双适配） |
| `electron/` | Electron 主进程（`main.ts`：单实例锁、原子 `.tmp` 落盘、安全导航白名单）与受限预加载桥（`preload.ts`） |
| `android/` & `capacitor.config.ts` | Capacitor Android 原生横屏壳工程（`sensorLandscape`、沉浸式系统栏、物理返回键适配、自适应桌面图标与 CI 自动签名发版） |
| `public/` | 61 张高清优化 AMIGO 1996 原版卡面与卡背（`assets/original/*.webp`）、典藏/25 周年原画、AI 肖像、PWA 清单（`manifest.webmanifest`）与离线 Service Worker（`sw.js`） |

### 2. 25 周年纪念扩展 7 张特殊牌精确裁定表

| 特殊牌 | 角标 / 数值 | 翻作王牌时 | 出牌与结算规则 |
| :--- | :---: | :---: | :--- |
| **巨龙 (Dragon)** | `龙`（全场最高） | 庄家选王 | 随时可出，领出同巫师；压制全部牌（含巫师），**仅同墩遇仙女时反被仙女击败** |
| **仙女 (Fairy)** | `仙`（全场最低） | 本轮无王牌 | 随时可出，领出同小丑；正常输给所有牌（含小丑），但**同墩存在巨龙时直接通杀赢得本墩** |
| **炸弹 (Bomb)** | `炸` | 本轮无王牌 | 随时可出，领出同小丑；**引爆作废本墩**（无人加墩、抑制云朵调分，但仍触发杂耍传牌），原应赢墩者继续领出下一墩 |
| **狼人 (Werewolf)** | `狼` | 庄家选王（含无王） | 叫分前摸到者**强制与翻开的王牌互换**，并由该玩家重选本轮王牌花色（或无王牌） |
| **杂耍者 (Juggler)** | `7½`（自选花色） | 庄家选王 | 随时可出并宣告花色（`7.5` 点，大于 7 小于 8）；结算后（即使被炸弹作废）若仍有手牌，全员暗选 1 张牌同时传给左手边玩家 |
| **云朵 (Cloud)** | `9¾`（自选花色） | 庄家选王 | 随时可出并宣告花色（`9.75` 点，大于 9 小于 10）；**赢得该墩的玩家须立即将本轮预测叫分 `+1` 或 `-1`** |
| **变形怪 (Shapeshifter)** | `变` | 庄家选王 | 随时可出，打出时自由声明**化作巫师**（按先出巫师规则结算）或**化作小丑**（零力弃墩） |

### 3. 本地存档路径与常用快捷键

| 项目 | 路径 / 按键 | 说明 |
| :--- | :--- | :--- |
| 桌面端持久化目录 | `%APPDATA%\wizard-card-game\wizardcard-data\` | 自动原子写入 `profile.json`（偏好、生涯与成就）与 `active-game.json`（断点残局） |
| 快捷报墩 | `0` – `9` | 叫分阶段（本轮手牌 ≤ 9 张时）单键极速提交预测 |
| 真理之书 | `Tab` | 随时展开或关闭真理之书记分簿与积分走势图 |
| 实况面板 | `L` | 展开或折叠右侧上一墩回看、实况日志与 AI 透视抽屉 |
| 图鉴翻页 | `←` / `→` | 在卡牌图鉴 1:1 放大灯箱中连续翻阅上一张 / 下一张 |
| 全屏 / 退出弹窗 | `F11` / `Esc` | `F11` 切换全屏窗口；`Esc` 逐层关闭灯箱、图鉴或非阻断弹窗 |

</details>

---

## 版权说明与致谢

- **开源协议**：本项目代码部分采用 **MIT License**。
- **游戏设计与原版美术致敬**：《巫师牌（Wizard）》原版游戏由 **Ken Fisher** 设计、**AMIGO Spiel + Freizeit GmbH** 发行，经典四族与巫师/小丑原版插画由 **Franz Vohwinkel** 绘制，线上规则选项参考 [BoardGameArena](https://zh-cn.boardgamearena.com/gamepanel?game=wizard)。本仓库仅面向个人离线单机学习与桌游复刻体验，请支持正版实体桌游与官方平台。
