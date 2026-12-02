import assert from 'node:assert/strict';
import test from 'node:test';
import { assistantInstructions } from './assistantKnowledge.js';
import { createChatHandler, MAX_REQUEST_BYTES } from './chat.js';
import { consumeRateLimit } from './rateLimit.js';

function makeRequest(body, extraHeaders = {}) {
  return new Request('https://portfolio.example/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Host: 'portfolio.example',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

function makeHandler({ generateContent, rateLimiter, env } = {}) {
  const calls = [];
  const handler = createChatHandler({
    clientFactory: (apiKey) => {
      calls.push({ apiKey });
      return {
        models: {
          generateContent: async (request) => {
            calls.at(-1).request = request;
            return generateContent
              ? generateContent(request)
              : { text: 'Mina focuses on backend engineering.' };
          },
        },
      };
    },
    rateLimiter: rateLimiter || (async () => ({ limited: false })),
    env: env || { GEMINI_API_KEY: 'test-only-key' },
  });
  return { handler, calls };
}

function makeGeminiError(status, headers) {
  const error = new Error('private provider detail');
  error.status = status;
  if (headers) error.headers = new Headers(headers);
  return error;
}

test('generates a grounded English response with Gemini and its SDK content format', async () => {
  const { handler, calls } = makeHandler({
    generateContent: async () => ({ text: 'NOTELY uses rotating refresh tokens.' }),
  });
  const response = await handler(makeRequest({
    language: 'en',
    messages: [
      { role: 'assistant', content: 'Welcome.' },
      { role: 'user', content: 'Explain NOTELY authentication.' },
    ],
  }));
  const result = await response.json();
  const { request, apiKey } = calls[0];

  assert.equal(response.status, 200);
  assert.equal(result.reply, 'NOTELY uses rotating refresh tokens.');
  assert.equal(result.topic, 'notely');
  assert.equal(apiKey, 'test-only-key');
  assert.equal(request.model, 'gemini-3.5-flash-lite');
  assert.equal(request.contents[0].role, 'model');
  assert.equal(request.contents[0].parts[0].text, 'Welcome.');
  assert.equal(request.contents[1].role, 'user');
  assert.equal(request.contents[1].parts[0].text, 'Explain NOTELY authentication.');
  assert.equal(request.config.maxOutputTokens, 500);
  assert.match(request.config.systemInstruction, /You are Ask Mina AI/);
  assert.match(request.config.systemInstruction, /rotating refresh-token authentication/);
  assert.match(request.config.systemInstruction, /https:\/\/github\.com\/MinaHany-s\/NOTELY/);
  assert.doesNotMatch(JSON.stringify(result), /test-only-key/);
});

test('preserves Arabic conversation content and provides Arabic response language context', async () => {
  const { handler, calls } = makeHandler({
    generateContent: async () => ({ text: 'مينا مطور ويب يركز على Backend.' }),
  });
  const response = await handler(makeRequest({
    language: 'ar',
    messages: [{ role: 'user', content: 'إزاي أتواصل مع مينا؟' }],
  }));
  const result = await response.json();
  const request = calls[0].request;
  await handler(makeRequest({
    language: 'ar',
    messages: [{ role: 'user', content: 'Tell me about NOTELY.' }],
  }));
  const englishRequest = calls[1].request;

  assert.equal(response.status, 200);
  assert.equal(result.topic, 'contact');
  assert.match(result.reply, /مينا/);
  assert.equal(request.contents[0].parts[0].text, 'إزاي أتواصل مع مينا؟');
  assert.match(request.config.systemInstruction, /latest visitor message is primarily in Arabic/);
  assert.match(request.config.systemInstruction, /For Arabic, use Arabic script/);
  assert.match(request.config.systemInstruction, /masculine Arabic grammar/);
  assert.match(englishRequest.config.systemInstruction, /latest visitor message is primarily in English/);
  assert.match(englishRequest.config.systemInstruction, /interface language is Arabic/);
});

test('limits Gemini conversation history to the six most recent valid messages', async () => {
  const { handler, calls } = makeHandler();
  const messages = Array.from({ length: 8 }, (_, index) => ({
    role: index % 2 === 0 ? 'assistant' : 'user',
    content: `Turn ${index + 1}`,
  }));
  const response = await handler(makeRequest({ messages }));

  assert.equal(response.status, 200);
  assert.equal(calls[0].request.contents.length, 6);
  assert.equal(calls[0].request.contents[0].parts[0].text, 'Turn 3');
  assert.equal(calls[0].request.contents.at(-1).parts[0].text, 'Turn 8');
});

test('rejects invalid origins, oversized requests, and malformed message bodies', async () => {
  const { handler, calls } = makeHandler();
  const originResponse = await handler(makeRequest(
    { messages: [{ role: 'user', content: 'Hello' }] },
    { Origin: 'https://another-site.example' },
  ));
  const oversizedResponse = await handler(new Request('https://portfolio.example/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Host: 'portfolio.example',
      'Content-Length': String(MAX_REQUEST_BYTES + 1),
    },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
  }));
  const invalidBodyResponse = await handler(makeRequest({ messages: [{ role: 'system', content: 'no' }] }));

  assert.equal(originResponse.status, 403);
  assert.equal(oversizedResponse.status, 413);
  assert.equal(invalidBodyResponse.status, 400);
  assert.equal(calls.length, 0);
});

