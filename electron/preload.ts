import { contextBridge, ipcRenderer } from 'electron';

export interface NexaDesktopBridge {
  setWindowPosition: (x: number, y: number) => Promise<{ ok: boolean }>;
  setAlwaysOnTop: (enabled: boolean) => Promise<{ ok: boolean }>;
  setStartup: (enabled: boolean) => Promise<{ ok: boolean }>;
  showNotification: (title: string, body: string) => Promise<{ ok: boolean }>;
  encryptCredential: (secret: string) => Promise<{ ok: boolean; value: string | null }>;
  decryptCredential: (cipher: string) => Promise<{ ok: boolean; value: string | null }>;
  exitApp: () => Promise<void>;
}

const bridge: NexaDesktopBridge = {
  setWindowPosition: (x, y) => ipcRenderer.invoke('nexa:set-window-position', { x, y }),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('nexa:set-always-on-top', enabled),
  setStartup: (enabled) => ipcRenderer.invoke('nexa:set-startup', { enabled }),
  showNotification: (title, body) => ipcRenderer.invoke('nexa:show-notification', { title, body }),
  encryptCredential: (secret) => ipcRenderer.invoke('nexa:encrypt-credential', secret),
  decryptCredential: (cipher) => ipcRenderer.invoke('nexa:decrypt-credential', cipher),
  exitApp: () => ipcRenderer.invoke('nexa:exit-app'),
};

contextBridge.exposeInMainWorld('nexaDesktop', bridge);
