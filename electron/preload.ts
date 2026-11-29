import { contextBridge, ipcRenderer } from 'electron';

export interface NexaDesktopBridge {
  isElectron: true;
  serverUrl: string;
  setWindowPosition: (x: number, y: number) => Promise<{ ok: boolean; x?: number; y?: number }>;
  moveWindow: (x: number, y: number, persist?: boolean) => Promise<{ ok: boolean; x?: number; y?: number }>;
  setAlwaysOnTop: (enabled: boolean) => Promise<{ ok: boolean }>;
  setStartup: (enabled: boolean) => Promise<{ ok: boolean; openAtLogin?: boolean }>;
  showNotification: (title: string, body: string) => Promise<{ ok: boolean }>;
  encryptCredential: (secret: string) => Promise<{ ok: boolean; value: string | null }>;
  decryptCredential: (cipher: string) => Promise<{ ok: boolean; value: string | null }>;
  exitApp: () => Promise<{ ok: boolean }>;
  quit: () => Promise<{ ok: boolean }>;
}

const runtime = ipcRenderer.sendSync('nexa:get-runtime-sync') as { serverUrl?: string };
const bridge: NexaDesktopBridge = {
  isElectron: true,
  serverUrl: runtime.serverUrl ?? '',
  setWindowPosition: (x, y) => ipcRenderer.invoke('nexa:set-window-position', { x, y }),
  moveWindow: (x, y) => ipcRenderer.invoke('nexa:set-window-position', { x, y }),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('nexa:set-always-on-top', enabled),
  setStartup: (enabled) => ipcRenderer.invoke('nexa:set-startup', { enabled }),
  showNotification: (title, body) => ipcRenderer.invoke('nexa:show-notification', { title, body }),
  encryptCredential: (secret) => ipcRenderer.invoke('nexa:encrypt-credential', secret),
  decryptCredential: (cipher) => ipcRenderer.invoke('nexa:decrypt-credential', cipher),
  exitApp: () => ipcRenderer.invoke('nexa:exit-app'),
  quit: () => ipcRenderer.invoke('nexa:exit-app'),
};
contextBridge.exposeInMainWorld('nexaDesktop', bridge);
