import { contextBridge, ipcRenderer } from 'electron';

export interface NexaDesktopBridge {
  isElectron: true;
  isCompanionWindow: boolean;
  serverUrl: string;
  setWindowPosition: (x: number, y: number) => Promise<{ ok: boolean; x?: number; y?: number }>;
  moveWindow: (x: number, y: number, persist?: boolean) => Promise<{ ok: boolean; x?: number; y?: number }>;
  setCompanionVisible: (visible: boolean) => Promise<{ ok: boolean }>;
  setAlwaysOnTop: (enabled: boolean) => Promise<{ ok: boolean }>;
  setStartup: (enabled: boolean) => Promise<{ ok: boolean; openAtLogin?: boolean }>;
  showNotification: (title: string, body: string) => Promise<{ ok: boolean }>;
  getGeminiCredentialStatus: () => Promise<{ configured: boolean }>;
  saveGeminiCredential: (secret: string) => Promise<{ ok: boolean; configured?: boolean; error?: string }>;
  getCodeCraftCredentialStatus: () => Promise<{ configured: boolean }>;
  saveCodeCraftCredential: (secret: string) => Promise<{ ok: boolean; configured?: boolean; error?: string }>;
  requestMainAction: (action: 'chat' | 'settings' | 'check') => Promise<{ ok: boolean }>;
  notifyRendererReady: () => Promise<{ ok: boolean }>;
  onMainAction: (callback: (action: string) => void) => () => void;
  exitApp: () => Promise<{ ok: boolean }>;
  quit: () => Promise<{ ok: boolean }>;
}

const runtime = ipcRenderer.sendSync('nexa:get-runtime-sync') as { serverUrl?: string; isCompanionWindow?: boolean };
const bridge: NexaDesktopBridge = {
  isElectron: true,
  isCompanionWindow: runtime.isCompanionWindow === true,
  serverUrl: runtime.serverUrl ?? '',
  setWindowPosition: (x, y) => ipcRenderer.invoke('nexa:set-window-position', { x, y, persist: true }),
  moveWindow: (x, y, persist = true) => ipcRenderer.invoke('nexa:set-window-position', { x, y, persist }),
  setCompanionVisible: (visible) => ipcRenderer.invoke('nexa:set-companion-visible', visible),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('nexa:set-always-on-top', enabled),
  setStartup: (enabled) => ipcRenderer.invoke('nexa:set-startup', { enabled }),
  showNotification: (title, body) => ipcRenderer.invoke('nexa:show-notification', { title, body }),
  getGeminiCredentialStatus: () => ipcRenderer.invoke('nexa:gemini-credential-status'),
  saveGeminiCredential: (secret) => ipcRenderer.invoke('nexa:save-gemini-credential', secret),
  getCodeCraftCredentialStatus: () => ipcRenderer.invoke('nexa:codecraft-credential-status'),
  saveCodeCraftCredential: (secret) => ipcRenderer.invoke('nexa:save-codecraft-credential', secret),
  requestMainAction: (action) => ipcRenderer.invoke('nexa:request-main-action', action),
  notifyRendererReady: () => ipcRenderer.invoke('nexa:renderer-ready'),
  onMainAction: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => callback(action);
    ipcRenderer.on('nexa:main-action', listener);
    return () => ipcRenderer.removeListener('nexa:main-action', listener);
  },
  exitApp: () => ipcRenderer.invoke('nexa:exit-app'),
  quit: () => ipcRenderer.invoke('nexa:exit-app'),
};
contextBridge.exposeInMainWorld('nexaDesktop', bridge);
