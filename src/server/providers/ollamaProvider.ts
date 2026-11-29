import type {
  IAiProvider,
  ProviderAvailability,
  ProviderConnectionResult,
  ProviderImageParams,
  ProviderResponse,
  ProviderSendParams,
} from './types';

export function isAllowedLocalUrl(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

export class OllamaProvider implements IAiProvider {
  public readonly id = 'local-ollama';
  public readonly name = 'Ollama Local AI';
  public readonly category = 'local' as const;
  private endpoint: string;

  constructor(endpoint: string = 'http://127.0.0.1:11434') {
    this.endpoint = endpoint;
  }

  private async fetchWithTimeout(input: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  public setEndpoint(endpoint: string): void {
    this.endpoint = endpoint;
  }

  public async getModels(): Promise<string[]> {
    const avail = await this.checkAvailability();
    return avail.models;
  }

  public async checkAvailability(): Promise<ProviderAvailability> {
    if (!isAllowedLocalUrl(this.endpoint)) {
      return {
        available: false,
        status: 'unavailable',
        detail: 'Local endpoint must use localhost or 127.0.0.1.',
        models: [],
      };
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1600);
      const res = await fetch(`${this.endpoint.replace(/\/$/, '')}/api/tags`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        return {
          available: false,
          status: 'unavailable',
          detail: `Local Ollama returned HTTP ${res.status}.`,
          models: [],
        };
      }
      const json = (await res.json()) as { models?: Array<{ name: string }> };
      const models = (json.models ?? []).map((m) => m.name);
      return {
        available: true,
        status: 'available',
        detail: models.length > 0 ? `${models.length} local model(s) ready.` : 'Ollama reachable; install a model such as llama3.2:3b.',
        models,
      };
    } catch {
      return {
        available: false,
        status: 'unavailable',
        detail: 'Local Ollama service is not running on this device.',
        models: [],
      };
    }
  }

  public async testConnection(model: string = 'llama3.2:3b'): Promise<ProviderConnectionResult> {
    const started = Date.now();
    const avail = await this.checkAvailability();
    return {
      ok: avail.available,
      providerId: this.id,
      providerName: this.name,
      model,
      detail: avail.detail,
      latencyMs: Date.now() - started,
    };
  }

  public async sendMessage(params: ProviderSendParams): Promise<ProviderResponse> {
    if (!isAllowedLocalUrl(this.endpoint)) {
      throw new Error('Blocked non-local Ollama endpoint.');
    }

    const messages = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      { role: 'user', content: params.userMessage },
    ];

    const res = await this.fetchWithTimeout(`${this.endpoint.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: params.model, messages, stream: false }),
    }, 120_000);
    if (!res.ok) {
      throw new Error(`Local Ollama error (${res.status}).`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return {
      text: data.message?.content?.trim() || 'No response returned by local model.',
      providerId: this.id,
      providerName: this.name,
      modelUsed: params.model,
      thinkingLevel: null,
    };
  }

  public async analyzeImage(params: ProviderImageParams): Promise<ProviderResponse> {
    const base64 = params.imageDataUrl.split(',')[1];
    if (!base64 || !isAllowedLocalUrl(this.endpoint)) {
      throw new Error('Invalid image or non-local Ollama endpoint.');
    }
    const res = await this.fetchWithTimeout(`${this.endpoint.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: params.model,
        messages: [
          { role: 'system', content: params.systemInstruction },
          { role: 'user', content: params.userMessage, images: [base64] },
        ],
        stream: false,
      }),
    }, 120_000);
    if (!res.ok) {
      throw new Error(`Local Ollama vision error (${res.status}).`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    return {
      text: data.message?.content?.trim() || 'No response returned by local vision model.',
      providerId: this.id,
      providerName: this.name,
      modelUsed: params.model,
      thinkingLevel: null,
    };
  }
}
