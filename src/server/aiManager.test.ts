import test from 'node:test';
import assert from 'node:assert/strict';
import { AppSettingsSchema } from '../shared/schemas';
import { getRegisteredProviders, testAiConnection } from './aiManager';
import { isAllowedLocalUrl } from './providers/ollamaProvider';

test('AI Provider Manager registers unified Gemini and Ollama providers', async () => {
  const settings = AppSettingsSchema.parse({});
  const providers = getRegisteredProviders(settings);
  assert.equal(providers.length, 2);
  for (const p of providers) {
    assert.equal(typeof p.sendMessage, 'function');
    assert.equal(typeof p.analyzeImage, 'function');
    assert.equal(typeof p.testConnection, 'function');
    assert.equal(typeof p.getModels, 'function');
    assert.equal(typeof p.checkAvailability, 'function');
    const models = await p.getModels();
    assert.ok(Array.isArray(models));
  }
});

test('Local Ollama URL validation blocks remote SSRF hosts', () => {
  assert.equal(isAllowedLocalUrl('http://127.0.0.1:11434'), true);
  assert.equal(isAllowedLocalUrl('http://localhost:11434'), true);
  assert.equal(isAllowedLocalUrl('http://169.254.169.254/latest'), false);
  assert.equal(isAllowedLocalUrl('https://evil.example.com'), false);
});

test('testAiConnection reports unavailable cleanly when local provider is unreachable', async () => {
  const settings = AppSettingsSchema.parse({
    aiMode: 'local',
    localEndpoint: 'http://127.0.0.1:19999',
  });
  const result = await testAiConnection(settings, 'local-ollama');
  assert.equal(result.ok, false);
  assert.equal(result.providerId, 'local-ollama');
});
