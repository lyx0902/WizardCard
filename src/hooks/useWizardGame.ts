import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import azureThemeCss from '../styles/azure-theme.css?inline';
import {
  AI_PERSONAS,
  AI_PERSONA_LIST,
  decideAiAction,
  pickPersonaCatchphrase,
} from '../ai';
import { soundEngine } from '../audio/soundEngine';
import {
  DEFAULT_GAME_CONFIG,
  applyGameAction,
  cardRequiresPlayOption,
  createNewGame,
  getLegalCards,
  type AiPersonaId,
  type Card,
  type CardPlayOptions,
  type GameAction,
  type GameConfig,
  type GameState,
  type PlayerProfileStats,
  type Suit,
  type UiTheme,
} from '../engine';
import {
  createDefaultProfile,
  loadProfile,
  loadSavedGame,
  recordFinishedGame,
  saveActiveGame,
  saveProfile,
} from '../storage/persistence';

export type AppScreen = 'lobby' | 'table';

const AI_DELAYS = {
  fast: {
    trump: 260,
    bid: 240,
    hiddenBid: 180,
    play: 250,
    trickResolve: 750,
    cloud: 280,
    juggler: 180,
  },
  normal: {
    trump: 560,
    bid: 520,
    hiddenBid: 260,
    play: 520,
    trickResolve: 1250,
    cloud: 560,
    juggler: 260,
  },
  thoughtful: {
    trump: 920,
    bid: 880,
    hiddenBid: 420,
    play: 880,
    trickResolve: 1750,
    cloud: 880,
    juggler: 380,
  },
} as const;

function safeApplyAction(state: GameState | null, action: GameAction): GameState | null {
  if (!state) return state;
  try {
    return applyGameAction(state, action);
  } catch {
    return state;
  }
}

function playCardSfx(card: Card, options?: CardPlayOptions): void {
  if (card.kind === 'wizard') {
    soundEngine.playWizardCast();
    return;
  }
  if (card.kind === 'jester') {
    soundEngine.playJesterChime();
    return;
  }
  if (card.kind === 'special') {
    switch (card.special) {
      case 'dragon':
        soundEngine.playDragonRoar();
        return;
      case 'fairy':
        soundEngine.playFairySparkle();
        return;
      case 'bomb':
        soundEngine.playBombBlast();
        return;
      case 'shapeshifter':
        if (options?.shapeshifterAs === 'wizard') {
          soundEngine.playWizardCast();
        } else {
          soundEngine.playJesterChime();
        }
        return;
      default:
        soundEngine.playSpecialCard();
        return;
    }
  }
  soundEngine.playCardPlay();
}

function normalizeSelectedPersonas(
  selected: AiPersonaId[],
  playerCount: 3 | 4 | 5 | 6,
): AiPersonaId[] {
  const needed = playerCount - 1;
  const deduped: AiPersonaId[] = [];
  for (const id of selected) {
    if (AI_PERSONAS[id] && !deduped.includes(id)) {
      deduped.push(id);
    }
  }
  for (const p of AI_PERSONA_LIST) {
    if (deduped.length >= needed) break;
    if (!deduped.includes(p.id)) {
      deduped.push(p.id);
    }
  }
  return deduped.slice(0, needed);
}

