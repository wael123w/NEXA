import type {
  IAiProvider,
  ProviderAvailability,
  ProviderConnectionResult,
  ProviderImageParams,
  ProviderResponse,
  ProviderSendParams,
} from './types';

function normalizedHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

function isLoopbackIpv4(hostname: string): boolean {
  const octets = hostname.split('.');
  return octets.length === 4 && octets[0] === '127' &&
    octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255);
}

export function isAllowedLocalUrl(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    const host = normalizedHostname(parsed.hostname);
    return (
      ['http:', 'https:'].includes(parsed.protocol) &&
      (host === 'localhost' || host === '::1' || isLoopbackIpv4(host))
    );
  } catch {
    return false;
  }
}

interface OllamaModelList {
  models?: Array<{ name?: string }>;
}

interface OllamaChatResult {
  message?: { content?: string };
}

export class OllamaProvider implements IAiProvider {
  public readonly id = 'local-ollama';
  public readonly name = 'Ollama Local AI';
  public readonly category = 'local' as const;
  private endpoint: string;

  constructor(endpoint: string = 'http://127.0.0.1:11434') {
    this.endpoint = endpoint;
  }

  private async fetchJson<T>(
    input: string,
    init: RequestInit = {},
    timeoutMs = 30_000,
  ): Promise<{ response: Response; data: T | null }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(input, { ...init, signal: controller.signal });
      let data: T | null = null;
      try {
        data = (await response.json()) as T;
      } catch {
        // Keep the HTTP status available so callers can report a useful failure.
      }
      return { response, data };
    } finally {
      clearTimeout(timer);
    }
  }

  public setEndpoint(endpoint: string): void {
    this.endpoint = endpoint;
  }

  private apiUrl(path: string): string {
    return `${this.endpoint.replace(/\/$/, '')}${path}`;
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
        detail: 'Local endpoint must use localhost or a loopback IP address.',
        models: [],
      };
    }

    try {
      const { response, data } = await this.fetchJson<OllamaModelList>(this.apiUrl('/api/tags'), {}, 1600);
      if (!response.ok) {
        return {
          available: false,
          status: 'unavailable',
          detail: `Local Ollama returned HTTP ${response.status}.`,
          models: [],
        };
      }
      const models = Array.isArray(data?.models)
        ? data.models.map((model) => model.name).filter((name): name is string => Boolean(name))
        : [];
      return {
        available: true,
        status: 'available',
        detail: models.length > 0
          ? `${models.length} local model(s) ready.`
          : 'Ollama is reachable, but no local models are installed.',
        models,
      };
    } catch {
      return {
        available: false,
        status: 'unavailable',
        detail: 'Local Ollama service is not running or did not respond before the timeout.',
        models: [],
      };
    }
  }

  public async testConnection(model: string = 'llama3.2:3b'): Promise<ProviderConnectionResult> {
    const started = Date.now();
    const failure = (detail: string): ProviderConnectionResult => ({
      ok: false,
      providerId: this.id,
      providerName: this.name,
      model,
      detail,
      latencyMs: Date.now() - started,
    });

    if (!isAllowedLocalUrl(this.endpoint)) {
      return failure('Blocked non-local Ollama endpoint.');
    }

    const availability = await this.checkAvailability();
    if (!availability.available) return failure(availability.detail);
    if (!availability.models.includes(model)) {
      return failure(
        availability.models.length > 0
          ? `Model "${model}" is not installed. Installed models: ${availability.models.join(', ')}.`
          : `Model "${model}" is not installed. Install a model in Ollama before testing the connection.`,
      );
    }

    try {
      const { response, data } = await this.fetchJson<OllamaChatResult>(
        this.apiUrl('/api/chat'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: 'Reply with OK.' }],
            stream: false,
            options: { num_predict: 1 },
          }),
        },
        120_000,
      );
      if (!response.ok) return failure(`Local Ollama returned HTTP ${response.status} while testing the model.`);
      if (!data?.message?.content?.trim()) return failure('The selected local model returned an empty response.');
      return {
        ok: true,
        providerId: this.id,
        providerName: this.name,
        model,
        detail: `Verified Ollama model "${model}" with a successful generation.`,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      const reason = error instanceof Error && error.name === 'AbortError'
        ? 'the model did not respond before the 120-second timeout'
        : error instanceof Error ? error.message : String(error);
      return failure(`Ollama model test failed: ${reason}`);
    }
  }

  public async sendMessage(params: ProviderSendParams): Promise<ProviderResponse> {
    if (!isAllowedLocalUrl(this.endpoint)) {
      throw new Error('Blocked non-local Ollama endpoint.');
    }

    const messages = [
      { role: 'system', content: params.systemInstruction },
      ...params.history.slice(-10).map((message) => ({
        role: message.role === 'assistant' ? 'assistant' : 'user',
        content: message.content,
      })),
      { role: 'user', content: params.userMessage },
    ];

    const { response, data } = await this.fetchJson<OllamaChatResult>(this.apiUrl('/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: params.model, messages, stream: false }),
    }, 120_000);
    if (!response.ok) throw new Error(`Local Ollama error (${response.status}).`);
    return {
      text: data?.message?.content?.trim() || '',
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
    const { response, data } = await this.fetchJson<OllamaChatResult>(this.apiUrl('/api/chat'), {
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
    if (!response.ok) throw new Error(`Local Ollama vision error (${response.status}).`);
    return {
      text: data?.message?.content?.trim() || '',
      providerId: this.id,
      providerName: this.name,
      modelUsed: params.model,
      thinkingLevel: null,
    };
  }
}