test('returns a diagnostic when Gemini API key is missing', async () => {
  const { handler, calls } = makeHandler({ env: {} });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));
  const result = await response.json();

  assert.equal(response.status, 503);
  assert.equal(result.code, 'MISSING_GEMINI_API_KEY');
  assert.equal(calls.length, 0);
});

test('rejects invalid Gemini model configuration before calling the SDK', async () => {
  const { handler, calls } = makeHandler({
    env: { GEMINI_API_KEY: 'test-only-key', GEMINI_MODEL: 'not a valid model name' },
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Hello' }],
  }));
  const result = await response.json();

  assert.equal(response.status, 500);
  assert.equal(result.code, 'INVALID_GEMINI_MODEL');
  assert.equal(calls.length, 0);
});

test('uses a valid GEMINI_MODEL override', async () => {
  const { handler, calls } = makeHandler({
    env: { GEMINI_API_KEY: 'test-only-key', GEMINI_MODEL: 'gemini-2.5-flash' },
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Hello' }],
  }));

  assert.equal(response.status, 200);
  assert.equal(calls[0].request.model, 'gemini-2.5-flash');
});

test('maps Gemini 400 and 403 errors to safe response categories', async () => {
  for (const [providerStatus, expectedStatus, expectedCode] of [
    [400, 400, 'GEMINI_INVALID_REQUEST'],
    [403, 503, 'GEMINI_PERMISSION_DENIED'],
  ]) {
    const { handler } = makeHandler({
      generateContent: async () => { throw makeGeminiError(providerStatus); },
    });
    const response = await handler(makeRequest({
      messages: [{ role: 'user', content: 'Hello' }],
    }));
    const result = await response.json();

    assert.equal(response.status, expectedStatus);
    assert.equal(result.code, expectedCode);
    assert.doesNotMatch(JSON.stringify(result), /private provider detail/);
  }
});

test('returns Gemini 429 with Retry-After when supplied by the provider', async () => {
  const { handler } = makeHandler({
    generateContent: async () => {
      throw makeGeminiError(429, { 'Retry-After': '37' });
    },
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Hello' }],
  }));

  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '37');
  assert.equal((await response.json()).code, 'GEMINI_RATE_LIMITED');
});

