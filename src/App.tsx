import { useEffect, useState } from "react";
import { CommandCenter } from "./components/CommandCenter";
import { ChatWindow } from "./components/ChatWindow";
import { FloatingCompanion } from "./components/FloatingCompanion";
import { NotificationToast } from "./components/NotificationToast";
import { ProblemDetailsWindow } from "./components/ProblemDetailsWindow";
import { SettingsWindow } from "./components/SettingsWindow";
import { SetupWizard } from "./components/SetupWizard";
import type { SimulatedScenario } from "./shared/schemas";
import { useNexaStore } from "./store/useNexaStore";

export default function App() {
  const initialized = useNexaStore((s) => s.initialized);
  const loading = useNexaStore((s) => s.loading);
  const settings = useNexaStore((s) => s.settings);
  const bootstrap = useNexaStore((s) => s.bootstrap);
  const setChatOpen = useNexaStore((s) => s.setChatOpen);
  const setSettingsOpen = useNexaStore((s) => s.setSettingsOpen);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);
  const openProblemDetails = useNexaStore((s) => s.openProblemDetails);
  const error = useNexaStore((s) => s.error);
  const operationError = useNexaStore((s) => s.operationError);
  const clearOperationError = useNexaStore((s) => s.clearOperationError);
  const [checkingSystem, setCheckingSystem] = useState(false);
  const isCompanionWindow = window.nexaDesktop?.isCompanionWindow === true;

  const handleCheckComputer = async (scenario?: SimulatedScenario) => {
    if (checkingSystem) return;
    setCheckingSystem(true);
    try {
      const success = await runSystemCheck(scenario);
      if (success && !scenario) {
        const current = useNexaStore.getState();
        const realIssue = current.openIssues.find(
          (issue) => issue.source === "real",
        );
        openProblemDetails(realIssue?.id ?? null);
        // A real check must never display an old simulated issue or snapshot.
        useNexaStore.setState({
          selectedIssueId: realIssue?.id ?? null,
          latestSnapshot: current.latestRealSnapshot,
        });
      }
    } finally {
      setCheckingSystem(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    void bootstrap(params.get("autostart") === "1");
  }, [bootstrap]);

  useEffect(() => {
    if (!initialized || !window.nexaDesktop?.isElectron) return;
    void window.nexaDesktop.setCompanionVisible(settings.showFloatingCharacter);
  }, [initialized, settings.showFloatingCharacter]);

  useEffect(() => {
    if (!window.nexaDesktop?.isCompanionWindow) return;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.background = "";
      document.body.style.background = "";
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    if (!initialized || isCompanionWindow || !window.nexaDesktop?.isElectron)
      return;
    const removeListener = window.nexaDesktop.onMainAction((action) => {
      if (action === "chat") setChatOpen(true);
      if (action === "settings") setSettingsOpen(true);
      if (action === "check") void handleCheckComputer();
    });
    void window.nexaDesktop.notifyRendererReady();
    return removeListener;
  }, [
    initialized,
    isCompanionWindow,
    setChatOpen,
    setSettingsOpen,
    checkingSystem,
  ]);

  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      settings.theme === "dark",
    );
    document.documentElement.dir = settings.language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = settings.language;
  }, [settings.theme, settings.language]);

  if (loading) {
    return (
      <main className="min-h-screen w-full flex items-center justify-center bg-slate-950 text-slate-200 text-sm">
        <span>
          {settings.language === "ar" ? "جارٍ تحميل NEXA…" : "Loading NEXA…"}
        </span>
      </main>
    );
  }
  if (error) {
    return (
      <main className="min-h-screen w-full flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-200 text-sm p-6 text-center">
        <h1 className="text-lg font-semibold">
          {settings.language === "ar"
            ? "تعذّر بدء NEXA"
            : "Unable to start NEXA"}
        </h1>
        <p className="max-w-md text-slate-400">{error}</p>
        <button
          type="button"
          onClick={() => void bootstrap(false)}
          className="rounded-lg bg-sky-600 px-4 py-2 text-white hover:bg-sky-500"
        >
          {settings.language === "ar" ? "إعادة المحاولة" : "Retry"}
        </button>
      </main>
    );
  }
  if (!initialized) return null;
  if (isCompanionWindow)
    return (
      <main className="flex h-screen w-screen items-center justify-center overflow-visible bg-transparent">
        <FloatingCompanion />
      </main>
    );

  return (
    <main
      dir={settings.language === "ar" ? "rtl" : "ltr"}
      data-theme={settings.theme}
    >
      <CommandCenter checking={checkingSystem} onCheck={handleCheckComputer} />
      {operationError && (
        <div
          role="alert"
          className="fixed top-4 left-1/2 z-[100] flex max-w-lg -translate-x-1/2 items-center gap-3 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm text-red-800 shadow-xl dark:border-red-900 dark:bg-slate-900 dark:text-red-200"
        >
          <span>{operationError}</span>
          <button
            type="button"
            aria-label={
              settings.language === "ar" ? "إغلاق الخطأ" : "Dismiss error"
            }
            onClick={clearOperationError}
            className="shrink-0 rounded-lg px-2 py-1 hover:bg-red-50 dark:hover:bg-red-950"
          >
            ×
          </button>
        </div>
      )}
      <NotificationToast />
      {!window.nexaDesktop?.isElectron && <FloatingCompanion />}
      <ChatWindow />
      <ProblemDetailsWindow />
      <SettingsWindow />
      <SetupWizard />
    </main>
  );
}
