import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { getCopy } from '../shared/i18n';
import type { AiMode, Language } from '../shared/schemas';
import { useNexaStore } from '../store/useNexaStore';

export function SetupWizard() {
  const settings = useNexaStore((s) => s.settings);
  const avatars = useNexaStore((s) => s.avatars);
  const connectionTest = useNexaStore((s) => s.connectionTest);
  const updateSettings = useNexaStore((s) => s.updateSettings);
  const testAiProvider = useNexaStore((s) => s.testAiProvider);

  const [step, setStep] = useState(0);

  if (settings.setupCompleted) {
    return null;
  }

  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';

  const handleFinish = async () => {
    await updateSettings({ setupCompleted: true, showFloatingCharacter: true });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={copy.wizard.title}
        data-testid="setup-wizard"
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <header className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {copy.wizard.title}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {copy.wizard.steps[step]} ({step + 1}/6)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleFinish()}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
          >
            {copy.wizard.skip}
          </button>
        </header>

        <div className="p-6 min-h-[250px] flex flex-col justify-between space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {copy.wizard.stepWelcomeDesc}
              </p>
              <div className="flex items-center gap-3 pt-2">
                {avatars[0] && (
                  <img
                    src={avatars[0].imageUrl}
                    alt="NEXA"
                    referrerPolicy="no-referrer"
                    className="h-16 w-16 rounded-full object-cover border border-slate-300 dark:border-slate-700"
                  />
                )}
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {copy.appName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.wizard.subtitle}
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {copy.wizard.stepLangDesc}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { id: 'en', label: 'English (LTR)' },
                    { id: 'ar', label: 'العربية (RTL)' },
                  ] as Array<{ id: Language; label: string }>
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() =>
                      void updateSettings({ language: lang.id, voiceLanguage: lang.id })
                    }
                    className={`rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${
                      settings.language === lang.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {copy.wizard.stepAiModeDesc}
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'automatic', label: copy.settings.ai.automatic },
                    { id: 'online', label: copy.settings.ai.online },
                    { id: 'local', label: copy.settings.ai.local },
                  ] as Array<{ id: AiMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      void updateSettings({
                        aiMode: m.id,
                        preferredProviderId: m.id === 'local' ? 'local-ollama' : 'gemini-cloud',
                      })
                    }
                    className={`rounded-xl border px-3 py-3 text-xs font-medium transition-colors ${
                      settings.aiMode === m.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {copy.wizard.stepProviderDesc}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={connectionTest.testing}
                  onClick={() => void testAiProvider()}
                  className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {connectionTest.testing
                    ? copy.settings.ai.testing
                    : copy.settings.ai.testConnection}
                </button>
                {connectionTest.ok !== null && (
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    {connectionTest.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500" />
                    )}
                    <span className="text-slate-700 dark:text-slate-300">
                      {connectionTest.detail}
                    </span>
                  </span>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {copy.wizard.stepCharDesc}
              </p>
              <div className="grid grid-cols-4 gap-2.5">
                {avatars.slice(0, 4).map((avatar) => (
                  <button
                    key={avatar.id}
                    type="button"
                    onClick={() => void updateSettings({ selectedAvatarId: avatar.id })}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors ${
                      settings.selectedAvatarId === avatar.id
                        ? 'border-sky-500 bg-sky-500/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <img
                      src={avatar.imageUrl}
                      alt={avatar.name}
                      referrerPolicy="no-referrer"
                      className="h-12 w-12 rounded-full object-cover"
                    />
                    <span className="text-xs text-slate-700 dark:text-slate-300 truncate max-w-full">
                      {avatar.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {copy.wizard.stepFinishDesc}
              </p>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-6 py-3.5">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 disabled:opacity-35"
          >
            {copy.wizard.back}
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
            >
              {copy.wizard.next}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500"
            >
              {copy.wizard.finish}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
