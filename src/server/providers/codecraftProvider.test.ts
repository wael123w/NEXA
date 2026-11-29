import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { CodeCraftProvider } from './codecraftProvider';

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address() as AddressInfo;
  return `http://127.0.0.1:${address.port}/v1`;
}

test('CodeCraft uses bearer authentication, OpenAI-compatible models and chat endpoints', async () => {
  const previousKey = process.env.CODECRAFT_API_KEY;
  process.env.CODECRAFT_API_KEY = 'cc_test_token';
  const seen: Array<{ url: string | undefined; authorization: string | undefined; body?: Record<string, unknown> }> = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown> : undefined;
    seen.push({ url: request.url, authorization: request.headers.authorization, body });
    response.setHeader('Content-Type', 'application/json');
    if (request.url === '/v1/models') {
      response.end(JSON.stringify({ object: 'list', data: [{ id: 'sample-chat-model' }, { id: 'vision-model' }] }));
      return;
    }
    if (request.url === '/v1/chat/completions') {
      response.end(JSON.stringify({ model: 'sample-chat-model', choices: [{ message: { role: 'assistant', content: 'OK' } }] }));
      return;
    }
    response.statusCode = 404;
    response.end(JSON.stringify({ error: { message: 'not found' } }));
  });
  try {
    const provider = new CodeCraftProvider(await listen(server));
    assert.deepEqual(await provider.getModels(), ['sample-chat-model', 'vision-model']);
    const testResult = await provider.testConnection('sample-chat-model');
    assert.equal(testResult.ok, true);
    assert.match(testResult.detail, /Verified connection/);
    const reply = await provider.sendMessage({
      model: 'sample-chat-model',
      systemInstruction: 'Be helpful.',
      history: [],
      userMessage: 'Hello',
    });
    assert.equal(reply.text, 'OK');
    assert.equal(reply.providerId, 'codecraft-api');
    assert.deepEqual(seen.map((call) => call.url), ['/v1/models', '/v1/chat/completions', '/v1/chat/completions']);
    assert.ok(seen.every((call) => call.authorization === 'Bearer cc_test_token'));
    assert.equal(seen[1]?.body?.model, 'sample-chat-model');
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    if (previousKey === undefined) delete process.env.CODECRAFT_API_KEY;
    else process.env.CODECRAFT_API_KEY = previousKey;
  }
});

test('CodeCraft provider reports missing credentials without making a network request', async () => {
  const previousKey = process.env.CODECRAFT_API_KEY;
  delete process.env.CODECRAFT_API_KEY;
  try {
    const provider = new CodeCraftProvider('http://127.0.0.1:1/v1');
    assert.deepEqual(await provider.getModels(), []);
    assert.equal((await provider.checkAvailability()).status, 'unconfigured');
    assert.equal((await provider.testConnection()).ok, false);
  } finally {
    if (previousKey === undefined) delete process.env.CODECRAFT_API_KEY;
    else process.env.CODECRAFT_API_KEY = previousKey;
  }
});
