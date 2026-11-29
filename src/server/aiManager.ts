import type { AppSettings, ChatMessage, Language, SystemSnapshot } from '../shared/schemas';
import { CodeCraftProvider } from './providers/codecraftProvider';
import { GeminiProvider } from './providers/geminiProvider';
import { OllamaProvider } from './providers/ollamaProvider';
import type { IAiProvider, ProviderConnectionResult } from './providers/types';

export interface AiChatResponse {
  text: string;
  providerUsed: string;
  modelUsed: string;
  thinkingLevel: string | null;
  fallbackNotice?: string;
}

const geminiProvider = new GeminiProvider();
const codecraftProvider = new CodeCraftProvider();
const ollamaProvider = new OllamaProvider();

export function getRegisteredProviders(settings?: AppSettings): IAiProvider[] {
  if (settings) {
    ollamaProvider.setEndpoint(settings.localEndpoint);
  }
  return [geminiProvider, codecraftProvider, ollamaProvider];
}

export async function checkLocalOllamaAvailability(endpoint: string) {
  ollamaProvider.setEndpoint(endpoint);
  return ollamaProvider.checkAvailability();
}

export async function checkGeminiAvailability() {
  return geminiProvider.checkAvailability();
}

export async function checkCodeCraftAvailability() {
  return codecraftProvider.checkAvailability();
}

export async function testAiConnection(
  settings: AppSettings,
  overrideProviderId?: string,
  overrideEndpoint?: string,
  overrideModel?: string,
): Promise<ProviderConnectionResult> {
  const providerId = overrideProviderId ?? (settings.aiMode === 'local' ? 'local-ollama' : settings.preferredProviderId);
  if (overrideEndpoint) {
    ollamaProvider.setEndpoint(overrideEndpoint);
  } else {
    ollamaProvider.setEndpoint(settings.localEndpoint);
  }

  if (providerId === 'local-ollama' || settings.aiMode === 'local') {
    return ollamaProvider.testConnection(overrideModel ?? settings.localModelName);
  }
  if (providerId === 'codecraft-api') {
    return codecraftProvider.testConnection(overrideModel ?? settings.preferredModel);
  }
  return geminiProvider.testConnection(overrideModel ?? settings.preferredModel);
}

function buildSystemInstruction(
  language: Language,
  characterName: string,
  latestSnapshot: SystemSnapshot | null,
  allowDiagnosticSharing: boolean,
): string {
  const langRule =
    language === 'ar'
      ? 'Respond clearly in natural Arabic (العربية) unless the user writes in English. Keep explanations friendly, practical, and free of unnecessary developer jargon.'
      : 'Respond clearly in natural English unless the user writes in Arabic. Keep explanations friendly, practical, and free of unnecessary developer jargon.';

  const safetyRule =
    'You are NEXA, a lightweight Windows AI desktop companion. Never output raw shell/PowerShell scripts as commands to auto-run, never invent system metrics you did not observe, and clearly separate confirmed facts from possible causes.';

  if (allowDiagnosticSharing && latestSnapshot) {
    return `${safetyRule} ${langRule} Companion name: ${characterName}. Latest verified computer snapshot (${latestSnapshot.source}): CPU ${latestSnapshot.cpuUsagePct}%, RAM ${latestSnapshot.ramUsagePct}% (${latestSnapshot.ramUsedGb}/${latestSnapshot.ramTotalGb} GB), Disk free ${latestSnapshot.diskFreeGb}/${latestSnapshot.diskTotalGb} GB, Network ${latestSnapshot.networkConnected ? 'connected' : 'offline'}.`;
  }

  return `${safetyRule} ${langRule} Companion name: ${characterName}.`;
}

