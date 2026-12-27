<div align="center">
  <img src="public/assets/app-icon.png" width="76" height="76" alt="WizardCard Logo" />
  <h1>WizardCard · 巫师牌</h1>
  <p><strong>Complete Desktop &amp; Online Multiplayer Edition of the Wizard Trick-Taking Card Game (BGA + AMIGO + 25th Anniversary)</strong></p>
  <p>60 Authentic Original AMIGO Cards, 7 Anniversary Special Cards, 6 Strategic AI Personas (ISMCTS), GitHub Pages Web Play &amp; Zero-Server Supabase Realtime Multiplayer, Dual UI Themes, 68-Card Collector Gallery &amp; Portable .exe</p>
  <p>v1.3.0 | <a href="LICENSE">MIT License</a> | Windows Desktop · Android APK · Offline PWA | <a href="https://lyx0902.github.io/WizardCard/">Play Online</a></p>
  <p><a href="README.md">简体中文</a> | <strong>English</strong></p>
  <p>
    <a href="#interface-preview">Interface Preview</a> |
    <a href="#key-features">Key Features</a> |
    <a href="#six-ai-personas--benchmarks">AI Personas &amp; Benchmarks</a> |
    <a href="#quick-start--development">Quick Start</a> |
    <a href="#architecture-special-cards--data-directory">Architecture &amp; Reference</a> |
    <a href="#credits--license">Credits &amp; License</a>
  </p>
</div>

<p align="center">
  <img src="docs/images/hero-tabletop.png" alt="WizardCard Azure Minimalist Live Tabletop Preview" width="100%" />
</p>

