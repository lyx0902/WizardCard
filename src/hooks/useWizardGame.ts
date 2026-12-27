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
  type UiLanguage,
  type UiTheme,
} from '../engine';
import { getPersonaLocalized } from '../i18n';
import {
  buildInviteUrl,
  clearInviteQueryFromUrl,
  getEffectiveRealtimeConfig,
  isSupabaseConfigured,
  LocalBroadcastTransport,
  OnlineRoomController,
  parseInviteFromCurrentUrl,
  saveRealtimeOverride,
  SupabaseRealtimeTransport,
  type OnlineRoomViewState,
  type RealtimeServiceConfig,
  type RoomTransportMode,
} from '../multiplayer';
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
  const [isMultiplayerModalOpen, setIsMultiplayerModalOpen] = useState(false);
  const [realtimeConfig, setRealtimeConfig] = useState<RealtimeServiceConfig>(() =>
    getEffectiveRealtimeConfig(),
  );
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(null);
  const [pendingInviteTransport, setPendingInviteTransport] =
    useState<RoomTransportMode | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomViewState>({
    active: false,
    role: null,
    transportMode: isSupabaseConfigured() ? 'supabase' : 'local',
    connectionStatus: 'idle',
    roomCode: null,
    localPlayerId: null,
    snapshot: null,
    errorMessage: null,
    noticeMessage: null,
  });
  const [newlyUnlockedAchievements, setNewlyUnlockedAchievements] = useState<
    string[]
  >([]);

  const roomControllerRef = useRef<OnlineRoomController | null>(null);
  const onlineModeRef = useRef<boolean>(false);
  const prevTrickLenRef = useRef<number>(0);
  const prevBidCountRef = useRef<number>(0);
  const recordedGameIdsRef = useRef<Set<string>>(new Set());
  const prevPhaseRef = useRef<string | null>(null);
  const prevRoundIndexRef = useRef<number>(-1);

  const isOnlineMode = onlineRoom.active;
  onlineModeRef.current = isOnlineMode;

  const ensureRoomController = useCallback((): OnlineRoomController => {
    if (!roomControllerRef.current) {
      roomControllerRef.current = new OnlineRoomController({
        onViewStateChange: (nextView) => {
          setOnlineRoom(nextView);
          if (nextView.active && nextView.snapshot?.status === 'playing') {
            setIsMultiplayerModalOpen(false);
            setScreen('table');
          } else if (nextView.active && nextView.snapshot?.status === 'waiting') {
            setPendingSpecialCard(null);
            setIsTruthPadOpen(false);
            setScreen('lobby');
            setIsMultiplayerModalOpen(true);
          } else if (!nextView.active && onlineModeRef.current) {
            setPendingSpecialCard(null);
            setIsTruthPadOpen(false);
            setGameState(null);
            setScreen('lobby');
          }
        },
        onGameStateChange: (nextState) => {
          setGameState(nextState);
          if (nextState) {
            setScreen('table');
          }
        },
      });
    }
    return roomControllerRef.current;
  }, []);

  // Cleanup multiplayer connection on unmount
  useEffect(() => {
    return () => {
      if (roomControllerRef.current) {
        void roomControllerRef.current.leaveRoom(true);
        roomControllerRef.current = null;
      }
    };
  }, []);

  // Auto-detect invite link (?room=XXXXXX) on startup
  useEffect(() => {
    const invite = parseInviteFromCurrentUrl();
    if (invite.roomCode) {
      setPendingInviteCode(invite.roomCode);
      setPendingInviteTransport(invite.transportMode);
      setIsMultiplayerModalOpen(true);
    }
  }, []);

  // Mobile foreground / network reconnect sync (recovers cleanly after switching to WeChat or locking phone)
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const handleForegroundResync = () => {
      if (document.visibilityState === 'visible' && onlineModeRef.current) {
        roomControllerRef.current?.requestResync();
      }
    };
    const handleNetworkBack = () => {
      if (onlineModeRef.current) {
        roomControllerRef.current?.requestResync();
      }
    };
    document.addEventListener('visibilitychange', handleForegroundResync);
    window.addEventListener('online', handleNetworkBack);
    return () => {
      document.removeEventListener('visibilitychange', handleForegroundResync);
      window.removeEventListener('online', handleNetworkBack);
    };
  }, []);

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
      if (roomControllerRef.current && onlineRoom.active) {
        roomControllerRef.current.updateHostName(name);
      }
    },
    [persistProfilePatch, onlineRoom.active],
  );

  // Online Multiplayer Handlers
  const handleSaveRealtimeConfig = useCallback((nextCfg: RealtimeServiceConfig) => {
    saveRealtimeOverride(nextCfg);
    setRealtimeConfig(getEffectiveRealtimeConfig());
  }, []);

  const createTransportForMode = useCallback(
    (mode: RoomTransportMode) => {
      if (mode === 'local') {
        return new LocalBroadcastTransport();
      }
      return new SupabaseRealtimeTransport(realtimeConfig);
    },
    [realtimeConfig],
  );

  const handleCreateOnlineRoom = useCallback(
    async (mode: RoomTransportMode) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const ctrl = ensureRoomController();
      const trimmedName = profile.playerName.trim() || '首席巫师';
      await ctrl.createRoom({
        hostName: trimmedName,
        config,
        selectedPersonas,
        transport: createTransportForMode(mode),
      });
      clearInviteQueryFromUrl();
    },
    [config, createTransportForMode, ensureRoomController, profile.playerName, selectedPersonas],
  );

  const handleJoinOnlineRoom = useCallback(
    async (roomCode: string, mode: RoomTransportMode) => {
      soundEngine.unlock();
      soundEngine.playClick();
      const ctrl = ensureRoomController();
      const trimmedName = profile.playerName.trim() || '联机牌友';
      await ctrl.joinRoom({
        roomCode,
        playerName: trimmedName,
        transport: createTransportForMode(mode),
      });
      setPendingInviteCode(null);
      clearInviteQueryFromUrl();
    },
    [createTransportForMode, ensureRoomController, profile.playerName],
  );

  const handleLeaveOnlineRoom = useCallback(async () => {
    soundEngine.playClick();
    if (roomControllerRef.current) {
      await roomControllerRef.current.leaveRoom(true);
    }
    setPendingSpecialCard(null);
    setIsTruthPadOpen(false);
    setGameState(null);
    setScreen('lobby');
  }, []);

  const handleOnlineUpdateRoomConfig = useCallback((nextCfg: GameConfig) => {
    roomControllerRef.current?.updateRoomConfig(nextCfg);
  }, []);

  const handleOnlineSetSeatMode = useCallback(
    (seatIndex: number, mode: 'empty' | 'ai') => {
      soundEngine.playClick();
      roomControllerRef.current?.setSeatKindOrPersona(seatIndex, mode);
    },
    [],
  );

  const handleOnlineCycleSeatAi = useCallback((seatIndex: number) => {
    soundEngine.playClick();
    roomControllerRef.current?.cycleSeatAiPersona(seatIndex);
  }, []);

  const handleOnlineKickSeat = useCallback((seatIndex: number) => {
    soundEngine.playClick();
    roomControllerRef.current?.kickSeat(seatIndex);
  }, []);

  const handleOnlineSetGuestReady = useCallback((ready: boolean) => {
    soundEngine.playClick();
    roomControllerRef.current?.setGuestReady(ready);
  }, []);

  const handleOnlineStartMatch = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playShuffle();
    prevPhaseRef.current = null;
    prevRoundIndexRef.current = 0;
    setPendingSpecialCard(null);
    setNewlyUnlockedAchievements([]);
    setIsTruthPadOpen(false);
    setIsMultiplayerModalOpen(false);
    roomControllerRef.current?.startOnlineMatch();
  }, []);

  const handleOnlineReturnToWaitingRoom = useCallback(() => {
    soundEngine.playClick();
    roomControllerRef.current?.returnToWaitingRoom();
  }, []);

  const handleOnlineToggleAiTakeover = useCallback((playerId: string) => {
    soundEngine.playClick();
    roomControllerRef.current?.toggleAiTakeover(playerId);
  }, []);

  const handleOnlineQuickChat = useCallback((text: string) => {
    soundEngine.playClick();
    roomControllerRef.current?.sendQuickChat(text);
  }, []);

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
  const language: UiLanguage = profile.language ?? 'zh';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.add('theme-switching');
    root.dataset.uiTheme = uiTheme;
    root.classList.toggle('theme-azure', uiTheme === 'azure');

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', uiTheme === 'azure' ? '#eef5fd' : '#091c18');
    }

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

  const handleSetLanguage = useCallback(
    (nextLang: UiLanguage) => {
      soundEngine.unlock();
      soundEngine.playClick();
      persistProfilePatch((prev) => {
        const swappedName =
          nextLang === 'en' && prev.playerName === '首席巫师'
            ? 'Arch Wizard'
            : nextLang === 'zh' && prev.playerName === 'Arch Wizard'
              ? '首席巫师'
              : prev.playerName;
        return { ...prev, language: nextLang, playerName: swappedName };
      });
    },
    [persistProfilePatch],
  );

  const handleToggleLanguage = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playClick();
    persistProfilePatch((prev) => {
      const nextLang: UiLanguage = (prev.language ?? 'zh') === 'zh' ? 'en' : 'zh';
      const swappedName =
        nextLang === 'en' && prev.playerName === '首席巫师'
          ? 'Arch Wizard'
          : nextLang === 'zh' && prev.playerName === 'Arch Wizard'
            ? '首席巫师'
            : prev.playerName;
      return { ...prev, language: nextLang, playerName: swappedName };
    });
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

  // Start fresh solo match
  const handleStartGame = useCallback(() => {
    soundEngine.unlock();
    soundEngine.playShuffle();
    if (roomControllerRef.current && onlineModeRef.current) {
      void roomControllerRef.current.leaveRoom(true);
    }
    setIsMultiplayerModalOpen(false);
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
    if (onlineRoom.active) {
      void handleLeaveOnlineRoom();
      return;
    }
    if (gameState && gameState.phase !== 'game_over' && gameState.phase !== 'lobby') {
      setSavedGame(gameState);
      void saveActiveGame(gameState);
    }
    setScreen('lobby');
  }, [gameState, handleLeaveOnlineRoom, onlineRoom.active]);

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

  // Human Actions (unified for both Solo & Online Multiplayer)
  const localPlayerId = isOnlineMode
    ? onlineRoom.localPlayerId
    : (gameState?.players.find((p) => p.isHuman)?.id ?? null);

  const humanPlayer = useMemo(() => {
    if (!gameState) return null;
    if (localPlayerId) {
      const found = gameState.players.find((p) => p.id === localPlayerId);
      if (found) return found;
    }
    return gameState.players.find((p) => p.isHuman) ?? null;
  }, [gameState, localPlayerId]);

  const dispatchGameAction = useCallback(
    (action: GameAction) => {
      if (isOnlineMode && roomControllerRef.current) {
        roomControllerRef.current.dispatchAction(action);
      } else {
        setGameState((prev) => safeApplyAction(prev, action));
      }
    },
    [isOnlineMode],
  );

  const handleChooseTrump = useCallback(
    (suit: Suit | null) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.unlock();
      soundEngine.playSpecialCard();
      dispatchGameAction({
        type: 'CHOOSE_TRUMP',
        playerId: humanPlayer.id,
        suit,
      });
    },
    [dispatchGameAction, gameState, humanPlayer],
  );

  const handleSubmitBid = useCallback(
    (bid: number) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.unlock();
      soundEngine.playBidConfirm();
      dispatchGameAction({
        type: 'SUBMIT_BID',
        playerId: humanPlayer.id,
        bid,
      });
    },
    [dispatchGameAction, gameState, humanPlayer],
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
        dispatchGameAction({
          type: 'SELECT_JUGGLER_CARD',
          playerId: humanPlayer.id,
          cardId: card.id,
        });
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
      dispatchGameAction({
        type: 'PLAY_CARD',
        playerId: humanPlayer.id,
        cardId: card.id,
      });
    },
    [dispatchGameAction, gameState, humanPlayer],
  );

  const handleConfirmSpecialPlay = useCallback(
    (options: CardPlayOptions) => {
      if (!gameState || !humanPlayer || !pendingSpecialCard) return;
      const card = pendingSpecialCard;
      setPendingSpecialCard(null);
      playCardSfx(card, options);
      dispatchGameAction({
        type: 'PLAY_CARD',
        playerId: humanPlayer.id,
        cardId: card.id,
        options,
      });
    },
    [dispatchGameAction, gameState, humanPlayer, pendingSpecialCard],
  );

  const handleCancelSpecialPlay = useCallback(() => {
    soundEngine.playClick();
    setPendingSpecialCard(null);
  }, []);

  const handleAdjustCloudBid = useCallback(
    (delta: 1 | -1) => {
      if (!gameState || !humanPlayer) return;
      soundEngine.playBidConfirm();
      dispatchGameAction({
        type: 'ADJUST_CLOUD_BID',
        playerId: humanPlayer.id,
        delta,
      });
    },
    [dispatchGameAction, gameState, humanPlayer],
  );

  const handleNextRound = useCallback(
    (forceHostAdvance = false) => {
      if (!gameState || gameState.phase !== 'round_summary') return;
      soundEngine.unlock();
      const isLastRound = gameState.roundIndex + 1 >= gameState.roundSchedule.length;
      if (!isLastRound) {
        soundEngine.playShuffle();
      } else {
        soundEngine.playClick();
      }
      if (isOnlineMode && roomControllerRef.current) {
        roomControllerRef.current.markRoundReady(forceHostAdvance);
      } else {
        setGameState((prev) => safeApplyAction(prev, { type: 'NEXT_ROUND' }));
      }
    },
    [gameState, isOnlineMode],
  );

  // Phase transition side-effects: SFX, round-end reactions, auto-save & victory recording
  useEffect(() => {
    if (!gameState || screen !== 'table') return;

    const prevPhase = prevPhaseRef.current;
    const prevRound = prevRoundIndexRef.current;
    const prevTrickLen = prevTrickLenRef.current;
    const prevBidCount = prevBidCountRef.current;

    // Deal shuffle cue on new round
    if (gameState.roundIndex !== prevRound && prevRound !== -1) {
      soundEngine.playCardDeal();
    }

    // Remote multiplayer SFX cues for friends' & host AI plays/bids/trick sweeps
    if (isOnlineMode) {
      const curBidCount = (
        gameState.hiddenBidSubmittedIds ?? Object.keys(gameState.bidsSubmitted)
      ).length;
      if (gameState.phase === 'bidding' && curBidCount > prevBidCount) {
        soundEngine.playBidConfirm();
      }
      if (gameState.currentTrick.length > prevTrickLen) {
        const latestPlay = gameState.currentTrick[gameState.currentTrick.length - 1];
        if (latestPlay && latestPlay.playerId !== localPlayerId) {
          playCardSfx(latestPlay.card, latestPlay.options);
        }
      }
      if (gameState.phase === 'trick_resolve' && prevPhase !== 'trick_resolve') {
        if (gameState.lastCompletedTrick?.wasBombed) {
          soundEngine.playBombBlast();
        } else {
          soundEngine.playTrickWin();
        }
      }
    }

    // Round summary transition
    if (gameState.phase === 'round_summary' && prevPhase !== 'round_summary') {
      const lastSummary = gameState.roundHistory[gameState.roundHistory.length - 1];
      if (lastSummary) {
        const humanRes = lastSummary.results.find((r) =>
          localPlayerId
            ? r.playerId === localPlayerId
            : gameState.players.find((p) => p.id === r.playerId)?.isHuman,
        );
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
      if (!isOnlineMode) {
        setSavedGame(null);
        void saveActiveGame(null);
      }

      if (!recordedGameIdsRef.current.has(gameState.gameId)) {
        recordedGameIdsRef.current.add(gameState.gameId);
        void recordFinishedGame(profile, gameState, localPlayerId ?? undefined).then(
          ({ profile: updatedProfile, newlyUnlocked }) => {
            setProfile(updatedProfile);
            setNewlyUnlockedAchievements(newlyUnlocked);
          },
        );
      }
    } else if (!isOnlineMode && gameState.phase !== 'game_over' && gameState.phase !== 'lobby') {
      // Auto-save active solo match
      setSavedGame(gameState);
      void saveActiveGame(gameState);
    }

    prevPhaseRef.current = gameState.phase;
    prevRoundIndexRef.current = gameState.roundIndex;
    prevTrickLenRef.current = gameState.currentTrick.length;
    prevBidCountRef.current = (
      gameState.hiddenBidSubmittedIds ?? Object.keys(gameState.bidsSubmitted)
    ).length;
  }, [gameState, screen, profile, isOnlineMode, localPlayerId]);

  // Autonomous AI Turn & Trick-Resolve Orchestrator (Solo mode only; Host OnlineRoomController owns online automation)
  useEffect(() => {
    if (!gameState || screen !== 'table' || isOnlineMode) return;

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
  }, [gameState, screen, isOnlineMode]);

  const onlineInviteUrl = useMemo(() => {
    if (!onlineRoom.roomCode) return '';
    return buildInviteUrl(onlineRoom.roomCode, onlineRoom.transportMode, realtimeConfig);
  }, [onlineRoom.roomCode, onlineRoom.transportMode, realtimeConfig]);

  const personaLabels = useMemo<Partial<Record<AiPersonaId, string>>>(() => {
    const map: Partial<Record<AiPersonaId, string>> = {};
    for (const p of AI_PERSONA_LIST) {
      map[p.id] = getPersonaLocalized(p, language).title;
    }
    return map;
  }, [language]);

  return {
    profile,
    profileLoaded,
    savedGame,
    screen,
    uiTheme,
    language,
    config,
    selectedPersonas,
    personas: AI_PERSONA_LIST,
    personaLabels,
    gameState,
    humanPlayer,
    localPlayerId,
    isOnlineMode,
    onlineRoom,
    onlineInviteUrl,
    realtimeConfig,
    pendingInviteCode,
    pendingInviteTransport,
    pendingSpecialCard,
    isTruthPadOpen,
    isCardGalleryOpen,
    isRulesCodexOpen,
    isMultiplayerModalOpen,
    newlyUnlockedAchievements,
    setIsTruthPadOpen,
    setIsCardGalleryOpen,
    setIsRulesCodexOpen,
    setIsMultiplayerModalOpen,
    handleUpdatePlayerName,
    handleChangeConfig,
    handleChangeSelectedPersonas,
    handleSetUiTheme,
    handleToggleUiTheme,
    handleSetLanguage,
    handleToggleLanguage,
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
    handleSaveRealtimeConfig,
    handleCreateOnlineRoom,
    handleJoinOnlineRoom,
    handleLeaveOnlineRoom,
    handleOnlineUpdateRoomConfig,
    handleOnlineSetSeatMode,
    handleOnlineCycleSeatAi,
    handleOnlineKickSeat,
    handleOnlineSetGuestReady,
    handleOnlineStartMatch,
    handleOnlineReturnToWaitingRoom,
    handleOnlineToggleAiTakeover,
    handleOnlineQuickChat,
  };
}
