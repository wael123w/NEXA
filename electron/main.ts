import { app, BrowserWindow, ipcMain, Menu, Notification, screen, shell, Tray } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import { fork, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { decryptSecret, encryptSecret } from './credentialStore';

const isDev = process.env.NODE_ENV !== 'production';
const DEFAULT_PORT = 3000;
const COMPANION_WIDTH = 240;
const COMPANION_HEIGHT = 250;
let mainWindow: BrowserWindow | null = null;
let companionWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let serverProcess: ChildProcess | null = null;
let serverUrl = '';
let isQuitting = false;
let serverExited = false;
let mainWindowLoaded = false;
let mainRendererReady = false;
const pendingMainActions: string[] = [];

const PositionSchema = z.object({ x: z.number().int().min(-10000).max(20000), y: z.number().int().min(-10000).max(20000), persist: z.boolean().optional() });
const StartupSchema = z.object({ enabled: z.boolean() });
const ExternalUrlSchema = z.string().url().refine((u) => ['https:', 'http:'].includes(new URL(u).protocol));
const CredentialSchema = z.string().max(512);

type IpcEvent = IpcMainEvent | IpcMainInvokeEvent;

function getServerPath(): string {
  return isDev ? path.resolve(__dirname, 'server.cjs') : path.join(process.resourcesPath, 'app.asar', 'dist-electron', 'server.cjs');
}

function isTrustedSender(event: IpcEvent): boolean {
  try {
    const senderUrl = new URL(event.senderFrame?.url ?? '');
    const appUrl = new URL(serverUrl);
    return event.senderFrame?.parent === null && senderUrl.origin === appUrl.origin;
  } catch {
    return false;
  }
}

function getCredentialPath(): string {
  return path.join(app.getPath('userData'), 'credentials', 'gemini.enc');
}

function getCodeCraftCredentialPath(): string {
  return path.join(app.getPath('userData'), 'credentials', 'codecraft.enc');
}

function getStoredGeminiKey(): string | undefined {
  const file = getCredentialPath();
  if (!fs.existsSync(file)) return process.env.GEMINI_API_KEY;
  try {
    return decryptSecret(fs.readFileSync(file, 'utf8').trim());
  } catch (error) {
    console.error('Could not decrypt the saved Gemini credential:', error);
    return undefined;
  }
}

function getStoredCodeCraftKey(): string | undefined {
  const file = getCodeCraftCredentialPath();
  if (!fs.existsSync(file)) return process.env.CODECRAFT_API_KEY;
  try {
    return decryptSecret(fs.readFileSync(file, 'utf8').trim());
  } catch (error) {
    console.error('Could not decrypt the saved CodeCraft credential:', error);
    return undefined;
  }
}

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 20000;
  let lastError = 'unknown error';
  while (Date.now() < deadline) {
    if (!serverProcess || serverExited) throw new Error(`NEXA server exited before becoming ready: ${lastError}`);
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok && serverProcess && !serverExited) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`NEXA server did not start: ${lastError}`);
}

async function startServer(): Promise<void> {
  const configuredPort = Number(process.env.NEXA_PORT ?? DEFAULT_PORT);
  const port = Number.isInteger(configuredPort) && configuredPort >= 1024 && configuredPort <= 65535 ? configuredPort : DEFAULT_PORT;
  const dataDir = app.getPath('userData');
  const distDir = path.join(app.getAppPath(), 'dist');
  const serverPath = getServerPath();
  if (!fs.existsSync(serverPath)) throw new Error(`Packaged NEXA server was not found at ${serverPath}`);
  serverExited = false;
  serverUrl = `http://127.0.0.1:${port}`;
  const savedKey = getStoredGeminiKey();
  const savedCodeCraftKey = getStoredCodeCraftKey();
  serverProcess = fork(serverPath, [], {
    cwd: dataDir,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NEXA_HOST: '127.0.0.1',
      NEXA_PORT: String(port),
      NEXA_DATA_DIR: dataDir,
      NEXA_DIST_DIR: distDir,
      ...(savedKey ? { GEMINI_API_KEY: savedKey } : {}),
      ...(savedCodeCraftKey ? { CODECRAFT_API_KEY: savedCodeCraftKey } : {}),
    },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  serverProcess.stdout?.on('data', (chunk) => console.log(`[server] ${String(chunk).trim()}`));
  serverProcess.stderr?.on('data', (chunk) => console.error(`[server] ${String(chunk).trim()}`));
  serverProcess.once('exit', (code) => {
    serverExited = true;
    if (code !== 0 && !isQuitting) console.error(`NEXA server exited with code ${code ?? 'unknown'}`);
    serverProcess = null;
  });
  await waitForServer(serverUrl);
}

function loadTrustedAppUrl(window: BrowserWindow, companion = false): void {
  const url = companion ? `${serverUrl}/?window=companion` : serverUrl;
  void window.loadURL(url);
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    const validated = ExternalUrlSchema.safeParse(target);
    if (validated.success) void shell.openExternal(validated.data);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, target) => {
    try {
      if (new URL(target).origin !== new URL(serverUrl).origin) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });
}

function createMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    return;
  }
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1280, width), height: Math.min(820, height), minWidth: 480, minHeight: 560,
    backgroundColor: '#020617', autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.webContents.once('did-finish-load', () => { mainWindowLoaded = true; });
  loadTrustedAppUrl(mainWindow);
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; mainWindowLoaded = false; mainRendererReady = false; });
}

function readCompanionPosition(): { x: number; y: number } {
  const posFile = path.join(app.getPath('userData'), 'companion-position.json');
  try {
    const parsed = PositionSchema.safeParse(JSON.parse(fs.readFileSync(posFile, 'utf8')));
    if (parsed.success) return parsed.data;
  } catch { /* use a display-relative default */ }
  const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
  return { x: x + Math.max(0, width - COMPANION_WIDTH - 28), y: y + Math.max(0, height - COMPANION_HEIGHT - 40) };
}

function persistCompanionPosition(position: { x: number; y: number }): void {
  const file = path.join(app.getPath('userData'), 'companion-position.json');
  const tmp = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(position), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function createCompanionWindow(): void {
  if (companionWindow && !companionWindow.isDestroyed()) return;
  const position = readCompanionPosition();
  companionWindow = new BrowserWindow({
    x: position.x, y: position.y, width: COMPANION_WIDTH, height: COMPANION_HEIGHT,
    transparent: true, frame: false, alwaysOnTop: true, skipTaskbar: true, resizable: false,
    hasShadow: false, show: false, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  });
  companionWindow.setAlwaysOnTop(true, 'floating');
  companionWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  loadTrustedAppUrl(companionWindow, true);
  companionWindow.on('closed', () => { companionWindow = null; });
}

function registerIpcHandlers(): void {
  ipcMain.on('nexa:get-runtime-sync', (event) => {
    if (!isTrustedSender(event)) return;
    event.returnValue = { isElectron: true, serverUrl, isCompanionWindow: new URL(event.senderFrame?.url ?? serverUrl).searchParams.get('window') === 'companion' };
  });
  ipcMain.handle('nexa:get-runtime', (event) => {
    if (!isTrustedSender(event)) return { isElectron: false };
    return { isElectron: true, serverUrl, isCompanionWindow: new URL(event.senderFrame?.url ?? serverUrl).searchParams.get('window') === 'companion' };
  });
  ipcMain.handle('nexa:set-window-position', (event, payload) => {
    if (!isTrustedSender(event)) return { ok: false };
    const parsed = PositionSchema.safeParse(payload);
    if (!parsed.success || !companionWindow) return { ok: false };
    companionWindow.setPosition(parsed.data.x, parsed.data.y);
    if (parsed.data.persist !== false) persistCompanionPosition(parsed.data);
    return { ok: true, ...parsed.data };
  });
  ipcMain.handle('nexa:set-companion-visible', (event, visible: unknown) => {
    if (!isTrustedSender(event) || typeof visible !== 'boolean' || !companionWindow) return { ok: false };
    if (visible) companionWindow.showInactive();
    else companionWindow.hide();
    return { ok: true };
  });
  ipcMain.handle('nexa:set-always-on-top', (event, enabled: unknown) => {
    if (!isTrustedSender(event) || typeof enabled !== 'boolean') return { ok: false };
    companionWindow?.setAlwaysOnTop(enabled, 'floating');
    return { ok: Boolean(companionWindow) };
  });
  ipcMain.handle('nexa:set-startup', (event, payload) => {
    if (!isTrustedSender(event)) return { ok: false };
    const parsed = StartupSchema.safeParse(payload);
    if (!parsed.success) return { ok: false };
    try {
      app.setLoginItemSettings({ openAtLogin: parsed.data.enabled });
      const actual = app.getLoginItemSettings().openAtLogin;
      return { ok: actual === parsed.data.enabled, openAtLogin: actual };
    } catch {
      return { ok: false, openAtLogin: app.getLoginItemSettings().openAtLogin };
    }
  });
  ipcMain.handle('nexa:show-notification', (event, payload: unknown) => {
    if (!isTrustedSender(event)) return { ok: false };
    const data = payload as { title?: unknown; body?: unknown };
    const title = typeof data?.title === 'string' ? data.title.slice(0, 120) : 'NEXA';
    const body = typeof data?.body === 'string' ? data.body.slice(0, 300) : '';
    if (Notification.isSupported()) new Notification({ title, body }).show();
    return { ok: true };
  });
  ipcMain.handle('nexa:gemini-credential-status', (event) => {
    if (!isTrustedSender(event)) return { configured: false };
    return { configured: Boolean(getStoredGeminiKey()) };
  });
  ipcMain.handle('nexa:save-gemini-credential', (event, raw: unknown) => {
    if (!isTrustedSender(event) || typeof raw !== 'string') return { ok: false, error: 'Invalid credential request.' };
    const parsed = CredentialSchema.safeParse(raw.trim());
    if (!parsed.success) return { ok: false, error: 'API key must be 512 characters or fewer.' };
    try {
      const file = getCredentialPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (!parsed.data) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
        delete process.env.GEMINI_API_KEY;
      } else {
        const encrypted = encryptSecret(parsed.data);
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, encrypted, { mode: 0o600 });
        fs.renameSync(tmp, file);
      }
      serverProcess?.send({ type: 'nexa:set-gemini-api-key', key: parsed.data });
      return { ok: true, configured: Boolean(parsed.data) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Could not store encrypted credential.' };
    }
  });
  ipcMain.handle('nexa:codecraft-credential-status', (event) => {
    if (!isTrustedSender(event)) return { configured: false };
    return { configured: Boolean(getStoredCodeCraftKey()) };
  });
  ipcMain.handle('nexa:save-codecraft-credential', (event, raw: unknown) => {
    if (!isTrustedSender(event) || typeof raw !== 'string') return { ok: false, error: 'Invalid credential request.' };
    const parsed = CredentialSchema.safeParse(raw.trim());
    if (!parsed.success) return { ok: false, error: 'API key must be 512 characters or fewer.' };
    try {
      const file = getCodeCraftCredentialPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      if (!parsed.data) {
        if (fs.existsSync(file)) fs.unlinkSync(file);
        delete process.env.CODECRAFT_API_KEY;
      } else {
        const encrypted = encryptSecret(parsed.data);
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, encrypted, { mode: 0o600 });
        fs.renameSync(tmp, file);
      }
      serverProcess?.send({ type: 'nexa:set-codecraft-api-key', key: parsed.data });
      return { ok: true, configured: Boolean(parsed.data) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Could not store encrypted credential.' };
    }
  });
  ipcMain.handle('nexa:request-main-action', (event, action: unknown) => {
    if (!isTrustedSender(event) || !['chat', 'settings', 'check'].includes(String(action))) return { ok: false };
    if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
    mainWindow?.show();
    mainWindow?.focus();
    if (mainWindowLoaded && mainRendererReady) mainWindow?.webContents.send('nexa:main-action', action);
    else pendingMainActions.push(String(action));
    return { ok: true };
  });
  ipcMain.handle('nexa:renderer-ready', (event) => {
    if (!isTrustedSender(event) || event.senderFrame?.url !== serverUrl) return { ok: false };
    mainRendererReady = true;
    if (event.sender === mainWindow?.webContents) {
      for (const action of pendingMainActions.splice(0)) mainWindow?.webContents.send('nexa:main-action', action);
    }
    return { ok: true };
  });
  ipcMain.handle('nexa:exit-app', (event) => {
    if (!isTrustedSender(event)) return { ok: false };
    app.quit();
    return { ok: true };
  });
}

