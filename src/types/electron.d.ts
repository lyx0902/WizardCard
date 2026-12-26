/// <reference types="vite/client" />
import type { GameState, PlayerProfileStats } from '../engine/types';

export interface WizardElectronBridge {
  isDesktop: true;
  platform: string;
  loadProfile: () => Promise<PlayerProfileStats | null>;
  saveProfile: (profile: PlayerProfileStats) => Promise<boolean>;
  loadSavedGame: () => Promise<GameState | null>;
  saveActiveGame: (state: GameState | null) => Promise<boolean>;
  toggleFullscreen: () => Promise<boolean>;
  minimizeWindow: () => void;
  closeWindow: () => void;
  getAppVersion: () => Promise<string>;
}

declare global {
  interface Window {
    wizardElectron?: WizardElectronBridge;
  }
}

export {};
