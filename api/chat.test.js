import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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

function makeHandler({ fetchImpl, rateLimiter = async () => ({ limited: false }), env } = {}) {
  return createChatHandler({
    fetchImpl: fetchImpl || (async () => new Response(JSON.stringify({
      output: [{
        type: 'message',
        content: [{ type: 'output_text', text: 'Mina focuses on backend engineering.' }],
      }],
    }), { status: 200 })),
    rateLimiter,
    env: env || { OPENAI_API_KEY: 'test-only-key' },
  });
}

test('sends bounded portfolio-grounded history to the Responses API without exposing the key', async () => {
  let outgoingUrl;
  let outgoingOptions;
  const handler = makeHandler({
    fetchImpl: async (url, options) => {
      outgoingUrl = url;
      outgoingOptions = options;
      return new Response(JSON.stringify({
        output: [{
          type: 'message',
          content: [{ type: 'output_text', text: 'NOTELY uses rotating refresh tokens.' }],
        }],
      }), { status: 200 });
    },
  });

  const response = await handler(makeRequest({
    language: 'en',
    messages: [
      { role: 'assistant', content: 'Welcome.' },
      { role: 'user', content: 'Explain NOTELY authentication.' },
    ],
  }));
  const payload = JSON.parse(outgoingOptions.body);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.reply, 'NOTELY uses rotating refresh tokens.');
  assert.equal(result.topic, 'notely');
  assert.equal(outgoingUrl, 'https://api.openai.com/v1/responses');
  assert.equal(payload.model, 'gpt-5.4-mini');
  assert.equal(payload.store, false);
  assert.equal(payload.input.at(-1).content, 'Explain NOTELY authentication.');
  assert.match(payload.instructions, /Spring Boot is a current learning area/);
  assert.match(payload.instructions, /secure cookies, MongoDB sessions, CAPTCHA/);
  assert.doesNotMatch(JSON.stringify(result), /test-only-key/);
  assert.equal(outgoingOptions.headers.Authorization, 'Bearer test-only-key');
});

test('preserves Arabic input and returns a localized-topic category', async () => {
  const handler = makeHandler({
    fetchImpl: async (_url, options) => {
      const payload = JSON.parse(options.body);
      assert.equal(payload.input.at(-1).content, 'إزاي أتواصل مع مينا؟');
      return new Response(JSON.stringify({
        output: [{
          type: 'message',
          content: [{ type: 'output_text', text: 'يمكنك التواصل مع مينا عبر البريد الإلكتروني.' }],
        }],
      }), { status: 200 });
    },
  });
  const response = await handler(makeRequest({
    language: 'ar',
    messages: [{ role: 'user', content: 'إزاي أتواصل مع مينا؟' }],
  }));
  const result = await response.json();
  const secondRequest = makeRequest({
    language: 'ar',
    messages: [{ role: 'user', content: 'أخبرني عن مينا' }],
  });
  const capturedLanguage = await makeHandler({
    fetchImpl: async (_url, options) => {
      assert.match(JSON.parse(options.body).instructions, /current interface language is Arabic/);
      return new Response(JSON.stringify({
        output: [{
          type: 'message',
          content: [{ type: 'output_text', text: 'مينا مطور ويب يركز على Backend.' }],
        }],
      }), { status: 200 });
    },
  })(secondRequest);

  assert.equal(result.topic, 'contact');
  assert.match(result.reply, /التواصل/);
  assert.equal(capturedLanguage.status, 200);
});

test('sends only the six most recent valid conversation messages', async () => {
  let inputLength;
  const handler = makeHandler({
    fetchImpl: async (_url, options) => {
      inputLength = JSON.parse(options.body).input.length;
      return new Response(JSON.stringify({
        output: [{
          type: 'message',
          content: [{ type: 'output_text', text: 'Here is a concise answer.' }],
        }],
      }), { status: 200 });
    },
  });
  const messages = Array.from({ length: 8 }, (_, index) => ({
    role: index % 2 === 0 ? 'assistant' : 'user',
    content: `Turn ${index + 1}`,
  }));
  const response = await handler(makeRequest({ messages }));

  assert.equal(response.status, 200);
  assert.equal(inputLength, 6);
});

test('rejects invalid origin and oversized input before contacting OpenAI', async () => {
  let called = false;
  const handler = makeHandler({
    fetchImpl: async () => {
      called = true;
      return new Response('{}', { status: 200 });
    },
  });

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

  assert.equal(originResponse.status, 403);
  assert.equal(oversizedResponse.status, 413);
  assert.equal(called, false);
});

test('returns a generic API failure without forwarding upstream error details', async () => {
  const handler = makeHandler({
    fetchImpl: async () => new Response(JSON.stringify({
      error: { message: 'private upstream detail and test-only-key' },
    }), { status: 500 }),
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));
  const result = await response.json();

  assert.equal(response.status, 502);
  assert.doesNotMatch(JSON.stringify(result), /private upstream detail|test-only-key/);
});

test('returns a timeout response for a timed-out model request', async () => {
  const timeout = new DOMException('Request timed out', 'TimeoutError');
  const handler = makeHandler({ fetchImpl: async () => { throw timeout; } });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));

  assert.equal(response.status, 504);
});

test('fails closed when the OpenAI key or production shared limiter is missing', async () => {
  let openAiCalled = false;
  const missingKeyHandler = makeHandler({
    env: {},
    fetchImpl: async () => {
      openAiCalled = true;
      return new Response('{}', { status: 200 });
    },
  });
  const missingKeyResponse = await missingKeyHandler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));
  const missingLimiterHandler = createChatHandler({
    env: { OPENAI_API_KEY: 'test-only-key', VERCEL: '1' },
    fetchImpl: async () => {
      openAiCalled = true;
      return new Response('{}', { status: 200 });
    },
  });
  const missingLimiterResponse = await missingLimiterHandler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));

  assert.equal(missingKeyResponse.status, 503);
  assert.equal(missingLimiterResponse.status, 503);
  assert.equal(openAiCalled, false);
});

test('returns 429 with Retry-After when the limiter denies a request', async () => {
  const handler = makeHandler({
    rateLimiter: async () => ({ limited: true, retryAfter: 120 }),
    fetchImpl: async () => {
      throw new Error('OpenAI should not be called for a limited request.');
    },
  });
  const response = await handler(makeRequest({
    messages: [{ role: 'user', content: 'Tell me about Mina.' }],
  }));

  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '120');
});

test('applies the local fixed-window rate limit when not running on Vercel', async () => {
  const clientIp = `test-${randomUUID()}`;
  const request = makeRequest(
    { messages: [{ role: 'user', content: 'Tell me about Mina.' }] },
    { 'X-Forwarded-For': clientIp },
  );
  const results = [];

  for (let index = 0; index < 11; index += 1) {
    results.push(await consumeRateLimit(request, { env: {}, now: 1_000 }));
  }

  assert.equal(results.filter((result) => result.limited).length, 1);
  assert.equal(results.at(-1).limited, true);
});

test('documents the unknown-information, unrelated-question, and bilingual behavior in server instructions', () => {
  assert.match(assistantInstructions, /English or Arabic/);
  assert.match(assistantInstructions, /not currently listed in the portfolio/);
  assert.match(assistantInstructions, /unrelated topics/);
  assert.match(assistantInstructions, /No employment history/);
});
