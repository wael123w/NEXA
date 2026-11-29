declare module 'electron' {
  export const app: {
    isPackaged: boolean;
    whenReady: () => Promise<void>;
    on: (event: string, listener: (...args: unknown[]) => void) => void;
    quit: () => void;
    setLoginItemSettings: (settings: { openAtLogin: boolean }) => void;
  };
  export class BrowserWindow {
    static getAllWindows: () => BrowserWindow[];
    constructor(options: Record<string, unknown>);
    once: (event: string, listener: () => void) => void;
    on: (event: string, listener: () => void) => void;
    show: () => void;
    hide: () => void;
    loadURL: (url: string) => void;
    loadFile: (filePath: string) => void;
    setPosition: (x: number, y: number) => void;
    setAlwaysOnTop: (flag: boolean, level?: string) => void;
    webContents: {
      setWindowOpenHandler: (
        handler: (details: { url: string }) => { action: 'allow' | 'deny' },
      ) => void;
    };
  }
  export const ipcMain: {
    handle: (channel: string, listener: (event: unknown, ...args: any[]) => unknown) => void;
  };
  export const ipcRenderer: {
    invoke: (channel: string, ...args: unknown[]) => Promise<any>;
  };
  export const contextBridge: {
    exposeInMainWorld: (apiKey: string, api: unknown) => void;
  };
  export const screen: {
    getPrimaryDisplay: () => { workAreaSize: { width: number; height: number } };
  };
  export const shell: {
    openExternal: (url: string) => Promise<void>;
  };
  export const safeStorage: {
    isEncryptionAvailable: () => boolean;
    encryptString: (plainText: string) => Buffer;
    decryptString: (encrypted: Buffer) => string;
  };
  export class Notification {
    static isSupported: () => boolean;
    constructor(options: { title: string; body: string });
    show: () => void;
  }
  export class Tray {
    constructor(image: string);
    setToolTip: (toolTip: string) => void;
    setContextMenu: (menu: unknown) => void;
  }
  export const Menu: {
    buildFromTemplate: (template: Array<Record<string, unknown>>) => unknown;
  };
}
