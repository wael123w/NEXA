import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  EyeOff,
  MessageSquare,
  Power,
  Settings,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { getCopy } from '../shared/i18n';
import { useNexaStore } from '../store/useNexaStore';
import { Companion3D } from './Companion3D';

declare global {
  interface Window {
    nexaDesktop?: {
        isElectron: true;
        isCompanionWindow: boolean;
        moveWindow(x: number, y: number, persist?: boolean): Promise<{ ok: boolean; x?: number; y?: number }>;
        setCompanionVisible(visible: boolean): Promise<{ ok: boolean }>;
        setStartup(enabled: boolean): Promise<{ ok: boolean; openAtLogin?: boolean }>;
        getGeminiCredentialStatus(): Promise<{ configured: boolean }>;
        saveGeminiCredential(secret: string): Promise<{ ok: boolean; configured?: boolean; error?: string }>;
        getCodeCraftCredentialStatus(): Promise<{ configured: boolean }>;
        saveCodeCraftCredential(secret: string): Promise<{ ok: boolean; configured?: boolean; error?: string }>;
        onMainAction(callback: (action: string) => void): () => void;
        requestMainAction(action: 'chat' | 'settings' | 'check'): Promise<{ ok: boolean }>;
        notifyRendererReady(): Promise<{ ok: boolean }>;
        quit(): Promise<{ ok: boolean }>;
    };
  }
}

