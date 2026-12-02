import { assistantInstructions } from './assistantKnowledge.js';
import { consumeRateLimit, RateLimitUnavailableError } from './rateLimit.js';

export const MAX_REQUEST_BYTES = 16_000;
const MAX_USER_MESSAGE_CHARS = 1200;
const MAX_ASSISTANT_MESSAGE_CHARS = 3500;
const MAX_HISTORY_MESSAGES = 6;
const MAX_SUBMITTED_MESSAGES = 20;
const OPENAI_TIMEOUT_MS = 20_000;
const OPENAI_ENDPOINT = 'https://api.openai.com/v1/responses';
const OPENAI_MODEL = 'gpt-5.4-mini';

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function readBoundedBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return { text: '', oversized: false };

  const decoder = new TextDecoder();
  let text = '';
  let bytesRead = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytesRead += value.byteLength;
    if (bytesRead > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return { text: '', oversized: true };
    }
    text += decoder.decode(value, { stream: true });
  }

  text += decoder.decode();
  return { text, oversized: false };
}

function getTopic(question) {
  const text = question.toLocaleLowerCase();
  if (/notely|authentication|auth|backend architecture|نوتلي|المصادقة|الباك.?إند/.test(text)) return 'notely';
  if (/skill|technology|tech stack|java|spring|backend|frontend|مهار|تقني|جافا|سبرينغ/.test(text)) return 'skills';
  if (/contact|email|linkedin|github|تواصل|اتصال|البريد/.test(text)) return 'contact';
  if (/project|cinemato|quiz|مشروع|مشاريع|سينماتو/.test(text)) return 'projects';
  return 'general';
}

function validateMessages(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_SUBMITTED_MESSAGES) {
    return null;
  }

  const messages = [];
  for (const item of value) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant') || typeof item.content !== 'string') {
      return null;
    }
    const content = item.content.trim();
    const maxLength = item.role === 'user' ? MAX_USER_MESSAGE_CHARS : MAX_ASSISTANT_MESSAGE_CHARS;
    if (!content || content.length > maxLength) return null;
    messages.push({ role: item.role, content });
  }

  if (messages[messages.length - 1].role !== 'user') return null;
  return messages.slice(-MAX_HISTORY_MESSAGES);
}

function extractOutputText(result) {
  return (result?.output || [])
    .filter((item) => item?.type === 'message')
    .flatMap((item) => item.content || [])
    .map((item) => item?.type === 'output_text' ? item.text : item?.type === 'refusal' ? item.refusal : '')
    .filter(Boolean)
    .join('\n')
    .trim();
}

export function createChatHandler({
  fetchImpl = globalThis.fetch,
  rateLimiter = consumeRateLimit,
  env = process.env,
} = {}) {
  return async function handleChatRequest(request) {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
    }

    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    if (origin) {
      let parsedOrigin;
      try {
        parsedOrigin = new URL(origin);
      } catch {
        return jsonResponse({ error: 'Request origin is not allowed.' }, 403);
      }
      const requestProtocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim()
        || new URL(request.url).protocol.slice(0, -1);
      if (
        !host
        || parsedOrigin.host.toLowerCase() !== host.toLowerCase()
        || parsedOrigin.protocol.slice(0, -1) !== requestProtocol
      ) {
        return jsonResponse({ error: 'Request origin is not allowed.' }, 403);
      }
    }

    const contentType = request.headers.get('content-type') || '';
    if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
      return jsonResponse({ error: 'Content-Type must be application/json.' }, 415);
    }

    const contentLength = Number(request.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return jsonResponse({ error: 'Request is too large.' }, 413);
    }

    let bodyText;
    try {
      const body = await readBoundedBody(request);
      if (body.oversized) return jsonResponse({ error: 'Request is too large.' }, 413);
      bodyText = body.text;
    } catch {
      return jsonResponse({ error: 'Request body could not be read.' }, 400);
    }

    let body;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
    }

    const messages = validateMessages(body?.messages);
    if (!messages) {
      return jsonResponse({ error: 'A valid conversation is required.' }, 400);
    }
    const responseLanguage = body?.language === 'ar' ? 'Arabic' : 'English';

    const apiKey = env.OPENAI_API_KEY;
    if (!apiKey) {
      return jsonResponse({ error: 'The assistant is not configured yet.' }, 503);
    }

    let limit;
    try {
      limit = await rateLimiter(request, { env });
    } catch (error) {
      if (!(error instanceof RateLimitUnavailableError)) {
        console.error('[ask-mina] Rate limiter failed.');
      } else {
        console.error('[ask-mina] Shared rate limiter is unavailable.');
      }
      return jsonResponse({ error: 'The assistant is temporarily unavailable.' }, 503);
    }

    if (limit.limited) {
      return jsonResponse(
        { error: 'Rate limit reached.' },
        429,
        { 'Retry-After': String(limit.retryAfter) },
      );
    }

    let upstream;
    try {
      const timeoutSignal = AbortSignal.timeout(OPENAI_TIMEOUT_MS);
      const signal = request.signal
        ? AbortSignal.any([request.signal, timeoutSignal])
        : timeoutSignal;

      upstream = await fetchImpl(OPENAI_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: OPENAI_MODEL,
          reasoning: { effort: 'none' },
          instructions: `${assistantInstructions}\n\nThe current interface language is ${responseLanguage}. Use it only as a fallback when the visitor's message does not establish a language.`,
          input: messages,
          max_output_tokens: 500,
          store: false,
        }),
        signal,
      });
    } catch (error) {
      if (request.signal?.aborted) return jsonResponse({ error: 'Request cancelled.' }, 499);
      if (error?.name === 'TimeoutError') {
        return jsonResponse({ error: 'The assistant took too long to respond.' }, 504);
      }
      console.error('[ask-mina] OpenAI request failed.');
      return jsonResponse({ error: 'The assistant is temporarily unavailable.' }, 502);
    }

    if (!upstream.ok) {
      console.error(`[ask-mina] OpenAI returned HTTP ${upstream.status}.`);
      return jsonResponse({ error: 'The assistant is temporarily unavailable.' }, 502);
    }

    let result;
    try {
      result = await upstream.json();
    } catch {
      console.error('[ask-mina] OpenAI returned an invalid response.');
      return jsonResponse({ error: 'The assistant returned an invalid response.' }, 502);
    }

    const reply = extractOutputText(result);
    if (!reply) {
      console.error('[ask-mina] OpenAI response did not contain text.');
      return jsonResponse({ error: 'The assistant could not create a response.' }, 502);
    }

    const lastQuestion = messages[messages.length - 1].content;
    return jsonResponse({
      reply,
      topic: getTopic(lastQuestion),
    });
  };
}

export default {
  fetch: createChatHandler(),
};