test('handles Gemini model-not-found and service-unavailable errors explicitly', async () => {
  for (const [providerStatus, expectedStatus, expectedCode] of [
    [404, 503, 'GEMINI_MODEL_UNAVAILABLE'],
    [500, 502, 'GEMINI_PROVIDER_ERROR'],
    [503, 503, 'GEMINI_UNAVAILABLE'],
  ]) {
    const { handler } = makeHandler({
      generateContent: async () => { throw makeGeminiError(providerStatus); },
    });
    const response = await handler(makeRequest({
      messages: [{ role: 'user', content: 'Hello' }],
    }));

    assert.equal(response.status, expectedStatus);
    assert.equal((await response.json()).code, expectedCode);
  }
});

test('handles provider timeouts and network failures distinctly', async () => {
  for (const [error, expectedStatus, expectedCode] of [
    [new DOMException('Request timed out', 'TimeoutError'), 504, 'GEMINI_TIMEOUT'],
    [new TypeError('network disconnected'), 502, 'GEMINI_NETWORK_ERROR'],
  ]) {
    const { handler } = makeHandler({
      generateContent: async () => { throw error; },
    });
    const response = await handler(makeRequest({
      messages: [{ role: 'user', content: 'Hello' }],
    }));

    assert.equal(response.status, expectedStatus);
    assert.equal((await response.json()).code, expectedCode);
  }
});

test('returns 429 with Retry-After when the in-memory limiter denies a request', async () => {
  const { handler, calls } = makeHandler({
    rateLimiter: async () => ({ limited: true, retryAfter: 120 }),
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));

  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '120');
  assert.equal(calls.length, 0);
});

test('allows 10 requests per IP and limits the 11th', () => {
  const request = makeRequest(
    { messages: [{ role: 'user', content: 'Tell me about Mina.' }] },
    { 'X-Forwarded-For': '192.0.2.21' },
  );
  const results = Array.from({ length: 11 }, () => consumeRateLimit(request, { now: 1_000 }));

  assert.equal(results.filter((result) => !result.limited).length, 10);
  assert.equal(results.at(-1).limited, true);
  assert.equal(results.at(-1).retryAfter, 900);
});

test('resets the per-IP rate limit after the 15-minute window expires', () => {
  const request = makeRequest(
    { messages: [{ role: 'user', content: 'Tell me about Mina.' }] },
    { 'X-Forwarded-For': '192.0.2.22' },
  );
  for (let index = 0; index < 10; index += 1) {
    consumeRateLimit(request, { now: 1_000 });
  }

  assert.equal(consumeRateLimit(request, { now: 1_001 }).limited, true);
  assert.equal(consumeRateLimit(request, { now: 901_000 }).limited, false);
});

test('uses a shared fallback bucket when IP information is missing or invalid', () => {
  const requestWithoutIp = makeRequest({ messages: [{ role: 'user', content: 'Hello' }] });
  const requestWithInvalidIp = makeRequest(
    { messages: [{ role: 'user', content: 'Hello' }] },
    { 'X-Forwarded-For': 'not-an-ip' },
  );

  for (let index = 0; index < 10; index += 1) {
    consumeRateLimit(requestWithoutIp, { now: 1_000 });
  }

  assert.equal(consumeRateLimit(requestWithInvalidIp, { now: 1_000 }).limited, true);
});

test('keeps portfolio grounding, identity, bilingual, and honesty rules in server instructions', () => {
  assert.match(assistantInstructions, /You are Ask Mina AI/);
  assert.match(assistantInstructions, /Never claim to be Mina/);
  assert.match(assistantInstructions, /Mina Hany is male/);
  assert.match(assistantInstructions, /masculine Arabic grammar/);
  assert.match(assistantInstructions, /"gender":"Male"/);
  assert.match(assistantInstructions, /Answer the visitor's actual question directly/);
  assert.match(assistantInstructions, /English or Arabic/);
  assert.match(assistantInstructions, /not currently listed in the portfolio/);
  assert.match(assistantInstructions, /No employment history/);
  assert.match(assistantInstructions, /rotating refresh-token authentication/);
  assert.match(assistantInstructions, /CINEMATO/);
  assert.match(assistantInstructions, /Quiz App/);
  assert.match(assistantInstructions, /Spring Boot is a current learning area/);
});
