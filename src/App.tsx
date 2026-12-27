import React, { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { soundEngine } from './audio/soundEngine';
import {
  CloudAdjustModal,
  SpecialPlayOptionModal,
  TrumpChoiceModal,
} from './components/ActionModals';
import { CardGalleryModal } from './components/CardGalleryModal';
import { GameTable, type OnlineTableContext } from './components/GameTable';
import { LobbyScreen } from './components/LobbyScreen';
import { MultiplayerLobbyModal } from './components/MultiplayerLobbyModal';
import { RulesCodexModal } from './components/RulesCodexModal';
import { TruthPadModal, type OnlineRoundSyncInfo } from './components/TruthPadModal';
import { VictoryScreen } from './components/VictoryScreen';
import { useWizardGame } from './hooks/useWizardGame';
import { LanguageProvider } from './i18n';

export const App: React.FC = () => {
  const {
    profile,
    savedGame,
    screen,
    uiTheme,
    language,
    config,
    selectedPersonas,
    personas,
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
  } = useWizardGame();

  // Global Escape handler for non-gating modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCardGalleryOpen) {
        return; // CardGalleryModal handles Escape internally (lightbox first, then modal)
      }
      if (isRulesCodexOpen) {
        setIsRulesCodexOpen(false);
      } else if (isMultiplayerModalOpen && !onlineRoom.active) {
        setIsMultiplayerModalOpen(false);
      } else if (pendingSpecialCard) {
        handleCancelSpecialPlay();
      } else if (isTruthPadOpen && gameState?.phase !== 'round_summary') {
        setIsTruthPadOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isCardGalleryOpen,
    isRulesCodexOpen,
    isMultiplayerModalOpen,
    onlineRoom.active,
    pendingSpecialCard,
    isTruthPadOpen,
    gameState?.phase,
    handleCancelSpecialPlay,
    setIsRulesCodexOpen,
    setIsMultiplayerModalOpen,
    setIsTruthPadOpen,
  ]);

  // Android hardware Back button handler inside Capacitor native shell
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let removeListener: (() => Promise<void>) | null = null;

    void CapacitorApp.addListener('backButton', () => {
      if (isCardGalleryOpen) {
        setIsCardGalleryOpen(false);
      } else if (isRulesCodexOpen) {
        setIsRulesCodexOpen(false);
      } else if (isMultiplayerModalOpen && !onlineRoom.active) {
        setIsMultiplayerModalOpen(false);
      } else if (pendingSpecialCard) {
        handleCancelSpecialPlay();
      } else if (isTruthPadOpen && gameState?.phase !== 'round_summary') {
        setIsTruthPadOpen(false);
      } else if (screen === 'table') {
        handleBackToLobby();
      } else {
        void CapacitorApp.minimizeApp();
      }
    }).then((handle) => {
      if (disposed) {
        void handle.remove();
      } else {
        removeListener = () => handle.remove();
      }
    });

    return () => {
      disposed = true;
      if (removeListener) {
        void removeListener();
      }
    };
  }, [
    isCardGalleryOpen,
    isRulesCodexOpen,
    isMultiplayerModalOpen,
    onlineRoom.active,
    pendingSpecialCard,
    isTruthPadOpen,
    gameState?.phase,
    screen,
    handleCancelSpecialPlay,
    handleBackToLobby,
    setIsCardGalleryOpen,
    setIsRulesCodexOpen,
    setIsMultiplayerModalOpen,
    setIsTruthPadOpen,
  ]);

  const showHumanTrumpModal = Boolean(
    screen === 'table' &&
      gameState &&
      humanPlayer &&
      ((gameState.phase === 'dealer_trump' &&
        gameState.players[gameState.dealerIndex]?.id === humanPlayer.id) ||
        (gameState.phase === 'werewolf_trump' &&
          gameState.werewolfHolderId === humanPlayer.id)),
  );

  const showHumanCloudModal = Boolean(
    screen === 'table' &&
      gameState &&
      humanPlayer &&
      gameState.phase === 'cloud_adjust' &&
      gameState.pendingCloudAdjust?.winnerId === humanPlayer.id,
  );

  const showRoundEndTruthPad = Boolean(
    screen === 'table' && gameState && gameState.phase === 'round_summary',
  );

  const showVictory = Boolean(
    screen === 'table' && gameState && gameState.phase === 'game_over',
  );

  const onlineTableContext: OnlineTableContext | null =
    isOnlineMode && onlineRoom.roomCode && onlineRoom.snapshot
      ? {
          roomCode: onlineRoom.roomCode,
          inviteUrl: onlineInviteUrl,
          connectionStatus: onlineRoom.connectionStatus,
          isHost: onlineRoom.role === 'host',
          seats: onlineRoom.snapshot.seats,
          onToggleAiTakeover: handleOnlineToggleAiTakeover,
          onSendQuickChat: handleOnlineQuickChat,
          onOpenRoomModal: () => setIsMultiplayerModalOpen(true),
        }
      : null;

  const onlineRoundSync: OnlineRoundSyncInfo | null =
    isOnlineMode && onlineRoom.snapshot && localPlayerId
      ? {
          readyIds: onlineRoom.snapshot.roundReadyPlayerIds,
          totalActiveHumans: Math.max(
            1,
            onlineRoom.snapshot.seats.filter(
              (s) => s.kind === 'human' && s.connected && !s.aiTakeover,
            ).length,
          ),
          isLocalReady: onlineRoom.snapshot.roundReadyPlayerIds.includes(localPlayerId),
          nextRoundAutoAt: onlineRoom.snapshot.nextRoundAutoAt,
          isHost: onlineRoom.role === 'host',
          onForceNextRound: () => handleNextRound(true),
        }
      : null;

  return (
    <LanguageProvider lang={language} onChangeLang={handleSetLanguage}>
    <div
      data-ui-theme={uiTheme}
      className="app-viewport w-screen overflow-hidden bg-[#091c18] text-[#f4ecd8]"
    >
      {screen === 'lobby' || !gameState ? (
        <LobbyScreen
          profile={profile}
          savedGame={savedGame}
          personas={personas}
          config={config}
          selectedPersonas={selectedPersonas}
          uiTheme={uiTheme}
          onlineRoomCode={onlineRoom.active ? onlineRoom.roomCode : null}
          onChangeUiTheme={handleSetUiTheme}
          onToggleLanguage={handleToggleLanguage}
          onUpdatePlayerName={handleUpdatePlayerName}
          onChangeConfig={handleChangeConfig}
          onChangeSelectedPersonas={handleChangeSelectedPersonas}
          onStartGame={handleStartGame}
          onResumeGame={handleResumeGame}
          onDiscardSavedGame={handleDiscardSavedGame}
          onOpenMultiplayer={() => {
            soundEngine.playClick();
            setIsMultiplayerModalOpen(true);
          }}
          onOpenCardGallery={() => {
            soundEngine.playClick();
            setIsCardGalleryOpen(true);
          }}
          onOpenRules={() => {
            soundEngine.playClick();
            setIsRulesCodexOpen(true);
          }}
          onToggleSound={handleToggleSound}
          onChangeVolume={handleChangeVolume}
        />
      ) : showVictory ? (
        <VictoryScreen
          state={gameState}
          localPlayerId={localPlayerId ?? undefined}
          uiTheme={uiTheme}
          isOnlineMode={isOnlineMode}
          isOnlineHost={onlineRoom.role === 'host'}
          newlyUnlockedAchievementIds={newlyUnlockedAchievements}
          onPlayAgain={isOnlineMode ? handleOnlineStartMatch : handleStartGame}
          onReturnOnlineRoom={isOnlineMode ? handleOnlineReturnToWaitingRoom : undefined}
          onReturnLobby={handleBackToLobby}
          onOpenTruthPad={() => {
            soundEngine.playClick();
            setIsTruthPadOpen(true);
          }}
        />
      ) : (
        <GameTable
          state={gameState}
          humanId={humanPlayer?.id}
          uiTheme={uiTheme}
          personaLabels={personaLabels}
          selectedCardId={pendingSpecialCard?.id ?? null}
          soundEnabled={profile.soundEnabled}
          onlineContext={onlineTableContext}
          onCardClick={handleCardClick}
          onSubmitBid={handleSubmitBid}
          onCardHover={() => soundEngine.playCardHover()}
          onBackToLobby={handleBackToLobby}
          onOpenTruthPad={() => {
            soundEngine.playClick();
            setIsTruthPadOpen(true);
          }}
          onOpenCardGallery={() => {
            soundEngine.playClick();
            setIsCardGalleryOpen(true);
          }}
          onOpenRulesCodex={() => {
            soundEngine.playClick();
            setIsRulesCodexOpen(true);
          }}
          onToggleUiTheme={handleToggleUiTheme}
          onToggleLanguage={handleToggleLanguage}
          onToggleCardStyle={handleToggleCardStyle}
          onCycleAiSpeed={handleCycleAiSpeed}
          onToggleAiThoughts={handleToggleAiThoughts}
          onToggleSound={handleToggleSound}
        >
          {showHumanTrumpModal && (
            <TrumpChoiceModal
              state={gameState}
              localPlayerId={localPlayerId ?? undefined}
              onChooseTrump={handleChooseTrump}
            />
          )}

          {pendingSpecialCard && (
            <SpecialPlayOptionModal
              card={pendingSpecialCard}
              trumpSuit={gameState.trumpSuit}
              ledSuit={gameState.ledSuit}
              cardStyle={gameState.config.cardStyle}
              onConfirm={handleConfirmSpecialPlay}
              onCancel={handleCancelSpecialPlay}
            />
          )}

          {showHumanCloudModal && (
            <CloudAdjustModal
              state={gameState}
              localPlayerId={localPlayerId ?? undefined}
              onAdjustBid={handleAdjustCloudBid}
            />
          )}
        </GameTable>
      )}

      {/* Truth Pad Scoreboard (either mid-game inspection or round-end gate) */}
      {gameState && (
        <TruthPadModal
          state={gameState}
          localPlayerId={localPlayerId ?? undefined}
          isOpen={isTruthPadOpen || showRoundEndTruthPad}
          isRoundEndGate={showRoundEndTruthPad}
          onlineRoundSync={onlineRoundSync}
          onClose={() => {
            if (!showRoundEndTruthPad) {
              soundEngine.playClick();
              setIsTruthPadOpen(false);
            }
          }}
          onNextRound={() => handleNextRound(false)}
        />
      )}

      {/* Online Multiplayer Room Salon & Supabase Channel Modal */}
      <MultiplayerLobbyModal
        isOpen={isMultiplayerModalOpen}
        playerName={profile.playerName}
        config={config}
        onlineRoom={onlineRoom}
        realtimeConfig={realtimeConfig}
        initialInviteCode={pendingInviteCode}
        initialTransportHint={pendingInviteTransport}
        onClose={() => {
          soundEngine.playClick();
          setIsMultiplayerModalOpen(false);
        }}
        onUpdatePlayerName={handleUpdatePlayerName}
        onSaveRealtimeConfig={handleSaveRealtimeConfig}
        onCreateRoom={handleCreateOnlineRoom}
        onJoinRoom={handleJoinOnlineRoom}
        onLeaveRoom={handleLeaveOnlineRoom}
        onUpdateRoomConfig={handleOnlineUpdateRoomConfig}
        onSetSeatMode={handleOnlineSetSeatMode}
        onCycleSeatAi={handleOnlineCycleSeatAi}
        onKickSeat={handleOnlineKickSeat}
        onSetGuestReady={handleOnlineSetGuestReady}
        onStartOnlineMatch={handleOnlineStartMatch}
      />

      {/* Card Gallery Modal (All 60 Original AMIGO Cards + Card Back + 7 25th Anniversary Special Cards) */}
      <CardGalleryModal
        isOpen={isCardGalleryOpen}
        onClose={() => {
          soundEngine.playClick();
          setIsCardGalleryOpen(false);
        }}
      />

      {/* Rules & Special Cards Illustrated Codex */}
      <RulesCodexModal
        isOpen={isRulesCodexOpen}
        onClose={() => {
          soundEngine.playClick();
          setIsRulesCodexOpen(false);
        }}
      />
    </div>
    </LanguageProvider>
  );
};

export default App;
