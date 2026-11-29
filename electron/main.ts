import { app, BrowserWindow, ipcMain, Menu, Notification, screen, shell, Tray } from 'electron';
import { fork, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { decryptSecret, encryptSecret } from './credentialStore';

const isDev = process.env.NODE_ENV !== 'production';
const DEFAULT_PORT = 3000;
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let serverProcess: ChildProcess | null = null;
let serverUrl = '';
let isQuitting = false;

const PositionSchema = z.object({ x: z.number().int().min(-10000).max(20000), y: z.number().int().min(-10000).max(20000) });
const StartupSchema = z.object({ enabled: z.boolean() });
const ExternalUrlSchema = z.string().url().refine((u) => ['https:', 'http:'].includes(new URL(u).protocol));

function getServerPath(): string {
  return isDev ? path.resolve(__dirname, 'server.cjs') : path.join(process.resourcesPath, 'app.asar', 'dist-electron', 'server.cjs');
}

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 20000;
  let lastError = 'unknown error';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/api/health`);
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`NEXA server did not start: ${lastError}`);
}

async function startServer(): Promise<void> {
  const port = Number(process.env.NEXA_PORT ?? DEFAULT_PORT);
  const dataDir = app.getPath('userData');
  const distDir = path.join(app.getAppPath(), 'dist');
  const serverPath = getServerPath();
  if (!fs.existsSync(serverPath)) throw new Error(`Packaged NEXA server was not found at ${serverPath}`);
  serverUrl = `http://127.0.0.1:${port}`;
  serverProcess = fork(serverPath, [], {
    cwd: dataDir,
    env: { ...process.env, NODE_ENV: 'production', NEXA_HOST: '127.0.0.1', NEXA_PORT: String(port), NEXA_DATA_DIR: dataDir, NEXA_DIST_DIR: distDir },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  serverProcess.stdout?.on('data', (chunk) => console.log(`[server] ${String(chunk).trim()}`));
  serverProcess.stderr?.on('data', (chunk) => console.error(`[server] ${String(chunk).trim()}`));
  serverProcess.once('exit', (code) => {
    if (code !== 0 && !isQuitting) console.error(`NEXA server exited with code ${code ?? 'unknown'}`);
    serverProcess = null;
  });
  await waitForServer(serverUrl);
}

function createMainWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1280, width), height: Math.min(820, height), minWidth: 480, minHeight: 560,
    backgroundColor: '#020617', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  void mainWindow.loadURL(serverUrl);
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    const validated = ExternalUrlSchema.safeParse(url);
    if (validated.success) void shell.openExternal(validated.data);
    return { action: 'deny' };
  });
  mainWindow.on('closed', () => { mainWindow = null; });
}

function registerIpcHandlers(): void {
  ipcMain.on('nexa:get-runtime-sync', (event) => {
    event.returnValue = { isElectron: true, serverUrl };
  });
  ipcMain.handle('nexa:get-runtime', () => ({ isElectron: true, serverUrl }));
  ipcMain.handle('nexa:set-window-position', (_event, payload) => {
    const parsed = PositionSchema.safeParse(payload);
    if (!parsed.success || !mainWindow) return { ok: false };
    mainWindow.setPosition(parsed.data.x, parsed.data.y);
    return { ok: true, x: parsed.data.x, y: parsed.data.y };
  });
  ipcMain.handle('nexa:set-always-on-top', (_event, enabled: unknown) => {
    if (typeof enabled !== 'boolean' || !mainWindow) return { ok: false };
    mainWindow.setAlwaysOnTop(enabled, 'floating');
    return { ok: true };
  });
  ipcMain.handle('nexa:set-startup', (_event, payload) => {
    const parsed = StartupSchema.safeParse(payload);
    if (!parsed.success) return { ok: false };
    app.setLoginItemSettings({ openAtLogin: parsed.data.enabled });
    return { ok: true, openAtLogin: parsed.data.enabled };
  });
  ipcMain.handle('nexa:show-notification', (_event, payload: unknown) => {
    const data = payload as { title?: unknown; body?: unknown };
    const title = typeof data?.title === 'string' ? data.title.slice(0, 120) : 'NEXA';
    const body = typeof data?.body === 'string' ? data.body.slice(0, 300) : '';
    if (Notification.isSupported()) new Notification({ title, body }).show();
    return { ok: true };
  });
  ipcMain.handle('nexa:encrypt-credential', (_event, raw: unknown) => {
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 512) return { ok: false, value: null };
    return { ok: true, value: encryptSecret(raw) };
  });
  ipcMain.handle('nexa:decrypt-credential', (_event, cipher: unknown) => {
    if (typeof cipher !== 'string' || cipher.length === 0) return { ok: false, value: null };
    return { ok: true, value: decryptSecret(cipher) };
  });
  ipcMain.handle('nexa:exit-app', () => { app.quit(); return { ok: true }; });
}

function setupTray(): void {
  const iconPath = path.join(app.getAppPath(), 'build', 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  tray = new Tray(iconPath);
  tray.setToolTip('NEXA AI Desktop Companion');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open NEXA', click: () => mainWindow?.show() },
    { label: 'Hide NEXA', click: () => mainWindow?.hide() },
    { type: 'separator' },
    { label: 'Exit', click: () => app.quit() },
  ]));
}

app.whenReady().then(async () => {
  try {
    registerIpcHandlers();
    await startServer();
    createMainWindow();
    setupTray();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
      else mainWindow?.show();
    });
  } catch (error) {
    console.error('Failed to start NEXA:', error);
    app.quit();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
  tray?.destroy();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