export function useWizardGame() {
  const [profile, setProfile] = useState<PlayerProfileStats>(() =>
    createDefaultProfile(),
  );
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [savedGame, setSavedGame] = useState<GameState | null>(null);
  const [screen, setScreen] = useState<AppScreen>('lobby');
  const [config, setConfig] = useState<GameConfig>(() => ({
    ...DEFAULT_GAME_CONFIG,
    enabledSpecialCards: [...DEFAULT_GAME_CONFIG.enabledSpecialCards],
  }));
  const [selectedPersonas, setSelectedPersonas] = useState<AiPersonaId[]>([
    'viktor',
    'camilla',
    'elene',
  ]);

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [pendingSpecialCard, setPendingSpecialCard] = useState<Card | null>(
    null,
  );
  const [isTruthPadOpen, setIsTruthPadOpen] = useState(false);
  const [isCardGalleryOpen, setIsCardGalleryOpen] = useState(false);
  const [isRulesCodexOpen, setIsRulesCodexOpen] = useState(false);
  const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState<
    string[]
  >([]);

  const recordedGameIdsRef = useRef<Set<string>>(new Set());
  const prevPhaseRef = useRef<string | null>(null);
  const prevRoundIndexRef = useRef<number>(-1);

  // Hydrate persisted profile and active game on mount
  useEffect(() => {
    let active = true;
    Promise.all([loadProfile(), loadSavedGame()]).then(([loadedProfile, loadedGame]) => {
      if (!active) return;
      setProfile(loadedProfile);
      soundEngine.setEnabled(loadedProfile.soundEnabled);
      soundEngine.setVolume(loadedProfile.soundVolume);

      if (loadedProfile.savedConfig) {
        const nextConfig: GameConfig = {
          ...DEFAULT_GAME_CONFIG,
          ...loadedProfile.savedConfig,
          enabledSpecialCards: loadedProfile.savedConfig.enabledSpecialCards
            ? [...loadedProfile.savedConfig.enabledSpecialCards]
            : [...DEFAULT_GAME_CONFIG.enabledSpecialCards],
        };
        setConfig(nextConfig);
        setSelectedPersonas(
          normalizeSelectedPersonas(
            loadedProfile.selectedPersonas ?? ['viktor', 'camilla', 'elene'],
            nextConfig.playerCount,
          ),
        );
      } else if (loadedProfile.selectedPersonas) {
        setSelectedPersonas(
          normalizeSelectedPersonas(
            loadedProfile.selectedPersonas,
            DEFAULT_GAME_CONFIG.playerCount,
          ),
        );
      }

      if (loadedGame && loadedGame.phase !== 'game_over' && loadedGame.phase !== 'lobby') {
        setSavedGame(loadedGame);
      } else {
        setSavedGame(null);
      }
      setProfileLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist profile helper
  const persistProfilePatch = useCallback(
    (updater: (prev: PlayerProfileStats) => PlayerProfileStats) => {
      setProfile((prev) => {
        const next = updater(prev);
        void saveProfile(next);
        return next;
      });
    },
    [],
  );

  const handleUpdatePlayerName = useCallback(
    (name: string) => {
      persistProfilePatch((prev) => ({ ...prev, playerName: name }));
    },
    [persistProfilePatch],
  );

  const handleChangeConfig = useCallback(
    (nextConfig: GameConfig) => {
      setConfig(nextConfig);
      setSelectedPersonas((prev) => {
        const normalized = normalizeSelectedPersonas(prev, nextConfig.playerCount);
        persistProfilePatch((prof) => ({
          ...prof,
          savedConfig: nextConfig,
          selectedPersonas: normalized,
        }));
        return normalized;
      });
    },
    [persistProfilePatch],
  );

  const handleChangeSelectedPersonas = useCallback(
    (nextPersonas: AiPersonaId[]) => {
      setSelectedPersonas(nextPersonas);
      persistProfilePatch((prof) => ({
        ...prof,
        selectedPersonas: nextPersonas,
      }));
    },
    [persistProfilePatch],
  );

  const uiTheme: UiTheme = profile.uiTheme ?? 'azure';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.dataset.uiTheme = uiTheme;
    root.classList.toggle('theme-azure', uiTheme === 'azure');

    const styleId = 'wizard-azure-theme-sheet';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (uiTheme === 'azure') {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        styleEl.textContent = azureThemeCss;
        document.head.appendChild(styleEl);
      }
    } else if (styleEl) {
      styleEl.remove();
    }

    // Flush styles synchronously before re-enabling transitions so theme flips instantaneously with zero flash
    void root.offsetHeight;
    const rafId = window.requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      root.classList.remove('theme-switching');
    };
  }, [uiTheme]);

  const handleSetUiTheme = useCallback(
    (nextTheme: UiTheme) => {
      soundEngine.unlock();
      soundEngine.playClick();
      persistProfilePatch((prev) => ({ ...prev, uiTheme: nextTheme }));
    },
    [persistProfilePatch],
  );

  const handleToggleUiTheme = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    persistProfilePatch((prev) => ({
      ...prev,
      uiTheme: (prev.uiTheme ?? 'azure') === 'azure' ? 'emerald' : 'azure',
    }));
  }, [persistProfilePatch]);

  const handleToggleSound = useCallback(() => {
    soundEngine.unlock();
    persistProfilePatch((prev) => {
      const nextEnabled = !prev.soundEnabled;
      soundEngine.setEnabled(nextEnabled);
      if (nextEnabled) {
        soundEngine.playClick();
      }
      return { ...prev, soundEnabled: nextEnabled };
    });
  }, [persistProfilePatch]);

  const handleChangeVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(1, volume));
      soundEngine.unlock();
      soundEngine.setVolume(clamped);
      persistProfilePatch((prev) => ({ ...prev, soundVolume: clamped }));
    },
    [persistProfilePatch],
  );

  // Start fresh match
  const handleStartGame = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playShuffle();
    const trimmedName = profile.playerName.trim() || '首席巫师';
    const rosterIds = normalizeSelectedPersonas(
      selectedPersonas,
      config.playerCount,
    );
    const aiPlayers = rosterIds.map((pid) => {
      const persona = AI_PERSONAS[pid];
      return {
        personaId: persona.id,
        name: persona.nameZh,
        avatarPath: persona.avatarPath,
        accentColor: persona.accentColor,
      };
    });

    const initialState = createNewGame({
      config: {
        ...config,
        enabledSpecialCards: [...config.enabledSpecialCards],
      },
      humanName: trimmedName,
      humanAvatarPath: 'player',
      aiPlayers,
      seed: Date.now() ^ Math.floor(Math.random() * 0xffffffff),
    });

    prevPhaseRef.current = null;
    prevRoundIndexRef.current = 0;
    setPendingSpecialCard(null);
    setNewlyUnlockedAchievements([]);
    setIsTruthPadOpen(false);
    setGameState(initialState);
    setSavedGame(initialState);
    setScreen('table');
    void saveActiveGame(initialState);
  }, [config, profile.playerName, selectedPersonas]);

  const handleResumeGame = useCallback(() => {
    if (!savedGame) return;
    soundEngine.unlock();
    soundEngine.playClick();
    prevPhaseRef.current = savedGame.phase;
    prevRoundIndexRef.current = savedGame.roundIndex;
    setPendingSpecialCard(null);
    setNewlyUnlockedAchievements([]);
    setIsTruthPadOpen(false);
    setGameState(savedGame);
    setScreen('table');
  }, [savedGame]);

  const handleDiscardSavedGame = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    setSavedGame(null);
    void saveActiveGame(null);
  }, []);

  const handleBackToLobby = useCallback(() => {
    soundEngine.playClick();
    setPendingSpecialCard(null);
    setIsTruthPadOpen(false);
    if (gameState && gameState.phase !== 'game_over' && gameState.phase !== 'lobby') {
      setSavedGame(gameState);
      void saveActiveGame(gameState);
    }
    setScreen('lobby');
  }, [gameState]);

  // Live tabletop setting toggles
  const updateLiveConfig = useCallback(
    (updater: (c: GameConfig) => GameConfig) => {
      setConfig((prevCfg) => {
        const nextCfg = updater(prevCfg);
        persistProfilePatch((prof) => ({ ...prof, savedConfig: nextCfg }));
        return nextCfg;
      });
      setGameState((prevState) =>
        prevState
          ? {
              ...prevState,
              config: updater(prevState.config),
            }
          : prevState,
      );
    },
    [persistProfilePatch],
  );

  const handleToggleCardStyle = useCallback(() => {
    soundEngine.playClick();
    updateLiveConfig((c) => {
      const order: Array<GameConfig['cardStyle']> = ['original', 'illustrated', 'bgaClassic'];
      const nextIdx = (order.indexOf(c.cardStyle) + 1) % order.length;
      return { ...c, cardStyle: order[nextIdx] };
    });
  }, [updateLiveConfig]);

  const handleCycleAiSpeed = useCallback(() => {
    soundEngine.playClick();
    updateLiveConfig((c) => {
      const order: Array<GameConfig['aiSpeed']> = ['fast', 'normal', 'thoughtful'];
      const nextIdx = (order.indexOf(c.aiSpeed) + 1) % order.length;
      return { ...c, aiSpeed: order[nextIdx] };
    });
  }, [updateLiveConfig]);

  const handleToggleAiThoughts = useCallback(() => {
    soundEngine.playClick();
    updateLiveConfig((c) => ({
      ...c,
      showAiThoughts: !c.showAiThoughts,
    }));
  }, [updateLiveConfig]);

  // Human Actions
  const humanPlayer = useMemo(
    () => gameState?.players.find((p) => p.isHuman) ?? null,
    [gameState],
  );

  const handleChooseTrump = useCallback(
    (suit: Suit | null) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.unlock();
      soundEngine.playSpecialCard();
      setGameState((prev) =>
        safeApplyAction(prev, {
          type: 'CHOOSE_TRUMP',
          playerId: humanPlayer.id,
          suit,
        }),
      );
    },
    [gameState, humanPlayer],
  );

  const handleSubmitBid = useCallback(
    (bid: number) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.unlock();
      soundEngine.playBidConfirm();
      setGameState((prev) =>
        safeApplyAction(prev, {
          type: 'SUBMIT_BID',
          playerId: humanPlayer.id,
          bid,
        }),
      );
    },
    [gameState, humanPlayer],
  );

  const handleCardClick = useCallback(
    (card: Card) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.unlock();

      // Juggler pass phase
      if (
        gameState.phase === 'juggler_pass' &&
        gameState.pendingJugglerPass?.pendingPlayerIds.includes(humanPlayer.id)
      ) {
        soundEngine.playCardDeal();
        setGameState((prev) =>
          safeApplyAction(prev, {
            type: 'SELECT_JUGGLER_CARD',
            playerId: humanPlayer.id,
            cardId: card.id,
          }),
        );
        return;
      }

      // Standard trick play phase
      if (gameState.phase !== 'playing') return;
      const activePlayer = gameState.players[gameState.currentTurnIndex];
      if (!activePlayer || activePlayer.id !== humanPlayer.id) return;

      const legalCards = getLegalCards(
        humanPlayer.hand,
        gameState.currentTrick,
        gameState.config,
      );
      if (!legalCards.some((c) => c.id === card.id)) return;

      if (cardRequiresPlayOption(card)) {
        soundEngine.playClick();
        setPendingSpecialCard(card);
        return;
      }

      playCardSfx(card);
      setGameState((prev) =>
        safeApplyAction(prev, {
          type: 'PLAY_CARD',
          playerId: humanPlayer.id,
          cardId: card.id,
        }),
      );
    },
    [gameState, humanPlayer],
  );

  const handleConfirmSpecialPlay = useCallback(
    (options: CardPlayOptions) => {
      if (!gameState || !humanPlayer || !pendingSpecialCard) return;
      const card = pendingSpecialCard;
      setPendingSpecialCard(null);
      playCardSfx(card, options);
      setGameState((prev) =>
        safeApplyAction(prev, {
          type: 'PLAY_CARD',
          playerId: humanPlayer.id,
          cardId: card.id,
          options,
        }),
      );
    },
    [gameState, humanPlayer, pendingSpecialCard],
  );

  const handleCancelSpecialPlay = useCallback(() => {
    soundEngine.playClick();
    setPendingSpecialCard(null);
  }, []);

  const handleAdjustCloudBid = useCallback(
    (delta: 1 | -1) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.playBidConfirm();
      setGameState((prev) =>
        safeApplyAction(prev, {
          type: 'ADJUST_CLOUD_BID',
          playerId: humanPlayer.id,
          delta,
        }),
      );
    },
    [gameState, humanPlayer],
  );

  const handleNextRound = useCallback(() => {
    if (!gameState || gameState.phase !== 'round_summary') return;
    soundEngine.unlock();
    const isLastRound = gameState.roundIndex + 1 >= gameState.roundSchedule.length;
    if (!isLastRound) {
      soundEngine.playShuffle();
    } else {
      soundEngine.playClick();
    }
    setGameState((prev) => safeApplyAction(prev, { type: 'NEXT_ROUND' }));
  }, [gameState]);

  // Phase transition side-effects: SFX, round-end reactions, auto-save & victory recording
  useEffect(() => {
    if (!gameState || screen !== 'table') return;

    const prevPhase = prevPhaseRef.current;
    const prevRound = prevRoundIndexRef.current;

    // Deal shuffle cue on new round
    if (gameState.roundIndex !== prevRound && prevRound !== -1) {
      soundEngine.playCardDeal();
    }

    // Round summary transition
    if (gameState.phase === 'round_summary' && prevPhase !== 'round_summary') {
      const lastSummary = gameState.roundHistory[gameState.roundHistory.length - 1];
      if (lastSummary) {
        const humanRes = lastSummary.results.find((r) => {
          const pl = gameState.players.find((p) => p.id === r.playerId);
          return pl?.isHuman;
        });
        if (humanRes?.hit) {
          soundEngine.playRoundHit();
        } else {
          soundEngine.playRoundMiss();
        }
      }
    }

    // Game over transition: record stats & achievements once
    if (gameState.phase === 'game_over' && prevPhase !== 'game_over') {
      soundEngine.playVictoryFanfare();
      setSavedGame(null);
      void saveActiveGame(null);

      if (!recordedGameIdsRef.current.has(gameState.gameId)) {
        recordedGameIdsRef.current.add(gameState.gameId);
        void recordFinishedGame(profile, gameState).then(
          ({ profile: updatedProfile, newlyUnlocked }) => {
            setProfile(updatedProfile);
            setNewlyUnlockedAchievements(newlyUnlocked);
          },
        );
      }
    } else if (gameState.phase !== 'game_over' && gameState.phase !== 'lobby') {
      // Auto-save active match
      setSavedGame(gameState);
      void saveActiveGame(gameState);
    }

    prevPhaseRef.current = gameState.phase;
    prevRoundIndexRef.current = gameState.roundIndex;
  }, [gameState, screen, profile]);

  // Autonomous AI Turn & Trick-Resolve Orchestrator
  useEffect(() => {
    if (!gameState || screen !== 'table') return;

    const delays = AI_DELAYS[gameState.config.aiSpeed] ?? AI_DELAYS.normal;

    // 1. Trick resolve pause before sweeping cards
    if (gameState.phase === 'trick_resolve') {
      const timer = window.setTimeout(() => {
        setGameState((prev) => {
          if (!prev || prev.phase !== 'trick_resolve') return prev;
          const completed = prev.lastCompletedTrick;
          if (completed?.wasBombed) {
            soundEngine.playBombBlast();
          } else {
            soundEngine.playTrickWin();
          }
          const next = applyGameAction(prev, { type: 'FINISH_TRICK_RESOLVE' });

          // Optional celebratory chat bubble from AI trick winner (~25%)
          if (completed && completed.winnerId && !completed.wasBombed) {
            const winner = next.players.find((p) => p.id === completed.winnerId);
            if (winner && !winner.isHuman && winner.personaId && Math.random() < 0.25) {
              const line = pickPersonaCatchphrase(winner.personaId, 'winTrick');
              if (line) {
                return {
                  ...next,
                  chatBubble: {
                    ...next.chatBubble,
                    [winner.id]: { text: line, expiresAt: Date.now() + 3600 },
                  },
                };
              }
            }
          }
          return next;
        });
      }, delays.trickResolve);
      return () => window.clearTimeout(timer);
    }

    // 2. Werewolf trump choice by AI
    if (gameState.phase === 'werewolf_trump' && gameState.werewolfHolderId) {
      const holder = gameState.players.find(
        (p) => p.id === gameState.werewolfHolderId,
      );
      if (holder && !holder.isHuman) {
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'werewolf_trump' || !prev.werewolfHolderId) {
              return prev;
            }
            const decision = decideAiAction(prev, prev.werewolfHolderId);
            soundEngine.playSpecialCard();
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [prev.werewolfHolderId]: decision.thought,
              },
              chatBubble: decision.chatText
                ? {
                    ...next.chatBubble,
                    [prev.werewolfHolderId]: {
                      text: decision.chatText,
                      expiresAt: Date.now() + 4000,
                    },
                  }
                : next.chatBubble,
            };
          });
        }, delays.trump);
        return () => window.clearTimeout(timer);
      }
    }

    // 3. Dealer trump choice by AI
    if (gameState.phase === 'dealer_trump') {
      const dealer = gameState.players[gameState.dealerIndex];
      if (dealer && !dealer.isHuman) {
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'dealer_trump') return prev;
            const d = prev.players[prev.dealerIndex];
            if (!d || d.isHuman) return prev;
            const decision = decideAiAction(prev, d.id);
            soundEngine.playSpecialCard();
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [d.id]: decision.thought,
              },
            };
          });
        }, delays.trump);
        return () => window.clearTimeout(timer);
      }
    }

    // 4. Bidding by AI (open sequential OR simultaneous hidden/secret)
    if (gameState.phase === 'bidding') {
      let targetAiId: string | null = null;
      let delayMs: number = delays.bid;

      if (gameState.config.biddingVisibility === 'open') {
        const bidderId = gameState.biddingOrder[gameState.currentBidderIndex];
        const bidder = gameState.players.find((p) => p.id === bidderId);
        if (bidder && !bidder.isHuman) {
          targetAiId = bidder.id;
        }
      } else {
        // Hidden / Secret simultaneous bidding: let pending AI players submit steadily
        const nextPendingAi = gameState.biddingOrder.find((pid) => {
          if (gameState.bidsSubmitted[pid] !== undefined) return false;
          const pl = gameState.players.find((p) => p.id === pid);
          return pl && !pl.isHuman;
        });
        if (nextPendingAi) {
          targetAiId = nextPendingAi;
          delayMs = delays.hiddenBid;
        }
      }

      if (targetAiId) {
        const aiId = targetAiId;
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'bidding') return prev;
            if (prev.bidsSubmitted[aiId] !== undefined) return prev;
            const decision = decideAiAction(prev, aiId);
            soundEngine.playBidConfirm();
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [aiId]: decision.thought,
              },
              chatBubble: decision.chatText
                ? {
                    ...next.chatBubble,
                    [aiId]: {
                      text: decision.chatText,
                      expiresAt: Date.now() + 3800,
                    },
                  }
                : next.chatBubble,
            };
          });
        }, delayMs);
        return () => window.clearTimeout(timer);
      }
    }

    // 5. Card play by AI
    if (gameState.phase === 'playing') {
      const actor = gameState.players[gameState.currentTurnIndex];
      if (actor && !actor.isHuman) {
        const aiId = actor.id;
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'playing') return prev;
            const current = prev.players[prev.currentTurnIndex];
            if (!current || current.id !== aiId) return prev;

            const decision = decideAiAction(prev, aiId);
            const playAct = decision.action;
            if (playAct.type === 'PLAY_CARD') {
              const playedCard = current.hand.find(
                (c) => c.id === playAct.cardId,
              );
              if (playedCard) {
                playCardSfx(playedCard, playAct.options);
              }
            }
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [aiId]: decision.thought,
              },
              chatBubble: decision.chatText
                ? {
                    ...next.chatBubble,
                    [aiId]: {
                      text: decision.chatText,
                      expiresAt: Date.now() + 3800,
                    },
                  }
                : next.chatBubble,
            };
          });
        }, delays.play);
        return () => window.clearTimeout(timer);
      }
    }

    // 6. Cloud bid adjustment by AI
    if (gameState.phase === 'cloud_adjust' && gameState.pendingCloudAdjust) {
      const winner = gameState.players.find(
        (p) => p.id === gameState.pendingCloudAdjust?.winnerId,
      );
      if (winner && !winner.isHuman) {
        const aiId = winner.id;
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'cloud_adjust' || !prev.pendingCloudAdjust) {
              return prev;
            }
            const decision = decideAiAction(prev, aiId);
            soundEngine.playBidConfirm();
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [aiId]: decision.thought,
              },
            };
          });
        }, delays.cloud);
        return () => window.clearTimeout(timer);
      }
    }

    // 7. Juggler card pass by AI
    if (gameState.phase === 'juggler_pass' && gameState.pendingJugglerPass) {
      const nextAiId = gameState.pendingJugglerPass.pendingPlayerIds.find((pid) => {
        const pl = gameState.players.find((p) => p.id === pid);
        return pl && !pl.isHuman;
      });
      if (nextAiId) {
        const aiId = nextAiId;
        const timer = window.setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.phase !== 'juggler_pass' || !prev.pendingJugglerPass) {
              return prev;
            }
            if (!prev.pendingJugglerPass.pendingPlayerIds.includes(aiId)) {
              return prev;
            }
            const decision = decideAiAction(prev, aiId);
            soundEngine.playCardDeal();
            const next = applyGameAction(prev, decision.action);
            return {
              ...next,
              lastAiThought: {
                ...next.lastAiThought,
                [aiId]: decision.thought,
              },
            };
          });
        }, delays.juggler);
        return () => window.clearTimeout(timer);
      }
    }

    return undefined;
  }, [gameState, screen]);

  const personaLabels = useMemo<Partial<Record<AiPersonaId, string>>>(() => {
    const map: Partial<Record<AiPersonaId, string>> = {};
    for (const p of AI_PERSONA_LIST) {
      map[p.id] = p.titleZh;
    }
    return map;
  }, []);

  return {
    profile,
    profileLoaded,
    savedGame,
    screen,
    uiTheme,
    config,
    selectedPersonas,
    personas: AI_PERSONA_LIST,
    personaLabels,
    gameState,
    humanPlayer,
    pendingSpecialCard,
    isTruthPadOpen,
    isCardGalleryOpen,
    isRulesCodexOpen,
    newlyUnlockedAchievements,
    setIsTruthPadOpen,
    setIsCardGalleryOpen,
    setIsRulesCodexOpen,
    handleUpdatePlayerName,
    handleChangeConfig,
    handleChangeSelectedPersonas,
    handleSetUiTheme,
    handleToggleUiTheme,
    handleToggleSound,
    handleChangeVolume,
    handleStartGame,
    handleResumeGame,
    handleDiscardSavedGame,
    handleBackToLobby,
    handleToggleCardStyle,
    handleCycleAiSpeed,
    handleToggleAiThoughts,
    handleChooseTrump,
    handleSubmitBid,
    handleCardClick,
    handleConfirmSpecialPlay,
    handleCancelSpecialPlay,
    handleAdjustCloudBid,
    handleNextRound,
  };
}
