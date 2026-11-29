import { useEffect, useState } from 'react';
import { Activity, MessageSquare, Settings, Sparkles } from 'lucide-react';
import { ChatWindow } from './components/ChatWindow';
import { FloatingCompanion } from './components/FloatingCompanion';
import { NotificationToast } from './components/NotificationToast';
import { ProblemDetailsWindow } from './components/ProblemDetailsWindow';
import { SettingsWindow } from './components/SettingsWindow';
import { SetupWizard } from './components/SetupWizard';
import { getCopy } from './shared/i18n';
import type { SimulatedScenario } from './shared/schemas';
import { useNexaStore } from './store/useNexaStore';
import wallpaperUrl from './assets/images/desktop_backdrop_dark_1795942359086.jpg';

export default function App() {
  const initialized = useNexaStore((s) => s.initialized);
  const loading = useNexaStore((s) => s.loading);
  const settings = useNexaStore((s) => s.settings);
  const chatOpen = useNexaStore((s) => s.chatOpen);
  const bootstrap = useNexaStore((s) => s.bootstrap);
  const updateSettings = useNexaStore((s) => s.updateSettings);
  const setChatOpen = useNexaStore((s) => s.setChatOpen);
  const setSettingsOpen = useNexaStore((s) => s.setSettingsOpen);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);
  const openProblemDetails = useNexaStore((s) => s.openProblemDetails);
  const error = useNexaStore((s) => s.error);
  const operationError = useNexaStore((s) => s.operationError);
  const clearOperationError = useNexaStore((s) => s.clearOperationError);

  const [checkingSystem, setCheckingSystem] = useState(false);
  const isCompanionWindow = window.nexaDesktop?.isCompanionWindow === true;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    bootstrap(autostart);
  }, [bootstrap]);

  useEffect(() => {
    if (!initialized || !window.nexaDesktop?.isElectron) return;
    void window.nexaDesktop.setCompanionVisible(settings.showFloatingCharacter);
  }, [initialized, settings.showFloatingCharacter]);

  useEffect(() => {
    if (!window.nexaDesktop?.isCompanionWindow) return;
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.background = '';
      document.body.style.background = '';
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (!initialized || isCompanionWindow || !window.nexaDesktop?.isElectron) return;
    const removeListener = window.nexaDesktop.onMainAction((action) => {
      if (action === 'chat') setChatOpen(true);
      if (action === 'settings') setSettingsOpen(true);
      if (action === 'check') void handleCheckComputer();
    });
    void window.nexaDesktop.notifyRendererReady();
    return removeListener;
  }, [initialized, isCompanionWindow, setChatOpen, setSettingsOpen]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = settings.language;
  }, [settings.theme, settings.language]);

  if (loading) {
    return (
      <main className="min-h-screen w-full flex items-center justify-center bg-slate-950 text-slate-200 text-sm">
        <span>Loading NEXA...</span>
      </main>
    );
  }

  if (error) {
    const retry = () => void bootstrap(false);
    return (
      <main className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-200 text-sm p-6 text-center">
        <h1 className="text-lg font-semibold">Unable to start NEXA</h1>
        <p className="max-w-md text-slate-400">{error}</p>
        <button type="button" onClick={retry} className="rounded-lg bg-sky-600 px-4 py-2 text-white hover:bg-sky-500">Retry</button>
      </main>
    );
  }

  if (!initialized) return null;

  if (isCompanionWindow) {
    return (
      <main className="flex h-screen w-screen items-center justify-center overflow-visible bg-transparent">
        <FloatingCompanion />
      </main>
    );
  }

  const t = getCopy(settings.language);
  const isRtl = settings.language === 'ar';

  const handleCheckComputer = async (scenario?: SimulatedScenario) => {
    setCheckingSystem(true);
    try {
      const success = await runSystemCheck(scenario);
      if (success && !scenario) {
        openProblemDetails();
      }
    } finally {
      setCheckingSystem(false);
    }
  };

  return (
    <main
      dir={isRtl ? 'rtl' : 'ltr'}
      data-theme={settings.theme}
      className="relative min-h-screen w-full overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Desktop backdrop */}
      {settings.theme === 'dark' ? (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-cover bg-center opacity-75 pointer-events-none"
          style={{ backgroundImage: `url(${wallpaperUrl})` }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200 pointer-events-none"
        />
      )}

      {/* Core Experiences */}
      {operationError && (
        <div role="alert" className="fixed top-4 left-1/2 z-[100] flex max-w-lg -translate-x-1/2 items-center gap-3 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm text-red-800 shadow-xl dark:border-red-900 dark:bg-slate-900 dark:text-red-200">
          <span>{operationError}</span>
          <button type="button" onClick={clearOperationError} className="shrink-0 rounded-lg px-2 py-1 hover:bg-red-50 dark:hover:bg-red-950">×</button>
        </div>
      )}
      <NotificationToast />
      {!window.nexaDesktop?.isElectron && <FloatingCompanion />}
      <ChatWindow />
      <ProblemDetailsWindow />
      <SettingsWindow />
      <SetupWizard />

      {/* Compact Windows Tray / Taskbar Launcher */}
      <nav
        aria-label="Desktop tray actions"
        className="fixed bottom-3 inset-x-0 z-30 flex justify-center px-3 pointer-events-none"
      >
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-white/90 dark:bg-slate-900/90 shadow-lg text-xs">
          {!settings.showFloatingCharacter && (
            <button
              type="button"
              onClick={() => updateSettings({ showFloatingCharacter: true })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.desktop.restoreCharacter}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!settings.showFloatingCharacter) {
                updateSettings({ showFloatingCharacter: true });
              }
              setChatOpen(!chatOpen);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-sky-500" />
            <span>{t.desktop.openChatBtn}</span>
          </button>

          <button
            type="button"
            disabled={checkingSystem}
            onClick={() => void handleCheckComputer()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5 text-emerald-500" />
            <span>{t.desktop.checkHealthBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400" />
            <span>{t.desktop.settingsBtn}</span>
          </button>

          <label className="sr-only" htmlFor="sim-scenario-select">
            {t.desktop.testScenarioLabel}
          </label>
          <select
            id="sim-scenario-select"
            aria-label={t.desktop.testScenarioLabel}
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value as SimulatedScenario | '';
              if (!val) return;
              void handleCheckComputer(val);
              e.target.value = '';
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-slate-600 dark:text-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="" disabled>
              {t.desktop.testScenarioLabel}
            </option>
            <option value="high_ram">Simulate: High RAM</option>
            <option value="high_cpu">Simulate: High CPU</option>
            <option value="low_disk">Simulate: Low Disk</option>
            <option value="network_offline">Simulate: Network Offline</option>
            <option value="system_errors">Simulate: System Errors</option>
            <option value="healthy">Simulate: Healthy System</option>
          </select>
        </div>
      </nav>
    </main>
  );
}
