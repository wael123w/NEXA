import { app, BrowserWindow, ipcMain, Menu, Notification, screen, shell, Tray } from 'electron';
import path from 'node:path';
import { z } from 'zod';
import { decryptSecret, encryptSecret } from './credentialStore';

const isDev = !app.isPackaged;
const DEV_SERVER_URL = 'http://127.0.0.1:3000';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

const PositionSchema = z.object({
  x: z.number().int().min(-10000).max(20000),
  y: z.number().int().min(-10000).max(20000),
});

const StartupSchema = z.object({
  enabled: z.boolean(),
});

const ExternalUrlSchema = z.string().url().refine((u) => {
  const parsed = new URL(u);
  return parsed.protocol === 'https:' || parsed.protocol === 'http:';
});

function createMainWindow(): void {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1280, width),
    height: Math.min(820, height),
    minWidth: 480,
    minHeight: 560,
    transparent: false,
    backgroundColor: '#020617',
    alwaysOnTop: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const validated = ExternalUrlSchema.safeParse(url);
    if (validated.success) {
      shell.openExternal(validated.data);
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('nexa:set-window-position', (_event, payload) => {
    const parsed = PositionSchema.safeParse(payload);
    if (!parsed.success || !mainWindow) {
      return { ok: false };
    }
    mainWindow.setPosition(parsed.data.x, parsed.data.y);
    return { ok: true };
  });

  ipcMain.handle('nexa:set-always-on-top', (_event, enabled: unknown) => {
    if (typeof enabled !== 'boolean' || !mainWindow) return { ok: false };
    mainWindow.setAlwaysOnTop(enabled, 'floating');
    return { ok: true };
  });

  ipcMain.handle('nexa:set-startup', (_event, payload) => {
    const parsed = StartupSchema.safeParse(payload);
    if (!parsed.success) return { ok: false };
    if (process.platform === 'win32' || process.platform === 'darwin') {
      app.setLoginItemSettings({ openAtLogin: parsed.data.enabled });
    }
    return { ok: true };
  });

  ipcMain.handle('nexa:show-notification', (_event, payload: { title?: string; body?: string }) => {
    const title = typeof payload?.title === 'string' ? payload.title.slice(0, 120) : 'NEXA';
    const body = typeof payload?.body === 'string' ? payload.body.slice(0, 300) : '';
    if (Notification.isSupported()) {
      new Notification({ title, body }).show();
    }
    return { ok: true };
  });

  ipcMain.handle('nexa:encrypt-credential', (_event, raw: unknown) => {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) {
      return { ok: false, value: null };
    }
    return { ok: true, value: encryptSecret(raw) };
  });

  ipcMain.handle('nexa:decrypt-credential', (_event, cipher: unknown) => {
    if (typeof cipher !== 'string' || cipher.length === 0) {
      return { ok: false, value: null };
    }
    return { ok: true, value: decryptSecret(cipher) };
  });

  ipcMain.handle('nexa:exit-app', () => {
    app.quit();
  });
}

function setupTray(): void {
  const iconPath = path.join(__dirname, '../build/icon.png');
  try {
    tray = new Tray(iconPath);
  } catch {
    return;
  }
  const menu = Menu.buildFromTemplate([
    { label: 'Open NEXA', click: () => mainWindow?.show() },
    { label: 'Hide NEXA', click: () => mainWindow?.hide() },
    { type: 'separator' },
    { label: 'Exit', click: () => app.quit() },
  ]);
  tray.setToolTip('NEXA AI Desktop Companion');
  tray.setContextMenu(menu);
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();
  setupTray();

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
