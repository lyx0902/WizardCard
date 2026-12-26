// ============================================================================
// WizardCard (巫师牌) - Secure Electron Preload Bridge
// Exposes strictly typed window.wizardElectron via contextBridge.
// ============================================================================

import { contextBridge, ipcRenderer } from 'electron';
import type { GameState, PlayerProfileStats } from '../src/engine/types';
import type { WizardElectronBridge } from '../src/types/electron';

const wizardElectronBridge: WizardElectronBridge = {
  isDesktop: true,
  platform:
    typeof process !== 'undefined' && typeof process.platform === 'string'
      ? process.platform
      : 'unknown',

  loadProfile: (): Promise<PlayerProfileStats | null> =>
    ipcRenderer.invoke('wizard:load-profile'),

  saveProfile: (profile: PlayerProfileStats): Promise<boolean> =>
    ipcRenderer.invoke('wizard:save-profile', profile),

  loadSavedGame: (): Promise<GameState | null> =>
    ipcRenderer.invoke('wizard:load-saved-game'),

  saveActiveGame: (state: GameState | null): Promise<boolean> =>
    ipcRenderer.invoke('wizard:save-active-game', state),

  toggleFullscreen: (): Promise<boolean> =>
    ipcRenderer.invoke('wizard:toggle-fullscreen'),

  minimizeWindow: (): void => {
    ipcRenderer.send('wizard:minimize-window');
  },

  closeWindow: (): void => {
    ipcRenderer.send('wizard:close-window');
  },

  getAppVersion: (): Promise<string> =>
    ipcRenderer.invoke('wizard:get-app-version'),
};

contextBridge.exposeInMainWorld('wizardElectron', wizardElectronBridge);