function setupTray(): void {
  const iconPath = path.join(app.getAppPath(), 'build', 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  tray = new Tray(iconPath);
  tray.setToolTip('NEXA AI Desktop Companion');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open NEXA', click: () => { if (!mainWindow || mainWindow.isDestroyed()) createMainWindow(); else { mainWindow.show(); mainWindow.focus(); } } },
    { label: 'Hide NEXA', click: () => mainWindow?.hide() },
    { type: 'separator' },
    { label: 'Exit', click: () => app.quit() },
  ]));
  tray.on('double-click', () => { if (!mainWindow || mainWindow.isDestroyed()) createMainWindow(); else { mainWindow.show(); mainWindow.focus(); } });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
    else { mainWindow.show(); mainWindow.focus(); }
  });

  app.whenReady().then(async () => {
    try {
      const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
      if (portableDir) app.setPath('userData', path.join(portableDir, 'NEXA-data'));
      registerIpcHandlers();
      await startServer();
      createMainWindow();
      createCompanionWindow();
      setupTray();
      app.on('activate', () => {
        if (!mainWindow || mainWindow.isDestroyed()) createMainWindow();
        else { mainWindow.show(); mainWindow.focus(); }
      });
    } catch (error) {
      console.error('Failed to start NEXA:', error);
      app.quit();
    }
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
  tray?.destroy();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin' && !tray) app.quit(); });
