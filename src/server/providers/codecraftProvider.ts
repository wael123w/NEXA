import type {
  IAiProvider,
  ProviderAvailability,
  ProviderConnectionResult,
  ProviderImageParams,
  ProviderResponse,
  ProviderSendParams,
} from './types';

const BASE_URL = 'https://codecraftapi.com/v1';
const DEFAULT_MODEL = 'claude-opus-4.8';

type CodeCraftModel = { id?: unknown };

export class CodeCraftProvider implements IAiProvider {
  constructor(private readonly baseUrl = BASE_URL) {}

  public readonly id = 'codecraft-api';
  public readonly name = 'CodeCraft API';
  public readonly category = 'cloud_managed' as const;

  private apiKey(): string | null {
    const key = process.env.CODECRAFT_API_KEY?.trim();
    return key || null;
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const key = this.apiKey();
    if (!key) throw new Error('CodeCraft API key is not configured.');
    return fetch(`${this.baseUrl}${path}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(60_000),
      headers: {
        Authorization: `Bearer ${key}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  }

  private async errorDetail(response: Response): Promise<string> {
    const body = await response.text().catch(() => '');
    try {
      const parsed = JSON.parse(body) as { error?: { message?: string } | string; message?: string };
      const error = typeof parsed.error === 'string' ? parsed.error : parsed.error?.message;
      return error || parsed.message || `CodeCraft API returned HTTP ${response.status}.`;
    } catch {
      return body.slice(0, 500) || `CodeCraft API returned HTTP ${response.status}.`;
    }
  }

  public async getModels(): Promise<string[]> {
    if (!this.apiKey()) return [];
    const response = await this.request('/models', { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(await this.errorDetail(response));
    const data = (await response.json()) as { data?: CodeCraftModel[] };
    return Array.isArray(data.data)
      ? data.data.map((model) => model.id).filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
  }

  public async checkAvailability(): Promise<ProviderAvailability> {
    const apiKey = this.apiKey();
    if (!apiKey) {
      return { available: false, status: 'unconfigured', detail: 'CodeCraft API key is not configured.', models: [] };
    }
    try {
      const models = await this.getModels();
      return {
        available: models.length > 0,
        status: models.length > 0 ? 'available' : 'unavailable',
        detail: models.length > 0 ? `Connected to CodeCraft API (${models.length} models available).` : 'CodeCraft returned no available models.',
        models,
      };
    } catch (error) {
      return {
        available: false,
        status: 'unavailable',
        detail: error instanceof Error ? error.message : String(error),
        models: [],
      };
    }
  }

  public async testConnection(model = DEFAULT_MODEL): Promise<ProviderConnectionResult> {
    const started = Date.now();
    const result = {
      providerId: this.id,
      providerName: this.name,
      model,
      latencyMs: 0,
    };
    if (!this.apiKey()) {
      return { ...result, ok: false, detail: 'CodeCraft API key is not configured.' };
    }
    try {
      const response = await this.request('/chat/completions', {
        method: 'POST',
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: 'Respond with exactly OK.' },
            { role: 'user', content: 'Reply with OK.' },
          ],
          max_tokens: 2048,
          temperature: 0,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(await this.errorDetail(response));
      const data = (await response.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
      const content = data.choices?.[0]?.message?.content;
      return {
        ...result,
        ok: typeof content === 'string' && content.trim().length > 0,
        detail: typeof content === 'string' && content.trim() ? 'Verified connection to CodeCraft API.' : 'CodeCraft returned an empty response.',
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      return { ...result, ok: false, detail: error instanceof Error ? error.message : String(error), latencyMs: Date.now() - started };
    }
  }

  private async complete(params: ProviderSendParams, imageDataUrl?: string): Promise<ProviderResponse> {
    const messages: Array<{ role: string; content: string | Array<Record<string, unknown>> }> = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.slice(-12).map((message) => ({
        role: message.role === 'assistant' ? 'assistant' : 'user',
        content: message.content,
      })),
      {
        role: 'user',
        content: imageDataUrl
          ? [
              { type: 'text', text: params.userMessage },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ]
          : params.userMessage,
      },
    ];
    const response = await this.request('/chat/completions', {
      method: 'POST',
      body: JSON.stringify({ model: params.model, messages, max_tokens: 8192 }),
    });
    if (!response.ok) throw new Error(await this.errorDetail(response));
    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: unknown; reasoning_content?: unknown } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    const text = typeof content === 'string'
      ? content.trim()
      : Array.isArray(content)
        ? content.map((part) => typeof part === 'object' && part && 'text' in part ? String((part as { text: unknown }).text) : '').join('').trim()
        : '';
    if (!text) throw new Error('CodeCraft API returned an empty response. Check whether the selected model is available for this API key.');
    return {
      text,
      providerId: this.id,
      providerName: this.name,
      modelUsed: data.model || params.model,
      thinkingLevel: params.highThinking ? 'high' : null,
    };
  }

  public sendMessage(params: ProviderSendParams): Promise<ProviderResponse> {
    return this.complete(params);
  }

  public analyzeImage(params: ProviderImageParams): Promise<ProviderResponse> {
    return this.complete(params, params.imageDataUrl);
  }
}
