declare module 'electron' {
  export interface Rectangle {
    x: number;
    y: number;
    width: number;
    height: number;
  }

  export interface Display {
    id: number;
    workArea: Rectangle;
    bounds: Rectangle;
    scaleFactor: number;
  }

  export interface BrowserWindowConstructorOptions {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
    transparent?: boolean;
    frame?: boolean;
    alwaysOnTop?: boolean;
    skipTaskbar?: boolean;
    resizable?: boolean;
    hasShadow?: boolean;
    show?: boolean;
    title?: string;
    webPreferences?: {
      preload?: string;
      contextIsolation?: boolean;
      nodeIntegration?: boolean;
      sandbox?: boolean;
      webSecurity?: boolean;
    };
  }

  export class BrowserWindow {
    constructor(options?: BrowserWindowConstructorOptions);
    loadURL(url: string): Promise<void>;
    loadFile(filePath: string): Promise<void>;
    setPosition(x: number, y: number, animate?: boolean): void;
    getPosition(): [number, number];
    setSize(width: number, height: number, animate?: boolean): void;
    getBounds(): Rectangle;
    setAlwaysOnTop(flag: boolean, level?: string): void;
    show(): void;
    hide(): void;
    focus(): void;
    close(): void;
    isDestroyed(): boolean;
    on(event: string, listener: (...args: unknown[]) => void): this;
    webContents: {
      send(channel: string, ...args: unknown[]): void;
      setWindowOpenHandler(handler: (details: { url: string }) => { action: 'deny' | 'allow' }): void;
    };
  }

  export const app: {
    whenReady(): Promise<void>;
    getPath(name: 'userData' | 'logs' | 'temp'): string;
    setLoginItemSettings(settings: { openAtLogin: boolean; path?: string }): void;
    getLoginItemSettings(): { openAtLogin: boolean };
    quit(): void;
    on(event: string, listener: (...args: unknown[]) => void): void;
  };

  export const ipcMain: {
    handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
  };

  export const ipcRenderer: {
    invoke(channel: string, ...args: unknown[]): Promise<unknown>;
    on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
    removeListener(channel: string, listener: (...args: unknown[]) => void): void;
  };

  export const contextBridge: {
    exposeInMainWorld(apiKey: string, api: Record<string, unknown>): void;
  };

  export const screen: {
    getAllDisplays(): Display[];
    getDisplayMatching(rect: Rectangle): Display;
    getPrimaryDisplay(): Display;
  };

  export const safeStorage: {
    isEncryptionAvailable(): boolean;
    encryptString(plainText: string): Buffer;
    decryptString(encrypted: Buffer): string;
  };

  export const shell: {
    openExternal(url: string): Promise<void>;
  };

  export class Tray {
    constructor(imagePath: string);
    setToolTip(tip: string): void;
    setContextMenu(menu: Menu): void;
    on(event: string, listener: () => void): void;
  }

  export class Menu {
    static buildFromTemplate(template: Array<Record<string, unknown>>): Menu;
  }

  export class Notification {
    constructor(options: { title: string; body: string });
    show(): void;
    on(event: string, listener: () => void): void;
  }
}
