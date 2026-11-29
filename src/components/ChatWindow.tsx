import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  ImagePlus,
  Mic,
  MicOff,
  Send,
  Stethoscope,
  Volume2,
  X,
} from 'lucide-react';
import { getCopy } from '../shared/i18n';
import { useNexaStore } from '../store/useNexaStore';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export function ChatWindow() {
  const settings = useNexaStore((s) => s.settings);
  const avatars = useNexaStore((s) => s.avatars);
  const messages = useNexaStore((s) => s.messages);
  const chatOpen = useNexaStore((s) => s.chatOpen);
  const chatBusy = useNexaStore((s) => s.chatBusy);
  const chatError = useNexaStore((s) => s.chatError);
  const fallbackNotice = useNexaStore((s) => s.fallbackNotice);
  const providers = useNexaStore((s) => s.providers);
  const setChatOpen = useNexaStore((s) => s.setChatOpen);
  const sendChatMessage = useNexaStore((s) => s.sendChatMessage);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);
  const openProblemDetails = useNexaStore((s) => s.openProblemDetails);
  const setCompanionState = useNexaStore((s) => s.setCompanionState);
  const updateSettings = useNexaStore((s) => s.updateSettings);

  const [input, setInput] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [highThinking, setHighThinking] = useState(settings.highThinkingEnabled);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';
  const activeAvatar = avatars.find((a) => a.id === settings.selectedAvatarId) ?? avatars[0];

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );

  useEffect(() => {
    setHighThinking(settings.highThinkingEnabled);
  }, [settings.highThinkingEnabled]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, chatBusy, chatOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!chatOpen) {
    return null;
  }

  const clampedCompanionX = Math.max(
    16,
    Math.min(settings.posX, viewportWidth - settings.characterSize - 16),
  );
  const chatWidth = Math.min(450, Math.max(280, viewportWidth - 24));
  const isMobile = viewportWidth < 640;
  const companionOnRight = clampedCompanionX + settings.characterSize / 2 > viewportWidth / 2;
  const computedLeft = isMobile
    ? Math.max(12, Math.round((viewportWidth - chatWidth) / 2))
    : companionOnRight
      ? Math.max(16, clampedCompanionX - chatWidth - 20)
      : Math.min(viewportWidth - chatWidth - 16, clampedCompanionX + settings.characterSize + 20);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chatBusy) return;

    const lower = trimmed.toLowerCase();
    setInput('');
    const attached = imageDataUrl;
    setImageDataUrl(undefined);

    if (
      lower === 'check computer' ||
      lower === 'check my computer' ||
      trimmed === 'افحص الكمبيوتر' ||
      trimmed === 'فحص الكمبيوتر'
    ) {
      await runSystemCheck();
      openProblemDetails();
      return;
    }

    await sendChatMessage({
      message: trimmed,
      imageDataUrl: attached,
      highThinking,
    });
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleVoiceToggle = () => {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      setCompanionState('idle');
      return;
    }

    if (!settings.microphoneEnabled) {
      setVoiceError(isRtl ? 'فعّل إذن الميكروفون من الإعدادات أولاً.' : 'Enable microphone permission in Settings first.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(isRtl ? 'التعرف على الكلام غير مدعوم في هذا النظام.' : 'Speech recognition is not supported on this system.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = settings.voiceLanguage === 'ar' ? 'ar-SA' : 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setCompanionState('idle');
      setVoiceError(isRtl ? 'تعذر الوصول إلى الميكروفون أو تم رفض الإذن.' : 'Microphone access failed or permission was denied.');
    };
    rec.onend = () => {
      setListening(false);
      setCompanionState('idle');
    };
    recognitionRef.current = rec;
    setListening(true);
    setCompanionState('listening');
    try {
      rec.start();
    } catch {
      setListening(false);
      setCompanionState('idle');
      setVoiceError(isRtl ? 'تعذر بدء التسجيل الصوتي.' : 'Unable to start voice input.');
    }
  };

  const speakText = (text: string) => {
    if (!settings.voiceOutputEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = settings.language === 'ar' ? 'ar-SA' : 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section
      role="dialog"
      aria-label={settings.characterName}
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="chat-window"
      style={{
        left: computedLeft,
        width: chatWidth,
        bottom: isMobile ? 64 : 72,
      }}
      className="fixed z-45 flex h-[min(540px,calc(100vh-6rem))] flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          {activeAvatar ? (
            <img
              src={activeAvatar.imageUrl}
              alt={settings.characterName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover shrink-0 border border-slate-300 dark:border-slate-700"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-white shrink-0">
              NX
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {settings.characterName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span>{settings.aiMode === 'local' || (settings.aiMode === 'automatic' && settings.preferredProviderId === 'local-ollama') ? 'Ollama' : settings.preferredProviderId === 'codecraft-api' ? 'CodeCraft API' : 'Gemini Cloud'}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {settings.aiMode === 'local'
                  ? settings.localModelName
                  : highThinking
                    ? 'gemini-4-carbon'
                    : settings.preferredModel}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              void runSystemCheck().then(() => openProblemDetails());
            }}
            aria-label={copy.chat.checkShortcut}
            title={copy.chat.checkShortcut}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Stethoscope className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>{copy.chat.checkShortcut}</span>
          </button>
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            aria-label={copy.chat.close}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Scrollable conversation thread */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Welcome message */}
        <div className="flex flex-col items-start gap-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {settings.characterName}
          </span>
          <div className="max-w-[88%] rounded-2xl rounded-ts-sm bg-slate-100 dark:bg-slate-800/90 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
            {copy.welcomeMessage}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            {copy.chat.emptyHint}
          </p>
        </div>

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{isUser ? copy.chat.you : settings.characterName}</span>
                {!isUser && msg.modelUsed && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{msg.modelUsed}</span>
                  </>
                )}
                {!isUser && msg.thinkingLevel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{copy.chat.thinkingBadge}</span>
                  </>
                )}
              </div>

              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                  isUser
                    ? 'rounded-te-sm bg-sky-600 text-white'
                    : 'rounded-ts-sm bg-slate-100 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100'
                }`}
              >
                {msg.imageDataUrl && (
                  <img
                    src={msg.imageDataUrl}
                    alt="Attachment"
                    referrerPolicy="no-referrer"
                    className="mb-2 max-h-44 rounded-lg object-contain"
                  />
                )}
                {msg.content}
              </div>

              {!isUser && (
                <button
                  type="button"
                  onClick={() => speakText(msg.content)}
                  aria-label={copy.chat.speakReply}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{copy.chat.speakReply}</span>
                </button>
              )}
            </div>
          );
        })}

        {chatBusy && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Brain className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span>{copy.states.thinking}...</span>
          </div>
        )}

        {fallbackNotice && (
          <p className="text-xs text-amber-600 dark:text-amber-400">{fallbackNotice}</p>
        )}

        {chatError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300"
          >
            {chatError}
          </div>
        )}
        {voiceError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{voiceError}</p>}
      </div>

      {/* Attachment preview */}
      {imageDataUrl && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-4 py-2">
          <img
            src={imageDataUrl}
            alt="Preview"
            referrerPolicy="no-referrer"
            className="h-10 w-10 rounded-md object-cover border border-slate-300 dark:border-slate-700"
          />
          <button
            type="button"
            onClick={() => setImageDataUrl(undefined)}
            className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-500"
          >
            {copy.chat.clearAttachment}
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setHighThinking((v) => !v)}
            aria-pressed={highThinking}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
              highThinking
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>{copy.chat.deepThinking}</span>
          </button>

          <div className="flex items-center gap-1">
            {settings.allowImageSharing && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/gif"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={copy.chat.attachImage}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleVoiceToggle}
              disabled={!settings.microphoneEnabled && !listening}
              aria-label={listening ? copy.chat.stopVoice : copy.chat.voiceInput}
              className={`rounded-lg p-1.5 transition-colors ${
                listening
                  ? 'bg-red-500/15 text-red-500'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-40 disabled:cursor-not-allowed'
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={copy.chat.placeholder}
            aria-label={copy.chat.placeholder}
            className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || chatBusy}
            aria-label={copy.chat.send}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </section>
  );
}
