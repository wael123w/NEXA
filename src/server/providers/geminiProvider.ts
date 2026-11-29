import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from '@google/genai';
import type {
  IAiProvider,
  ProviderAvailability,
  ProviderConnectionResult,
  ProviderImageParams,
  ProviderResponse,
  ProviderSendParams,
} from './types';

export const GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

export class GeminiProvider implements IAiProvider {
  public readonly id = 'gemini-cloud';
  public readonly name = 'Gemini Cloud (Managed)';
  public readonly category = 'online_free_tier' as const;

  private createClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return null;
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 60_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  public async getModels(): Promise<string[]> {
    return [...GEMINI_MODELS];
  }

  public async checkAvailability(): Promise<ProviderAvailability> {
    const client = this.createClient();
    if (!client) {
      return {
        available: false,
        status: 'unconfigured',
        detail: 'Server GEMINI_API_KEY is not configured in Settings > Secrets.',
        models: [...GEMINI_MODELS],
      };
    }
    return {
      available: true,
      status: 'available',
      detail: 'Server-side Gemini integration is ready.',
      models: [...GEMINI_MODELS],
    };
  }

  public async testConnection(model: string = 'gemini-3.1-flash-lite'): Promise<ProviderConnectionResult> {
    const started = Date.now();
    const client = this.createClient();
    if (!client) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        model,
        detail: 'Server GEMINI_API_KEY is not configured in Settings > Secrets.',
        latencyMs: Date.now() - started,
      };
    }

    try {
      const requestedModel = GEMINI_MODELS.includes(model as (typeof GEMINI_MODELS)[number]) ? model : 'gemini-3.1-flash-lite';
      const response = await client.models.generateContent({
        model: requestedModel,
        contents: 'Reply with OK.',
        config: { systemInstruction: 'Respond with exactly OK.' },
      });
      return {
        ok: Boolean(response.text),
        providerId: this.id,
        providerName: this.name,
        model: requestedModel,
        detail: 'Verified connection to Gemini Cloud.',
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      return {
        ok: false,
        providerId: this.id,
        providerName: this.name,
        model,
        detail: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - started,
      };
    }
  }

  private resolveThinkingLevel(model: string, highThinking?: boolean): ThinkingLevel | undefined {
    if (!highThinking) return undefined;
    if (model === 'gemini-4-carbon' || model === 'gemini-4-hydrogen' || model === 'gemini-4-neon') {
      return ThinkingLevel.HIGH;
    }
    return undefined;
  }

  public async sendMessage(params: ProviderSendParams): Promise<ProviderResponse> {
    const client = this.createClient();
    if (!client) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const thinkingLevel = this.resolveThinkingLevel(params.model, params.highThinking);
    const config: Record<string, unknown> = {
      systemInstruction: params.systemInstruction,
    };
    if (thinkingLevel) {
      config.thinkingConfig = { thinkingLevel };
    }

    const formattedHistory = params.history.slice(-12).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const chat = client.chats.create({
      model: params.model,
      history: formattedHistory,
      config,
    });

    const response: GenerateContentResponse = await chat.sendMessage({
      message: params.userMessage,
    });

    return {
      text: response.text?.trim() || '',
      providerId: this.id,
      providerName: this.name,
      modelUsed: params.model,
      thinkingLevel: thinkingLevel ?? null,
    };
  }

  public async analyzeImage(params: ProviderImageParams): Promise<ProviderResponse> {
    const client = this.createClient();
    if (!client) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const match = params.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
      throw new Error('Invalid image attachment format.');
    }

    const thinkingLevel = this.resolveThinkingLevel(params.model, params.highThinking);
    const config: Record<string, unknown> = {
      systemInstruction: params.systemInstruction,
    };
    if (thinkingLevel) {
      config.thinkingConfig = { thinkingLevel };
    }

    const response: GenerateContentResponse = await client.models.generateContent({
      model: params.model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          },
          { text: params.userMessage },
        ],
      },
      config,
    });

    return {
      text: response.text?.trim() || '',
      providerId: this.id,
      providerName: this.name,
      modelUsed: params.model,
      thinkingLevel: thinkingLevel ?? null,
    };
  }
}