export function FloatingCompanion() {
  const settings = useNexaStore((s) => s.settings);
  const avatars = useNexaStore((s) => s.avatars);
  const companionState = useNexaStore((s) => s.companionState);
  const chatOpen = useNexaStore((s) => s.chatOpen);
  const setChatOpen = useNexaStore((s) => s.setChatOpen);
  const setSettingsOpen = useNexaStore((s) => s.setSettingsOpen);
  const updateSettings = useNexaStore((s) => s.updateSettings);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);
  const isDesktopCompanion = window.nexaDesktop?.isCompanionWindow === true;

  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';

  const activeAvatar =
    avatars.find((a) => a.id === settings.selectedAvatarId) ?? avatars[0];

  const [imgFailed, setImgFailed] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number }>({
    x: isDesktopCompanion ? 0 : settings.posX,
    y: isDesktopCompanion ? 0 : settings.posY,
  });

  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: isDesktopCompanion ? 0 : settings.posX,
    originY: isDesktopCompanion ? 0 : settings.posY,
    moved: false,
  });

  useEffect(() => {
    setImgFailed(false);
  }, [activeAvatar?.imageUrl]);

  useEffect(() => {
    if (isDesktopCompanion) return;
    const clampX = Math.max(
      16,
      Math.min(settings.posX, (typeof window !== 'undefined' ? window.innerWidth : 1280) - settings.characterSize - 16),
    );
    const clampY = Math.max(
      16,
      Math.min(settings.posY, (typeof window !== 'undefined' ? window.innerHeight : 800) - settings.characterSize - 24),
    );
    setDragPos({ x: clampX, y: clampY });
  }, [settings.posX, settings.posY, settings.characterSize, isDesktopCompanion]);

  useEffect(() => {
    if (!contextMenu) return;
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [contextMenu]);

  if (!settings.showFloatingCharacter) {
    return null;
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: dragPos.x,
      originY: dragPos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      draggingRef.current.moved = true;
    }

    if (draggingRef.current.moved && isDesktopCompanion) {
      void window.nexaDesktop?.moveWindow(Math.round(e.screenX - e.clientX), Math.round(e.screenY - e.clientY), false);
      return;
    }

    if (draggingRef.current.moved) {
      const maxX = Math.max(16, window.innerWidth - settings.characterSize - 16);
      const maxY = Math.max(16, window.innerHeight - settings.characterSize - 24);
      const nextX = Math.round(Math.min(Math.max(16, draggingRef.current.originX + dx), maxX));
      const nextY = Math.round(Math.min(Math.max(16, draggingRef.current.originY + dy), maxY));
      setDragPos({ x: nextX, y: nextY });

      if (window.nexaDesktop?.isElectron) {
        void window.nexaDesktop.moveWindow(e.screenX - settings.characterSize / 2, e.screenY - settings.characterSize / 2, false);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current.active) return;
    draggingRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }

    if (draggingRef.current.moved) {
      if (window.nexaDesktop?.isElectron) {
        const x = isDesktopCompanion ? Math.round(e.screenX - e.clientX) : dragPos.x;
        const y = isDesktopCompanion ? Math.round(e.screenY - e.clientY) : dragPos.y;
        void window.nexaDesktop.moveWindow(x, y, true);
      }
      if (!isDesktopCompanion) void updateSettings({ posX: dragPos.x, posY: dragPos.y });
    } else {
      if (isDesktopCompanion) void window.nexaDesktop?.requestMainAction('chat');
      else setChatOpen(!chatOpen);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isDesktopCompanion) {
      void window.nexaDesktop?.requestMainAction('settings');
      return;
    }
    const menuWidth = 200;
    const menuHeight = 220;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({ x, y });
  };

  const ringClass =
    companionState === 'warning'
      ? 'ring-2 ring-amber-400/80'
      : companionState === 'error'
        ? 'ring-2 ring-red-500/80'
        : companionState === 'thinking'
          ? 'ring-2 ring-sky-400/80'
          : companionState === 'speaking' || companionState === 'happy'
            ? 'ring-2 ring-emerald-400/75'
            : 'ring-1 ring-white/20';

  return (
    <>
      <div
        data-testid="floating-companion-wrapper"
        data-pos-x={dragPos.x}
        data-pos-y={dragPos.y}
        style={{
          transform: isDesktopCompanion ? 'none' : `translate3d(${dragPos.x}px, ${dragPos.y}px, 0)`,
          opacity: settings.characterOpacity,
        }}
        className="fixed top-0 left-0 z-40 select-none"
      >
        <div
          className={`flex flex-col items-center gap-2 ${
            settings.animationsEnabled ? 'animate-nexa-float' : ''
          }`}
        >
          <button
            type="button"
            aria-label={`${settings.characterName} - ${copy.states[companionState]}`}
            data-testid="floating-companion-button"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onContextMenu={handleContextMenu}
            style={{ width: settings.characterSize, height: settings.characterSize }}
            className={`group relative flex items-center justify-center rounded-full bg-slate-900/95 shadow-2xl transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-grab active:cursor-grabbing overflow-hidden ${ringClass}`}
          >
            {settings.avatarMode === '3d' ? (
              <Companion3D
                state={companionState}
                size={settings.characterSize}
                accentColor={activeAvatar?.accentColor ?? '#38bdf8'}
                animationsEnabled={settings.animationsEnabled}
              />
            ) : activeAvatar && !imgFailed ? (
              <img
                src={activeAvatar.imageUrl}
                alt={settings.characterName}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setImgFailed(true)}
                className={`h-full w-full object-cover pointer-events-none ${
                  settings.animationsEnabled && companionState === 'speaking'
                    ? 'animate-nexa-breathe'
                    : ''
                }`}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-slate-800 text-slate-100 font-semibold text-lg">
                {settings.characterName.slice(0, 2).toUpperCase()}
              </div>
            )}
          </button>

          <div
            className="flex items-center gap-1.5 rounded-lg bg-slate-950/85 dark:bg-slate-950/85 border border-white/10 px-2.5 py-1 text-xs font-medium text-slate-100 shadow-lg pointer-events-none"
            dir={isRtl ? 'rtl' : 'ltr'}
          >
            {companionState === 'warning' && <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
            {companionState === 'error' && <ShieldAlert className="h-3.5 w-3.5 text-red-400 shrink-0" />}
            {companionState === 'happy' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
            <span className="whitespace-nowrap">{settings.characterName}</span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-slate-300 whitespace-nowrap">{copy.states[companionState]}</span>
          </div>
        </div>
      </div>

      {contextMenu && (
        <div
          role="menu"
          dir={isRtl ? 'rtl' : 'ltr'}
          data-testid="companion-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-52 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-1.5 shadow-2xl text-sm text-slate-900 dark:text-slate-100"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              setChatOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <MessageSquare className="h-4 w-4 text-sky-500 shrink-0" />
            <span>{copy.contextMenu.openAssistant}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              if (isDesktopCompanion) void window.nexaDesktop?.requestMainAction('check');
              else void runSystemCheck();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Stethoscope className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>{copy.contextMenu.checkComputer}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              if (isDesktopCompanion) void window.nexaDesktop?.requestMainAction('settings');
              else setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Settings className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{copy.contextMenu.settings}</span>
          </button>
          <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              setChatOpen(false);
              void updateSettings({ showFloatingCharacter: false });
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <EyeOff className="h-4 w-4 text-slate-400 shrink-0" />
            <span>{copy.contextMenu.hideAssistant}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              if (window.nexaDesktop?.isElectron) {
                void window.nexaDesktop.quit();
              } else {
                setChatOpen(false);
                setSettingsOpen(false);
                void updateSettings({ showFloatingCharacter: false });
              }
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <Power className="h-4 w-4 shrink-0" />
            <span>{copy.contextMenu.exit}</span>
          </button>
        </div>
      )}
    </>
  );
}
