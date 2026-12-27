import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/theme.css';
import { App } from './App';
import { soundEngine } from './audio/soundEngine';

// Unlock Web Audio API on first touch/pointer gesture (required by iOS Safari & mobile WebViews)
if (typeof window !== 'undefined') {
  const unlockAudioOnce = () => {
    soundEngine.unlock();
  };
  window.addEventListener('touchstart', unlockAudioOnce, { once: true, passive: true });
  window.addEventListener('pointerdown', unlockAudioOnce, { once: true, passive: true });

  // Register offline-capable PWA Service Worker only on Web (skip Electron file:// & Capacitor native)
  const isElectron = Boolean((window as unknown as { wizardDesktop?: unknown }).wizardDesktop);
  const isCapacitorNative = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
  );
  const isSwEligible =
    !isElectron &&
    !isCapacitorNative &&
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' || window.location.hostname === 'localhost');

  if (isSwEligible) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('./sw.js').catch(() => {
        // Non-blocking: offline cache is best-effort
      });
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