> A self-contained offline desktop adaptation of **Wizard** built with Electron, React, and TypeScript—faithfully recreating [BoardGameArena's Wizard](https://zh-cn.boardgamearena.com/gamepanel?game=wizard), official AMIGO rules, and the **25th Anniversary Special Cards Expansion**. Zero setup, zero internet required: download **`WizardCard.exe`** from [GitHub Releases](https://github.com/lyx0902/WizardCard/releases/latest) and double-click to play immediately with atomic auto-save resume and local career statistics.

---

## Interface Preview

<table>
  <tr>
    <th width="50%">Azure Minimalist Salon: 3–6 Players, AI Roster &amp; Full BGA Variants</th>
    <th width="50%">Instant Dual-Theme Toggle: Preserved Emerald Grimoire Classic</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-lobby-azure.png" alt="Azure Minimalist Lobby with AI roster and BGA variant configuration" width="100%" />
      <p>Clean light-blue and pure-white minimalist interface by default. Configure 3–6 seats, pick from 6 distinct AI personas or quick table presets on the left, customize all BGA lengths/bidding variants and 25th Anniversary cards on the right, and launch straight from the sticky bottom bar.</p>
    </td>
    <td>
      <img src="docs/images/card-theme-emerald.png" alt="Classic Emerald Baize and Walnut Brass desktop theme switched live from the top bar" width="100%" />
      <p>Switch seamlessly between <strong>Azure Minimalist</strong> and <strong>Emerald Classic</strong> right from the Lobby or Tabletop top bar with zero flicker. The Azure stylesheet is dynamically mounted/unmounted from the DOM so the original emerald wool baize, walnut, and antique brass theme stays 100% untouched.</p>
    </td>
  </tr>
  <tr>
    <th>BGA Bidding Tray: Keyboard Hotkeys &amp; ±1 / Canadian Rule Locks</th>
    <th>Original AMIGO Card Gallery: All 68 Cards &amp; Classic Card Back</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-bidding-rules.png" alt="BGA Bidding Overlay with live earlier-bid summary and keyboard bidding tiles" width="100%" />
      <p>Responsive floating bidding tray supporting instant <code>0–9</code> number-key bidding and live earlier-bid totals. When <strong>BGA ±1 (Not Equal)</strong> or the official <strong>Canadian Rule</strong> applies, forbidden dealer bids are cleanly locked with clear rule explanations.</p>
    </td>
    <td>
      <img src="docs/images/card-gallery-all.png" alt="Full 68-card Collector Gallery featuring all 60 original AMIGO Franz Vohwinkel cards" width="100%" />
      <p>Accessible directly to the left of Rules Codex in both Lobby and GameTable. Browse all 60 Franz Vohwinkel original AMIGO cards (4 distinct Wizards, 4 Jesters, 52 race cards), the classic cracked-stone card back, and all 7 Anniversary Special cards with faction filters and 3-style preview.</p>
    </td>
  </tr>
  <tr>
    <th>1:1 High-Res Card Lightbox with Keyboard Binder Navigation</th>
    <th>Truth Pad Score Ledger &amp; Multi-Round Score Trajectory Chart</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-gallery-zoom.png" alt="1:1 native-resolution card lightbox viewer with lore and keyboard navigation" width="100%" />
      <p>Click any card in the gallery to inspect its full <strong>1:1 enlarged artwork</strong>, corner badge meaning, and gameplay notes, flipping smoothly through all 68 cards with <code>←</code> / <code>→</code> arrow keys and dismissing layer-by-layer with <code>Esc</code>.</p>
    </td>
    <td>
      <img src="docs/images/card-truthpad.png" alt="Truth Pad round-by-round scorecard alongside multi-player SVG score progression chart" width="100%" />
      <p>Authentic AMIGO/BGA <strong>Truth Pad</strong> ledger showing per-round bids, actual tricks, exact-hit seals, and cumulative totals alongside an interactive SVG score progression chart—switchable between table, chart, or side-by-side views anytime via <code>Tab</code>.</p>
    </td>
  </tr>
  <tr>
    <th>25th Anniversary Special Cards &amp; Illustrated Rules Codex</th>
    <th>BGA Classic High-Contrast Deck + Live AI Thought Inspector</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-codex-anniversary.png" alt="Illustrated 4-tab Rules Codex highlighting all 7 25th Anniversary special cards" width="100%" />
      <p>Built-in 4-tab illustrated reference covering Core Rules, BGA Variants, all 7 Anniversary Special Cards (Dragon, Fairy, Bomb, Werewolf, Juggler, Cloud, Shapeshifter), and official edge-case rulings.</p>
    </td>
    <td>
      <img src="docs/images/card-bga-classic-ai.png" alt="BGA Classic high-contrast card face mode with real-time AI ISMCTS reasoning panel" width="100%" />
      <p>Cycle live between <strong>Original AMIGO</strong>, <strong>Illustrated</strong>, and <strong>BGA Classic</strong> card faces from the top toolbar. Toggle <strong>AI Thoughts</strong> to inspect each opponent's expected trick estimates, reasoning summary, and candidate move score bars in real time.</p>
    </td>
  </tr>
  <tr>
    <th>Online Friend Room Salon: 6-Char Room Code, AI Backfill &amp; Live Rules</th>
    <th>Cross-Platform Multiplayer Table: Rotated Seats, Presence &amp; Quick Chat</th>
  </tr>
  <tr>
    <td>
      <img src="docs/images/card-multiplayer-room.png" alt="Azure Minimalist online room waiting salon with 2x2 seat roster and invite link" width="100%" />
      <p>Seamless cross-play between the <strong>Windows .exe</strong> and <strong>GitHub Pages web app</strong>. Create a 3–6 seat room, copy the 6-character code or invite link so friends join in-browser with zero downloads, mix human seats with AI personas, and sync BGA variants live.</p>
    </td>
    <td>
      <img src="docs/images/card-multiplayer-table.png" alt="Live multiplayer tabletop showing room code badge, online friend presence and floating chat bubbles" width="100%" />
      <p>Every player sits at the bottom of their own rotated clockwise perspective while hands are encrypted per seat via <strong>WebCrypto ECDH + AES-GCM</strong>. Includes live presence indicators, quick chat speech bubbles, reconnect tokens, and host-toggled <strong>temporary AI takeover</strong>.</p>
    </td>
  </tr>
</table>

---

## Key Features

- **100% Authentic BGA & AMIGO Rules Engine**: Supports **3, 4, 5, or 6 players** with the official 60-card deck (Blue Humans, Green Elves, Red Dwarves, Yellow Giants `1–13`, 4 Wizards, 4 Jesters), exact trump rules (number card, Jester no-trump, Wizard dealer choice, last-round no-trump), official follow-suit & Jester-then-Wizard edge-case handling, and exact scoring (`+20 + 10 × tricks` on hit, `-10 × |diff|` on miss).
- **Complete BGA Game Length & Bidding Variants**:
  - **Lengths**: Standard Full (20 / 15 / 12 / 10 rounds, auto-scaled for 67-card expansion decks), **AMIGO Official Tournament (10 rounds)**, **BGA Special 6**, First 5, First 7, and Custom schedules.
  - **Bidding Modes**: Open Sequential, **BGA Hidden Prediction** (simultaneous reveal before Trick 1), **BGA Secret Prediction** (hidden until round end), **BGA ±1 (Not Equal)**, **Official Canadian Rule** (sole 1st-place dealer restricted; `0` always legal), and **BGA Foresight Round 1** (blind self-card, opponents' cards face-up).
- **25th Anniversary Special Cards Expansion (7 Cards, Individually Toggleable)**: Full support for **Dragon**, **Fairy** (Dragon-slaying inversion), **Bomb** (cancels trick while preserving next leader), **Werewolf** (mandatory pre-bid trump swap + suit/no-trump choice), **Juggler** (`7.5` of declared suit + simultaneous clockwise card pass even when bombed), **Cloud** (`9.75` of declared suit + winner's `±1` bid adjustment, suppressed if bombed), and **Shapeshifter** (played as Wizard or Jester).
- **Dual Visual Themes × Three Card Styles × 68-Card Collector Gallery**:
  - Zero-flicker top-bar toggle between **Azure Minimalist** (light blue &amp; white) and **Emerald Classic** (dark emerald baize, walnut &amp; antique brass).
  - Ships with all **61 enhanced `218×360` original 1996 AMIGO cards &amp; card back**, plus **Illustrated** and **BGA Classic** high-contrast card styles.
  - Dedicated **Card Gallery** modal showcasing all 68 cards with category filtering and a 1:1 high-res zoom lightbox.
- **Zero-Server Online Multiplayer (Windows `.exe` × Android `.apk` × Web Cross-Play)**: Built on **Supabase Realtime (Broadcast + Presence)** with zero backend server or cloud IP required. Create 3–6 player friend rooms with instant AI backfill, share a 6-character code or GitHub Pages invite link, protect every player's hand with **WebCrypto ECDH P-256 + AES-GCM end-to-end encryption**, and rely on reconnect tokens, mobile foreground auto-resync, host-toggled **temporary AI takeover**, round-ready sync, quick chat bubbles, plus a zero-config local multi-tab loopback mode.
- **Mobile Landscape Ergonomics × Offline PWA × Native Android `.apk`**: Compact landscape tabletop & safe-area layout tailored for phones, two-tap anti-misclick & swipe-up card play on touch screens, installable offline-first **PWA** across Android/iOS/HarmonyOS browsers, and a native landscape **Capacitor Android `.apk`** with immersive fullscreen bars and hardware back-button support.
- **Tactile Tabletop Polish & Offline Persistence**: Real-time BGA overbid/underbid balance pill, Last Trick viewer, scrollable action feed, Truth Pad ledger & score chart, 12 unlockable achievements, zero-dependency **Web Audio API procedural sound effects** (16 Foley & arcane cues), and atomic JSON auto-save resume.

---

## Six AI Personas & Benchmarks

Every AI strictly consumes `getVisibleStateForPlayer` so it **never peeks at hidden opponent hands or unrevealed bids** (and in Foresight Round 1, enumerates unseen deck cards against visible opponent hands for exact win probability).

### AI Strategy Roster

| Persona | Archetype | Difficulty | Core Algorithm | Style Tags |
| :--- | :--- | :---: | :--- | :--- |
| **Viktor** | Grandmaster Actuary | **Master** | Void tracking + Monte Carlo EV bidding + void-constrained **ISMCTS** (140 iters) + opponent sabotage | `ISMCTS` `Void Tracking` `EV Bidding` `Sabotage` |
| **Camilla** | Crimson Gambler | Hard | Aggressive bid bias (`+0.28`) + MC bidding + ISMCTS (70 iters) | `High Bids` `Trump Pressure` `Early Wizards` |
| **Elene** | Emerald Conservator | Hard | Risk-averse EV bidding (`-0.22`) + zero-bid mastery &amp; safe sloughing + ISMCTS (80 iters) | `Zero-Bid Specialist` `Low Variance` `Safe Dumping` |
| **Merlin** | Astral Tactician | Hard | High table-sum over/under-bid sensitivity (`0.95`) + MC adaptation + ISMCTS (65 iters) | `Table-Sum Aware` `Adaptive Control` |
| **Felix** | Chaos Trickster | Medium | High disruption weight (`0.90`) + Jester &amp; Anniversary special-card ambushes + ISMCTS (35 iters) | `Jester Traps` `Special Ambushes` |
| **Luna** | Apprentice | Casual | Pure transparent heuristic bidding &amp; play without deep search | `Relaxed Pace` `Beginner Friendly` |

### Verified Automated Benchmarks (`npm test`)

Measured with Vitest across unit tests, a 120-game multi-variant stress suite, and a symmetric 4-player strength benchmark (320 rounds per persona):

| Metric | Measured Result | Details |
| :--- | :---: | :--- |
| **Engine + AI + Multiplayer Suite** | **40 / 40 Passed (100%)** | Full rule coverage, all 7 Anniversary cards &amp; combos, anti-cheat masking, AI tactics, and ECDH-encrypted multiplayer/reconnect/AI-takeover tests |
| **120-Game Multi-Variant Stress Test** | **120 / 120 Completed (0 Errors)** | 3–6 players across Standard/Amigo/Special 6, Open/Hidden/Secret, ±1/Canadian, Foresight &amp; 60 full-Anniversary games |
| **Stress Volume &amp; Peak Decision Time** | **1,032 Rounds · 36,207 Decisions** | Peak single AI decision latency **`10.6 ms`** (well below 45 ms real-time budget) |
| **Viktor (Master) vs. Luna (Casual) Score** | **`248.4` vs. `149.1` (+99.3 pts/game)** | 16 symmetric 4-player AMIGO Tournament matches (32 seats / 320 rounds each) |
| **Exact-Bid Accuracy / Win Rate** | **`67.5%` / `81.3%` (13/16 Wins)** | Luna baseline: `55.9%` exact-bid accuracy, `18.8%` win rate (3/16 wins) |

---

## Quick Start & Development

### Option 1: Play Instantly in Browser & Install Offline PWA (Android / iOS / HarmonyOS)

Open the static web build at **https://lyx0902.github.io/WizardCard/**—zero downloads needed for solo play or joining friends' rooms. On mobile browsers, tap **Add to Home Screen** to install as a fullscreen offline-capable PWA.

- **Enable Zero-Backend Cross-Network Rooms (3 Steps, No Server / No Cloud IP)**:
  1. Create a free [Supabase](https://supabase.com) project (no database tables needed—only Realtime Broadcast + Presence).
  2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions → Variables** (or enter them directly in the in-app **Multiplayer → Configure Supabase** panel).
  3. Run the `Deploy Web Edition to GitHub Pages` workflow. Friends who open your copied invite link from Windows `.exe`, Android `.apk`, or web join your table immediately.
  - **Free Plan Capacity**: Supabase Free includes **2M Realtime messages/month**, **200 peak concurrent connections**, and **5 GB egress/month** (~**140–200 full 4-human 15-round games/month**, or **500+ games** with 2 humans + 2 AIs; projects auto-pause after 7 days of inactivity and can be restored anytime from the dashboard).

### Option 2: Windows Desktop & Native Android Packages

Download pre-built binaries directly from [GitHub Releases](https://github.com/lyx0902/WizardCard/releases/latest) (all support both offline solo and online cross-play):
- **Windows x64**: **`WizardCard.exe`** (~78 MB portable) or **`WizardCard-v1.3.0-win-x64-unpacked.zip`** (instant-launch).
- **Android**: **`WizardCard-v1.3.0-android.apk`** (~8–10 MB landscape immersive native APK).

### Option 3: Build, Test &amp; Package from Source

> Requirements: **Node.js `>= 20`**, **npm `>= 10`** (Windows x64 for packaging).

```bash
# 1. Install dependencies
npm install

# 2. Run all unit tests, 120-game stress suite & AI strength benchmark
npm test

# 3. Start Vite dev server (http://localhost:5173)
npm run dev

# 4. Build web & Electron bundles and launch desktop app locally
npm run start:electron

# 5. Package Windows portable WizardCard.exe and unpacked directory into release/
npm run package:win
```

---

## Architecture, Special Cards & Data Directory

<details>
<summary><strong>Expand to view repository structure, 25th Anniversary special-card rulings, persistence paths &amp; keyboard shortcuts</strong></summary>

### 1. Project Structure

| Path | Responsibility |
| :--- | :--- |
| `src/engine/` | Pure immutable TypeScript game engine: `types.ts`, `deck.ts`, `variants.ts`, `rules.ts`, `scoring.ts`, `gameReducer.ts` + 26 unit tests |
| `src/ai/` | Multi-strategy AI brain: `personas.ts`, `cardTracker.ts` (void inference &amp; constrained sampling), `handEvaluator.ts`, `bidding.ts`, `cardPlay.ts`, `ismcts.ts` + fuzz &amp; benchmark suite |
| `src/multiplayer/` | Zero-server multiplayer layer: `transport.ts` (Supabase Realtime + local multi-tab loopback), `crypto.ts` (WebCrypto ECDH + AES-GCM E2E encryption), `roomManager.ts` (host-authoritative state, reconnect tokens &amp; AI takeover), `config.ts` &amp; protocol tests |
| `src/components/` | UI screens & tabletop: `LobbyScreen`, `MultiplayerLobbyModal`, `GameTable`, `PlayerSeat`, `TrickArea`, `PlayerHand`, `BiddingOverlay`, `SidePanel`, `PlayingCard`, `CardGalleryModal`, `TruthPadModal`, `RulesCodexModal`, `ActionModals`, `VictoryScreen`, `SuitCrest`, `CharacterAvatar` |
| `src/styles/` | Dual-theme stylesheets: `theme.css` (Emerald Classic + zero-flash transition suppressor) and `azure-theme.css` (dynamically mounted Azure Minimalist sheet) |
| `src/audio/soundEngine.ts` | Zero-dependency procedural Web Audio API tabletop & arcane SFX synthesizer (16 cues) |
| `src/storage/persistence.ts` | Profile statistics, 12 achievements, match history & active-game resume (Electron IPC + localStorage fallback) |
| `electron/` | Main process (`main.ts`: single-instance lock, atomic `.tmp` JSON writes, strict navigation guard) & context-isolated `preload.ts` |
| `android/` & `capacitor.config.ts` | Capacitor Android native landscape wrapper (`sensorLandscape`, immersive bars, hardware back-button navigation, adaptive launcher icons & automated CI APK builds) |
| `public/` | 61 enhanced original 1996 AMIGO cards & card back (`assets/original/*.webp`), painted special cards, portraits, PWA manifest (`manifest.webmanifest`) & offline service worker (`sw.js`) |

### 2. 25th Anniversary Special Cards Exact Rulings

| Card | Badge / Value | When Turned as Trump | Play & Resolution Rule |
| :--- | :---: | :---: | :--- |
| **Dragon** | `龙` (Highest) | Dealer chooses | Playable anytime; leads like a Wizard. Beats everything including Wizards—**loses ONLY if Fairy is in the same trick** |
| **Fairy** | `仙` (Lowest) | No Trump | Playable anytime; leads like a Jester. Loses to all cards (including Jesters), **except wins outright if Dragon is in the same trick** |
| **Bomb** | `炸` | No Trump | Playable anytime; leads like a Jester. **Cancels the trick** (0 tricks won, suppresses Cloud, still triggers Juggler pass); would-be winner leads next |
| **Werewolf** | `狼` | Dealer chooses (incl. No Trump) | Before bidding, holder **swaps Werewolf with the turned-up trump card** and chooses the trump suit (or No Trump) |
| **Juggler** | `7½` (Chosen Suit) | Dealer chooses | Playable anytime; declare suit (`7.5` beats 7, loses to 8). After trick resolves (even if Bombed), if cards remain, everyone passes 1 card face-down to the left |
| **Cloud** | `9¾` (Chosen Suit) | Dealer chooses | Playable anytime; declare suit (`9.75` beats 9, loses to 10). **Trick winner must adjust their bid by `+1` or `-1`** |
| **Shapeshifter** | `变` | Dealer chooses | Playable anytime; declare upon play whether it acts as a **Wizard** or a **Jester** |

### 3. Local Persistence & Keyboard Shortcuts

| Item | Path / Shortcut | Description |
| :--- | :--- | :--- |
| Desktop Data Directory | `%APPDATA%\wizard-card-game\wizardcard-data\` | Atomic writes for `profile.json` (preferences, stats, achievements) and `active-game.json` (in-progress match resume) |
| Quick Bidding | `0` – `9` | Single-key bid submission when hand size `<= 9` |
| Truth Pad | `Tab` | Toggle Truth Pad scorecard &amp; score progression chart |
| Side Panel | `L` | Toggle Last Trick viewer, action log &amp; AI Thought inspector |
| Gallery Navigation | `←` / `→` | Step previous / next card inside the 1:1 Card Gallery lightbox |
| Fullscreen / Close | `F11` / `Esc` | `F11` toggles fullscreen; `Esc` closes lightbox, modals, or codex layer-by-layer |

</details>

---

## Credits & License

- **License**: Source code released under the **MIT License**.
- **Acknowledgments**: Original *Wizard* game designed by **Ken Fisher**, published by **AMIGO Spiel + Freizeit GmbH**, classic 4-race &amp; Wizard/Jester artwork by **Franz Vohwinkel**, and digital table options inspired by [BoardGameArena](https://zh-cn.boardgamearena.com/gamepanel?game=wizard). Built strictly for personal offline study and tabletop recreation—please support the official physical card game and digital platforms.
