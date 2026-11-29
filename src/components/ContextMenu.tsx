import { useEffect, useRef } from 'react';
import { Activity, EyeOff, MessageSquare, Power, Settings } from 'lucide-react';
import type { Language } from '../shared/schemas';
import { getCopy } from '../shared/i18n';

interface ContextMenuProps {
  x: number;
  y: number;
  language: Language;
  onClose: () => void;
  onOpenAssistant: () => void;
  onCheckComputer: () => void;
  onOpenSettings: () => void;
  onHideAssistant: () => void;
  onExit: () => void;
}

export function ContextMenu({
  x,
  y,
  language,
  onClose,
  onOpenAssistant,
  onCheckComputer,
  onOpenSettings,
  onHideAssistant,
  onExit,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const t = getCopy(language).contextMenu;

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const clampedX = Math.min(x, window.innerWidth - 210);
  const clampedY = Math.min(y, window.innerHeight - 230);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="NEXA companion menu"
      style={{ left: Math.max(12, clampedX), top: Math.max(12, clampedY) }}
      className="fixed z-50 w-48 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-2xl p-1.5 text-sm text-slate-800 dark:text-slate-100"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenAssistant();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <MessageSquare className="w-4 h-4 text-sky-500 shrink-0" />
        <span className="whitespace-nowrap">{t.openAssistant}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onCheckComputer();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <Activity className="w-4 h-4 text-emerald-500 shrink-0" />
        <span className="whitespace-nowrap">{t.checkComputer}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenSettings();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <Settings className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="whitespace-nowrap">{t.settings}</span>
      </button>
      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onHideAssistant();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <EyeOff className="w-4 h-4 text-slate-400 shrink-0" />
        <span className="whitespace-nowrap">{t.hideAssistant}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onExit();
          onClose();
        }}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-start text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
      >
        <Power className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">{t.exit}</span>
      </button>
    </div>
  );
}
