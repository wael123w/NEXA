import type { ChatMessage, Language } from '../../shared/schemas';

export interface ProviderSendParams {
  model: string;
  systemInstruction: string;
  history: ChatMessage[];
  userMessage: string;
  highThinking?: boolean;
  language?: Language;
}

export interface ProviderImageParams extends ProviderSendParams {
  imageDataUrl: string;
}

export interface ProviderResponse {
  text: string;
  providerId: string;
  providerName: string;
  modelUsed: string;
  thinkingLevel: string | null;
}

export interface ProviderConnectionResult {
  ok: boolean;
  providerId: string;
  providerName: string;
  model: string;
  detail: string;
  latencyMs: number;
}

export interface ProviderAvailability {
  available: boolean;
  status: 'available' | 'unavailable' | 'degraded' | 'unconfigured';
  detail: string;
  models: string[];
}

export interface IAiProvider {
  readonly id: string;
  readonly name: string;
  readonly category: 'local' | 'online_free_tier' | 'cloud_managed';
  sendMessage(params: ProviderSendParams): Promise<ProviderResponse>;
  analyzeImage(params: ProviderImageParams): Promise<ProviderResponse>;
  testConnection(model?: string): Promise<ProviderConnectionResult>;
  getModels(): Promise<string[]>;
  checkAvailability(): Promise<ProviderAvailability>;
}
