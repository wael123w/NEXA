import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { getCopy } from '../shared/i18n';
import type { AiMode, AiModelId, AvatarMode, Language, Theme } from '../shared/schemas';
import { useNexaStore } from '../store/useNexaStore';

type SettingsTab = 'general' | 'appearance' | 'ai' | 'privacy';

export function SettingsWindow() {
  const settings = useNexaStore((s) => s.settings);
  const avatars = useNexaStore((s) => s.avatars);
  const settingsOpen = useNexaStore((s) => s.settingsOpen);
  const connectionTest = useNexaStore((s) => s.connectionTest);
  const setSettingsOpen = useNexaStore((s) => s.setSettingsOpen);
  const updateSettings = useNexaStore((s) => s.updateSettings);
  const uploadCustomAvatar = useNexaStore((s) => s.uploadCustomAvatar);
  const testAiProvider = useNexaStore((s) => s.testAiProvider);
  const clearChatHistory = useNexaStore((s) => s.clearChatHistory);

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [historyCleared, setHistoryCleared] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiKeyConfigured, setGeminiKeyConfigured] = useState<boolean | null>(null);
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);
  const [codeCraftApiKey, setCodeCraftApiKey] = useState('');
  const [codeCraftKeyConfigured, setCodeCraftKeyConfigured] = useState<boolean | null>(null);
  const [savingCodeCraftKey, setSavingCodeCraftKey] = useState(false);
  const [credentialError, setCredentialError] = useState<string | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);

  // Draft AI provider fields tested before saving
  const [draftAiMode, setDraftAiMode] = useState<AiMode>(settings.aiMode);
  const [draftProviderId, setDraftProviderId] = useState<string>(settings.preferredProviderId);
  const [draftModel, setDraftModel] = useState<AiModelId>(settings.preferredModel);
  const [draftLocalEndpoint, setDraftLocalEndpoint] = useState<string>(settings.localEndpoint);
  const [draftLocalModel, setDraftLocalModel] = useState<string>(settings.localModelName);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!settingsOpen || !window.nexaDesktop?.isElectron) return;
    void Promise.all([window.nexaDesktop.getGeminiCredentialStatus(), window.nexaDesktop.getCodeCraftCredentialStatus()])
      .then(([gemini, codecraft]) => {
        setGeminiKeyConfigured(gemini.configured);
        setCodeCraftKeyConfigured(codecraft.configured);
      })
      .catch(() => {
        setGeminiKeyConfigured(false);
        setCodeCraftKeyConfigured(false);
      });
  }, [settingsOpen]);

  if (!settingsOpen) {
    return null;
  }

  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      try {
        await uploadCustomAvatar(file.name.replace(/\.[^.]+$/, '') || 'Custom Avatar', reader.result);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Upload failed');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleTestAndSaveAi = async () => {
    const providerId = (draftAiMode === 'local' ? 'local-ollama' : draftProviderId) as 'local-ollama' | 'gemini-cloud' | 'codecraft-api';
    const model = providerId === 'local-ollama' ? draftLocalModel : draftModel;
    const connected = await testAiProvider({
      providerId,
      localEndpoint: draftLocalEndpoint,
      model,
    });
    if (!connected) return;
    await updateSettings({
      aiMode: draftAiMode,
      preferredProviderId: providerId,
      preferredModel: providerId === 'local-ollama' ? 'local-ollama' : draftModel,
      localEndpoint: draftLocalEndpoint,
      localModelName: draftLocalModel,
    });
  };

  const handleSaveGeminiKey = async () => {
    if (!window.nexaDesktop?.isElectron) {
      setCredentialError(isRtl ? 'إدارة مفاتيح API المشفرة متاحة في تطبيق Windows فقط.' : 'Encrypted API key storage is available in the Windows app only.');
      return;
    }
    setSavingGeminiKey(true);
    setCredentialError(null);
    try {
      const result = await window.nexaDesktop.saveGeminiCredential(geminiApiKey.trim());
      if (!result.ok) throw new Error(result.error ?? 'Could not save the key.');
      setGeminiKeyConfigured(result.configured ?? false);
      setGeminiApiKey('');
    } catch (err) {
      setCredentialError(err instanceof Error ? err.message : 'Could not save the key.');
    } finally {
      setSavingGeminiKey(false);
    }
  };

  const handleSaveCodeCraftKey = async () => {
    if (!window.nexaDesktop?.isElectron) {
      setCredentialError(isRtl ? 'حفظ مفتاح CodeCraft المشفر متاح في تطبيق Windows فقط.' : 'Encrypted CodeCraft key storage is available in the Windows app only.');
      return;
    }
    setSavingCodeCraftKey(true);
    setCredentialError(null);
    try {
      const result = await window.nexaDesktop.saveCodeCraftCredential(codeCraftApiKey.trim());
      if (!result.ok) throw new Error(result.error ?? 'Could not save the key.');
      setCodeCraftKeyConfigured(result.configured ?? false);
      setCodeCraftApiKey('');
    } catch (err) {
      setCredentialError(err instanceof Error ? err.message : 'Could not save the key.');
    } finally {
      setSavingCodeCraftKey(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={copy.settings.title}
        data-testid="settings-window"
        className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <header className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {copy.settings.title}
          </h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            aria-label={copy.settings.close}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* 4-section navigation */}
        <nav
          aria-label="Settings sections"
          className="grid grid-cols-4 gap-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 p-1.5"
        >
          {(['general', 'appearance', 'ai', 'privacy'] as SettingsTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {copy.settings.tabs[tab]}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {activeTab === 'general' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {copy.settings.general.startWithWindows}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.settings.general.startWithWindowsDesc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.startWithWindows}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (window.nexaDesktop?.isElectron) {
                      setStartupError(null);
                      const result = await window.nexaDesktop.setStartup(checked);
                      if (!result.ok || result.openAtLogin !== checked) {
                        setStartupError(isRtl ? 'تعذر تأكيد تغيير إعداد بدء التشغيل في Windows.' : 'Windows did not confirm the startup setting change.');
                        return;
                      }
                    }
                    await updateSettings({ startWithWindows: checked });
                  }}
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              {startupError && <p role="alert" className="text-xs text-red-500">{startupError}</p>}
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {copy.settings.general.showCharacter}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.settings.general.showCharacterDesc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showFloatingCharacter}
                  onChange={(e) => void updateSettings({ showFloatingCharacter: e.target.checked })}
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {copy.settings.general.notifications}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.settings.general.notificationsDesc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.notificationsEnabled}
                  onChange={(e) => void updateSettings({ notificationsEnabled: e.target.checked })}
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.general.language}
                  </span>
                  <select
                    value={settings.language}
                    onChange={(e) =>
                      void updateSettings({
                        language: e.target.value as Language,
                        voiceLanguage: e.target.value as Language,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="en">English (LTR)</option>
                    <option value="ar">العربية (RTL)</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.general.theme}
                  </span>
                  <select
                    value={settings.theme}
                    onChange={(e) => void updateSettings({ theme: e.target.value as Theme })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="dark">{copy.settings.general.dark}</option>
                    <option value="light">{copy.settings.general.light}</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {copy.settings.appearance.name}
                </span>
                <input
                  type="text"
                  maxLength={32}
                  value={settings.characterName}
                  onChange={(e) => void updateSettings({ characterName: e.target.value || 'NEXA' })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.appearance.builtIn}
                  </span>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/webp,image/gif,image/jpeg"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{copy.settings.appearance.uploadCustom}</span>
                  </button>
                </div>

                {uploadError && <p className="text-xs text-red-500">{uploadError}</p>}

                <div className="grid grid-cols-4 gap-2.5">
                  {avatars.map((avatar) => {
                    const selected = avatar.id === settings.selectedAvatarId;
                    return (
                      <button
                        key={avatar.id}
                        type="button"
                        onClick={() =>
                          void updateSettings({ selectedAvatarId: avatar.id, avatarMode: '2d' })
                        }
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-colors ${
                          selected
                            ? 'border-sky-500 bg-sky-500/10'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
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
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {copy.settings.appearance.avatarMode}
                </span>
                <select
                  value={settings.avatarMode}
                  onChange={(e) => void updateSettings({ avatarMode: e.target.value as AvatarMode })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="2d">{copy.settings.appearance.mode2d}</option>
                  <option value="3d">{copy.settings.appearance.mode3d}</option>
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.appearance.size}: {settings.characterSize}px
                  </span>
                  <input
                    type="range"
                    min={64}
                    max={144}
                    step={4}
                    value={settings.characterSize}
                    onChange={(e) =>
                      void updateSettings({ characterSize: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.appearance.transparency}:{' '}
                    {Math.round(settings.characterOpacity * 100)}%
                  </span>
                  <input
                    type="range"
                    min={0.45}
                    max={1}
                    step={0.05}
                    value={settings.characterOpacity}
                    onChange={(e) =>
                      void updateSettings({ characterOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-sky-600"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.animationsEnabled}
                    onChange={(e) =>
                      void updateSettings({ animationsEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-sky-600"
                  />
                  <span>{copy.settings.appearance.animations}</span>
                </label>

                <button
                  type="button"
                  onClick={() => void updateSettings({ posX: 1120, posY: 540 })}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  {copy.settings.appearance.resetPosition}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {copy.settings.ai.mode}
                </span>
                <select
                  value={draftAiMode}
                  onChange={(e) => {
                    const mode = e.target.value as AiMode;
                    setDraftAiMode(mode);
                    if (mode === 'local') {
                      setDraftProviderId('local-ollama');
                    } else if (draftProviderId === 'local-ollama') {
                      setDraftProviderId('gemini-cloud');
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="automatic">{copy.settings.ai.automatic}</option>
                  <option value="online">{copy.settings.ai.online}</option>
                  <option value="local">{copy.settings.ai.local}</option>
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.ai.provider}
                  </span>
                  <select
                    value={draftProviderId}
                    onChange={(e) => {
                      const provider = e.target.value;
                      setDraftProviderId(provider);
                      if (provider === 'codecraft-api' && draftModel.startsWith('gemini-')) setDraftModel('claude-opus-4.8');
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="gemini-cloud">Gemini Cloud (Managed)</option>
                    <option value="codecraft-api">CodeCraft API</option>
                    <option value="local-ollama">Ollama Local AI</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {copy.settings.ai.model}
                  </span>
                  {draftProviderId === 'codecraft-api' ? (
                    <input type="text" value={draftModel} onChange={(e) => setDraftModel(e.target.value as AiModelId)} placeholder="e.g. claude-opus-4.8" maxLength={128} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100" />
                  ) : <select
                    value={draftModel}
                    onChange={(e) => setDraftModel(e.target.value as AiModelId)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="gemini-4-hydrogen">gemini-4-hydrogen (General)</option>
                    <option value="gemini-4-argon">gemini-4-argon (Efficient)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fast)</option>
                    <option value="gemini-4-neon">gemini-4-neon (Complex)</option>
                    <option value="gemini-4-carbon">gemini-4-carbon (Deep Reasoning)</option>
                    <option value="local-ollama">Local Ollama Model</option>
                  </select>}
                </label>
              </div>

              {(draftAiMode === 'local' || draftProviderId === 'local-ollama') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {copy.settings.ai.localEndpoint}
                    </span>
                    <input
                      type="text"
                      value={draftLocalEndpoint}
                      onChange={(e) => setDraftLocalEndpoint(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {copy.settings.ai.localModel}
                    </span>
                    <input
                      type="text"
                      value={draftLocalModel}
                      onChange={(e) => setDraftLocalModel(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>
              )}

              {draftProviderId === 'gemini-cloud' && (
                <section className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3" aria-label={isRtl ? 'مفتاح Gemini' : 'Gemini API key'}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{isRtl ? 'مفتاح Gemini API' : 'Gemini API key'}</span>
                    <span className="text-xs text-slate-500">{geminiKeyConfigured === null ? (isRtl ? 'جارٍ التحقق…' : 'Checking…') : geminiKeyConfigured ? (isRtl ? 'مخزن مشفراً' : 'Stored encrypted') : (isRtl ? 'غير مُعدّ' : 'Not configured')}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{isRtl ? 'يُشفّر باستخدام مخزن مفاتيح نظام التشغيل، ولا يُحفظ في قاعدة بيانات NEXA أو النسخ الاحتياطية.' : 'Encrypted with the operating system credential store; never saved in NEXA’s database or backups.'}</p>
                  <div className="flex gap-2">
                    <input type="password" autoComplete="new-password" value={geminiApiKey} onChange={(e) => setGeminiApiKey(e.target.value)} maxLength={512} placeholder={geminiKeyConfigured ? (isRtl ? 'أدخل مفتاحاً جديداً للاستبدال' : 'Enter a new key to replace it') : (isRtl ? 'الصق مفتاح API' : 'Paste API key')} className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm" />
                    <button type="button" disabled={savingGeminiKey || (!geminiApiKey.trim() && !geminiKeyConfigured)} onClick={() => void handleSaveGeminiKey()} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{savingGeminiKey ? (isRtl ? 'جارٍ الحفظ…' : 'Saving…') : geminiApiKey.trim() ? (isRtl ? 'حفظ مشفر' : 'Save encrypted') : (isRtl ? 'إزالة المفتاح' : 'Remove key')}</button>
                  </div>
                  {credentialError && <p role="alert" className="text-xs text-red-500">{credentialError}</p>}
                </section>
              )}

              {draftProviderId === 'codecraft-api' && (
                <section className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3" aria-label={isRtl ? 'مفتاح CodeCraft' : 'CodeCraft API key'}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{isRtl ? 'مفتاح CodeCraft API' : 'CodeCraft API key'}</span>
                    <span className="text-xs text-slate-500">{codeCraftKeyConfigured === null ? (isRtl ? 'جارٍ التحقق…' : 'Checking…') : codeCraftKeyConfigured ? (isRtl ? 'مخزن مشفراً' : 'Stored encrypted') : (isRtl ? 'غير مُعدّ' : 'Not configured')}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{isRtl ? 'يُشفّر المفتاح عبر مخزن مفاتيح نظام التشغيل، ولا يُحفظ في قاعدة بيانات NEXA أو النسخ الاحتياطية.' : 'Encrypted with the operating system credential store; never saved in NEXA’s database or backups.'}</p>
                  <div className="flex gap-2">
                    <input type="password" autoComplete="new-password" value={codeCraftApiKey} onChange={(e) => setCodeCraftApiKey(e.target.value)} maxLength={512} placeholder={codeCraftKeyConfigured ? (isRtl ? 'أدخل مفتاحاً جديداً للاستبدال' : 'Enter a new key to replace it') : (isRtl ? 'الصق مفتاح API' : 'Paste API key')} className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm" />
                    <button type="button" disabled={savingCodeCraftKey || (!codeCraftApiKey.trim() && !codeCraftKeyConfigured)} onClick={() => void handleSaveCodeCraftKey()} className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{savingCodeCraftKey ? (isRtl ? 'جارٍ الحفظ…' : 'Saving…') : codeCraftApiKey.trim() ? (isRtl ? 'حفظ مشفر' : 'Save encrypted') : (isRtl ? 'إزالة المفتاح' : 'Remove key')}</button>
                  </div>
                  {credentialError && <p role="alert" className="text-xs text-red-500">{credentialError}</p>}
                </section>
              )}

              <label className="flex items-center justify-between gap-4 cursor-pointer pt-1">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {copy.settings.ai.deepThinkingDefault}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.settings.ai.deepThinkingDesc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.highThinkingEnabled}
                  onChange={(e) =>
                    void updateSettings({ highThinkingEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copy.settings.ai.managedNote}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={connectionTest.testing}
                  onClick={() => void handleTestAndSaveAi()}
                  className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition-colors"
                >
                  {connectionTest.testing
                    ? copy.settings.ai.testing
                    : copy.settings.ai.testConnection}
                </button>

                {connectionTest.ok !== null && (
                  <div className="flex items-center gap-1.5 text-xs">
                    {connectionTest.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                    )}
                    <span
                      className={
                        connectionTest.ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }
                    >
                      {connectionTest.detail}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {copy.settings.privacy.saveHistory}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {copy.settings.privacy.saveHistoryDesc}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.saveConversationHistory}
                  onChange={(e) =>
                    void updateSettings({ saveConversationHistory: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {copy.settings.privacy.allowImageSharing}
                </span>
                <input
                  type="checkbox"
                  checked={settings.allowImageSharing}
                  onChange={(e) =>
                    void updateSettings({ allowImageSharing: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {copy.settings.privacy.allowDiagnosticSharing}
                </span>
                <input
                  type="checkbox"
                  checked={settings.allowDiagnosticSharing}
                  onChange={(e) =>
                    void updateSettings({ allowDiagnosticSharing: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {copy.settings.privacy.microphonePermission}
                </span>
                <input
                  type="checkbox"
                  checked={settings.microphoneEnabled}
                  onChange={(e) =>
                    void updateSettings({ microphoneEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {copy.settings.privacy.voiceOutput}
                </span>
                <input
                  type="checkbox"
                  checked={settings.voiceOutputEnabled}
                  onChange={(e) => void updateSettings({ voiceOutputEnabled: e.target.checked })}
                  className="h-4 w-4 accent-sky-600"
                />
              </label>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {copy.settings.privacy.localStorageInfo}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {copy.settings.privacy.localStorageDesc}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await clearChatHistory();
                    setHistoryCleared(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-900/60 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{copy.settings.privacy.clearHistory}</span>
                </button>

                <a
                  href="/api/backup/export"
                  download="nexa-backup.json"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{copy.settings.privacy.backupExport}</span>
                </a>
              </div>

              {historyCleared && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {copy.settings.privacy.clearHistoryDone}
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
