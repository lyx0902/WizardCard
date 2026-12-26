import React, { useEffect } from 'react';
import { soundEngine } from './audio/soundEngine';
import {
  CloudAdjustModal,
  SpecialPlayOptionModal,
  TrumpChoiceModal,
} from './components/ActionModals';
import { CardGalleryModal } from './components/CardGalleryModal';
import { GameTable } from './components/GameTable';
import { LobbyScreen } from './components/LobbyScreen';
import { RulesCodexModal } from './components/RulesCodexModal';
import { TruthPadModal } from './components/TruthPadModal';
import { VictoryScreen } from './components/VictoryScreen';
import { useWizardGame } from './hooks/useWizardGame';

export const App: React.FC = () => {
  const {
    profile,
    savedGame,
    screen,
    uiTheme,
    config,
    selectedPersonas,
    personas,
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
    pendingSpecialCard,
    isTruthPadOpen,
    gameState?.phase,
    handleCancelSpecialPlay,
    setIsRulesCodexOpen,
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

  return (
    <div
      data-ui-theme={uiTheme}
      className="h-screen w-screen overflow-hidden bg-[#091c18] text-[#f4ecd8]"
    >
      {screen === 'lobby' || !gameState ? (
        <LobbyScreen
          profile={profile}
          savedGame={savedGame}
          personas={personas}
          config={config}
          selectedPersonas={selectedPersonas}
          uiTheme={uiTheme}
          onChangeUiTheme={handleSetUiTheme}
          onUpdatePlayerName={handleUpdatePlayerName}
          onChangeConfig={handleChangeConfig}
          onChangeSelectedPersonas={handleChangeSelectedPersonas}
          onStartGame={handleStartGame}
          onResumeGame={handleResumeGame}
          onDiscardSavedGame={handleDiscardSavedGame}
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
          uiTheme={uiTheme}
          newlyUnlockedAchievementIds={newlyUnlockedAchievements}
          onPlayAgain={handleStartGame}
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
          onToggleCardStyle={handleToggleCardStyle}
          onCycleAiSpeed={handleCycleAiSpeed}
          onToggleAiThoughts={handleToggleAiThoughts}
          onToggleSound={handleToggleSound}
        >
          {showHumanTrumpModal && (
            <TrumpChoiceModal
              state={gameState}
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
              onAdjustBid={handleAdjustCloudBid}
            />
          )}
        </GameTable>
      )}

      {/* Truth Pad Scoreboard (either mid-game inspection or round-end gate) */}
      {gameState && (
        <TruthPadModal
          state={gameState}
          isOpen={isTruthPadOpen || showRoundEndTruthPad}
          isRoundEndGate={showRoundEndTruthPad}
          onClose={() => {
            if (!showRoundEndTruthPad) {
              soundEngine.playClick();
              setIsTruthPadOpen(false);
            }
          }}
          onNextRound={handleNextRound}
        />
      )}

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
  );
};

export default App;
