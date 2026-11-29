import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AppSettingsSchema } from '../shared/schemas';
import { getRegisteredProviders, testAiConnection } from './aiManager';
import { isAllowedLocalUrl, OllamaProvider } from './providers/ollamaProvider';

async function startOllamaStub(installedModels: string[]): Promise<{ endpoint: string; server: Server; calls: string[] }> {
  const calls: string[] = [];
  const server = createServer(async (request, response) => {
    if (request.url === '/api/tags') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ models: installedModels.map((name) => ({ name })) }));
      return;
    }
    if (request.url === '/api/chat' && request.method === 'POST') {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { model: string };
      calls.push(body.model);
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ message: { content: 'OK' } }));
      return;
    }
    response.writeHead(404);
    response.end();
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address() as AddressInfo;
  return { endpoint: `http://127.0.0.1:${address.port}`, server, calls };
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test('AI Provider Manager registers unified Gemini, CodeCraft, and Ollama providers', async () => {
  const settings = AppSettingsSchema.parse({});
  const providers = getRegisteredProviders(settings);
  assert.equal(providers.length, 3);
  assert.ok(providers.some((provider) => provider.id === 'codecraft-api'));
  for (const provider of providers) {
    assert.equal(typeof provider.sendMessage, 'function');
    assert.equal(typeof provider.analyzeImage, 'function');
    assert.equal(typeof provider.testConnection, 'function');
    assert.equal(typeof provider.getModels, 'function');
    assert.equal(typeof provider.checkAvailability, 'function');
    assert.ok(Array.isArray(await provider.getModels()));
  }
});

test('Local Ollama URL validation blocks remote SSRF hosts and accepts loopback forms', () => {
  assert.equal(isAllowedLocalUrl('http://127.0.0.1:11434'), true);
  assert.equal(isAllowedLocalUrl('http://127.20.30.40:11434'), true);
  assert.equal(isAllowedLocalUrl('http://localhost:11434'), true);
  assert.equal(isAllowedLocalUrl('http://[::1]:11434'), true);
  assert.equal(isAllowedLocalUrl('http://127.attacker.example:11434'), false);
  assert.equal(isAllowedLocalUrl('http://127.0.0.1.evil.example:11434'), false);
  assert.equal(AppSettingsSchema.safeParse({ localEndpoint: 'http://127.attacker.example:11434' }).success, false);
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

test('Ollama connection test rejects a selected model that is not installed', async () => {
  const stub = await startOllamaStub(['small-model:latest']);
  try {
    const provider = new OllamaProvider(stub.endpoint);
    const result = await provider.testConnection('missing-model:latest');
    assert.equal(result.ok, false);
    assert.match(result.detail, /not installed/);
    assert.deepEqual(stub.calls, []);
  } finally {
    await closeServer(stub.server);
  }
});

test('Ollama connection test performs a generation using the selected installed model', async () => {
  const stub = await startOllamaStub(['small-model:latest']);
  try {
    const provider = new OllamaProvider(stub.endpoint);
    const result = await provider.testConnection('small-model:latest');
    assert.equal(result.ok, true);
    assert.match(result.detail, /successful generation/);
    assert.deepEqual(stub.calls, ['small-model:latest']);
  } finally {
    await closeServer(stub.server);
  }
});
