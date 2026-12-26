// ============================================================================
// WizardCard (巫师牌) - Electron Main Process
// Single-instance desktop shell, atomic userData JSON persistence & IPC bridge
// ============================================================================

import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GameState, PlayerProfileStats } from '../src/engine/types';

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL;
const ALLOW_DEVTOOLS = Boolean(DEV_SERVER_URL) || process.argv.includes('--devtools');
const DIST_DIR = path.resolve(__dirname, '../dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const ICON_PATH = fs.existsSync(path.join(DIST_DIR, 'assets', 'app-icon.png'))
  ? path.join(DIST_DIR, 'assets', 'app-icon.png')
  : path.resolve(__dirname, '../build/icon.ico');

let mainWindow: BrowserWindow | null = null;
let ipcRegistered = false;

function getDataDir(): string {
  return path.join(app.getPath('userData'), 'wizardcard-data');
}

function getProfilePath(): string {
  return path.join(getDataDir(), 'profile.json');
}

function getActiveGamePath(): string {
  return path.join(getDataDir(), 'active-game.json');
}

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return null;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.warn(`[WizardCard] Failed to read ${path.basename(filePath)}:`, error);
    return null;
  }
}

function writeJsonAtomic(filePath: string, payload: unknown): boolean {
  const dir = path.dirname(filePath);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;

  try {
    fs.mkdirSync(dir, { recursive: true });
    const serialized = JSON.stringify(payload, null, 2);
    fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8' });
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch (error) {
    console.error(`[WizardCard] Atomic write failed for ${path.basename(filePath)}:`, error);
    try {
      if (fs.existsSync(tmpPath)) {
        fs.unlinkSync(tmpPath);
      }
    } catch {
      // Best-effort cleanup of temp file
    }
    return false;
  }
}

function removeFileIfExists(filePath: string): boolean {
  try {
    fs.rmSync(filePath, { force: true });
    return true;
  } catch (error) {
    console.error(`[WizardCard] Failed to remove ${path.basename(filePath)}:`, error);
    return false;
  }
}

function isAllowedNavigation(targetUrl: string): boolean {
  try {
    const parsed = new URL(targetUrl);

    if (DEV_SERVER_URL) {
      const devOrigin = new URL(DEV_SERVER_URL).origin;
      return parsed.origin === devOrigin;
    }

    if (parsed.protocol === 'file:') {
      const resolvedPath = path.resolve(fileURLToPath(parsed));
      const relative = path.relative(DIST_DIR, resolvedPath);
      return !relative.startsWith('..') && !path.isAbsolute(relative);
    }

    return false;
  } catch {
    return false;
  }
}

function getWindowForEvent(event: IpcMainInvokeEvent | IpcMainEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
}

function registerIpcHandlers(): void {
  if (ipcRegistered) return;
  ipcRegistered = true;

  ipcMain.handle('wizard:load-profile', (): PlayerProfileStats | null => {
    return readJsonFile<PlayerProfileStats>(getProfilePath());
  });

  ipcMain.handle(
    'wizard:save-profile',
    (_event: IpcMainInvokeEvent, profile: unknown): boolean => {
      if (!profile || typeof profile !== 'object') return false;
      return writeJsonAtomic(getProfilePath(), profile);
    }
  );

  ipcMain.handle('wizard:load-saved-game', (): GameState | null => {
    return readJsonFile<GameState>(getActiveGamePath());
  });

  ipcMain.handle(
    'wizard:save-active-game',
    (_event: IpcMainInvokeEvent, state: unknown): boolean => {
      if (state === null || state === undefined) {
        return removeFileIfExists(getActiveGamePath());
      }
      if (typeof state !== 'object') return false;
      return writeJsonAtomic(getActiveGamePath(), state);
    }
  );

  ipcMain.handle('wizard:toggle-fullscreen', (event: IpcMainInvokeEvent): boolean => {
    const win = getWindowForEvent(event);
    if (!win || win.isDestroyed()) return false;
    const nextState = !win.isFullScreen();
    win.setFullScreen(nextState);
    return nextState;
  });

  ipcMain.on('wizard:minimize-window', (event) => {
    const win = getWindowForEvent(event);
    if (win && !win.isDestroyed()) {
      win.minimize();
    }
  });

  ipcMain.on('wizard:close-window', (event) => {
    const win = getWindowForEvent(event);
    if (win && !win.isDestroyed()) {
      win.close();
    }
  });

  ipcMain.handle('wizard:get-app-version', (): string => {
    return app.getVersion();
  });
}

function createMainWindow(): BrowserWindow {
  const hasIcon = fs.existsSync(ICON_PATH);

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#091c18',
    show: false,
    autoHideMenuBar: true,
    title: 'WizardCard · 巫师牌',
    ...(hasIcon ? { icon: ICON_PATH } : {}),
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: ALLOW_DEVTOOLS,
      spellcheck: false,
    },
  });

  win.setMenuBarVisibility(false);

  // Smooth reveal without white flash
  win.once('ready-to-show', () => {
    if (win.isDestroyed()) return;
    win.show();
    win.focus();
    if (process.argv.includes('--devtools')) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  // Keyboard shortcuts: F11 fullscreen + gated DevTools
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    const isDevToolsShortcut =
      input.key === 'F12' ||
      ((input.control || input.meta) &&
        input.shift &&
        input.key.toLowerCase() === 'i');

    if (isDevToolsShortcut) {
      event.preventDefault();
      if (ALLOW_DEVTOOLS) {
        win.webContents.toggleDevTools();
      }
    }
  });

  // Block unexpected popups and off-origin navigations
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedNavigation(navigationUrl)) {
      event.preventDefault();
    }
  });

  win.on('closed', () => {
    if (mainWindow === win) {
      mainWindow = null;
    }
  });

  if (DEV_SERVER_URL) {
    void win.loadURL(DEV_SERVER_URL);
  } else {
    void win.loadFile(INDEX_HTML_PATH);
  }

  mainWindow = win;
  return win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }
    mainWindow.show();
    mainWindow.focus();
  });

  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (webviewEvent) => {
      webviewEvent.preventDefault();
    });
  });

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerIpcHandlers();
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