export async function generateAssistantReply(params: {
  settings: AppSettings;
  history: ChatMessage[];
  userMessage: string;
  imageDataUrl?: string;
  highThinking?: boolean;
  language?: Language;
  latestSnapshot: SystemSnapshot | null;
}): Promise<AiChatResponse> {
  const { settings, history, userMessage, imageDataUrl, highThinking, language, latestSnapshot } = params;
  const activeLang = language ?? settings.language;
  const useHighThinking = highThinking ?? settings.highThinkingEnabled;
  const systemInstruction = buildSystemInstruction(
    activeLang,
    settings.characterName,
    latestSnapshot,
    settings.allowDiagnosticSharing,
  );

  ollamaProvider.setEndpoint(settings.localEndpoint);

  // 1. Local mode preference or explicit local provider
  if (
    settings.aiMode === 'local' ||
    (settings.aiMode === 'automatic' && settings.preferredProviderId === 'local-ollama')
  ) {
    const localCheck = await ollamaProvider.checkAvailability();
    if (localCheck.available) {
      try {
        const res = imageDataUrl
          ? await ollamaProvider.analyzeImage({
              model: settings.localModelName,
              systemInstruction,
              history,
              userMessage,
              imageDataUrl,
              language: activeLang,
            })
          : await ollamaProvider.sendMessage({
              model: settings.localModelName,
              systemInstruction,
              history,
              userMessage,
              language: activeLang,
            });
        return {
          text: res.text,
          providerUsed: res.providerName,
          modelUsed: res.modelUsed,
          thinkingLevel: res.thinkingLevel,
        };
      } catch (err) {
        if (settings.aiMode === 'local') {
          throw err;
        }
      }
    } else if (settings.aiMode === 'local') {
      throw new Error(
        activeLang === 'ar'
          ? `الوضع المحلي محدد لكن خدمة Ollama غير متوفرة: ${localCheck.detail}`
          : `Local AI mode is selected, but Ollama is unavailable: ${localCheck.detail}`,
      );
    }
  }

  // 2. Try the selected CodeCraft provider before the Gemini fallback.
  let codecraftError: unknown = null;
  if (settings.preferredProviderId === 'codecraft-api') {
    try {
      const available = await codecraftProvider.checkAvailability();
      if (!available.available) throw new Error(available.detail);
      const res = imageDataUrl
        ? await codecraftProvider.analyzeImage({ model: settings.preferredModel, systemInstruction, history, userMessage, imageDataUrl, highThinking: useHighThinking, language: activeLang })
        : await codecraftProvider.sendMessage({ model: settings.preferredModel, systemInstruction, history, userMessage, highThinking: useHighThinking, language: activeLang });
      return { text: res.text, providerUsed: res.providerName, modelUsed: res.modelUsed, thinkingLevel: res.thinkingLevel };
    } catch (error) {
      codecraftError = error;
      if (settings.aiMode === 'online') throw error;
    }
  }

  // 3. Online / Automatic Gemini Cloud provider
  const geminiAvail = await geminiProvider.checkAvailability();
  if (!geminiAvail.available) {
    if (codecraftError instanceof Error) throw codecraftError;
    throw new Error(
      activeLang === 'ar'
        ? 'لا يوجد مزوّد ذكاء اصطناعي متاح حالياً. تأكد من إعداد GEMINI_API_KEY على الخادم أو تشغيل Ollama محلياً.'
        : 'No AI provider is currently available. Configure GEMINI_API_KEY in server secrets or start a local Ollama instance.',
    );
  }

  const targetModel = useHighThinking
    ? 'gemini-4-carbon'
    : settings.preferredProviderId === 'codecraft-api' || settings.preferredModel === 'local-ollama'
      ? 'gemini-4-hydrogen'
      : settings.preferredModel;

  const candidateModels =
    settings.aiMode === 'automatic'
      ? Array.from(
          new Set([
            targetModel,
            'gemini-4-hydrogen',
            'gemini-3.5-flash-lite',
            'gemini-3.1-flash-lite',
            'gemini-4-neon',
          ]),
        )
      : [targetModel];

  let lastErr: unknown = codecraftError;
  for (let i = 0; i < candidateModels.length; i += 1) {
    const model = candidateModels[i];
    try {
      const res = imageDataUrl
        ? await geminiProvider.analyzeImage({
            model,
            systemInstruction,
            history,
            userMessage,
            imageDataUrl,
            highThinking: useHighThinking && model !== 'gemini-3.1-flash-lite',
            language: activeLang,
          })
        : await geminiProvider.sendMessage({
            model,
            systemInstruction,
            history,
            userMessage,
            highThinking: useHighThinking && model !== 'gemini-3.1-flash-lite',
            language: activeLang,
          });

      return {
        text: res.text,
        providerUsed: res.providerName,
        modelUsed: res.modelUsed,
        thinkingLevel: res.thinkingLevel,
        fallbackNotice:
          i > 0
            ? activeLang === 'ar'
              ? `تم التحويل تلقائياً من ${targetModel} إلى ${model}.`
              : `Automatically switched from ${targetModel} to ${model}.`
            : undefined,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  // Last-resort fallback to local Ollama in Automatic mode
  if (settings.aiMode === 'automatic') {
    const localCheck = await ollamaProvider.checkAvailability();
    if (localCheck.available) {
      const localRes = imageDataUrl
        ? await ollamaProvider.analyzeImage({
            model: settings.localModelName,
            systemInstruction,
            history,
            userMessage,
            imageDataUrl,
            language: activeLang,
          })
        : await ollamaProvider.sendMessage({
            model: settings.localModelName,
            systemInstruction,
            history,
            userMessage,
            language: activeLang,
          });
      return {
        text: localRes.text,
        providerUsed: localRes.providerName,
        modelUsed: localRes.modelUsed,
        thinkingLevel: localRes.thinkingLevel,
        fallbackNotice:
          activeLang === 'ar'
            ? `تم التحويل تلقائياً إلى النموذج المحلي (${settings.localModelName}).`
            : `Automatically switched to local Ollama (${settings.localModelName}).`,
      };
    }
  }

  const rawMsg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'AI request failed');
  if (rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE')) {
    throw new Error(
      activeLang === 'ar'
        ? 'خدمة الذكاء الاصطناعي مزدحمة مؤقتاً. حاول مرة أخرى بعد لحظات.'
        : 'The AI service is temporarily experiencing high demand. Please try again in a moment.',
    );
  }
  throw lastErr instanceof Error ? lastErr : new Error(rawMsg);
}
