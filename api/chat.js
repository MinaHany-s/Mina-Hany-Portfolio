import { GoogleGenAI } from '@google/genai';
import { assistantInstructions } from './assistantKnowledge.js';
import { consumeRateLimit } from './rateLimit.js';

export const MAX_REQUEST_BYTES = 16_000;
const MAX_USER_MESSAGE_CHARS = 1200;
const MAX_ASSISTANT_MESSAGE_CHARS = 3500;
const MAX_HISTORY_MESSAGES = 6;
const MAX_SUBMITTED_MESSAGES = 20;
const GEMINI_TIMEOUT_MS = 20_000;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MODEL_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/;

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

function getResponseLanguage(question, interfaceLanguage) {
  if (/[\u0600-\u06FF]/.test(question)) return 'Arabic';
  if (/[A-Za-z]/.test(question)) return 'English';
  return interfaceLanguage;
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

function getRetryAfter(error) {
  const retryAfter = error?.headers?.get?.('retry-after')
    || error?.response?.headers?.get?.('retry-after');
  if (!retryAfter) return undefined;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds > 0) return String(Math.ceil(seconds));

  const retryAt = Date.parse(retryAfter);
  if (!Number.isFinite(retryAt)) return undefined;
  return String(Math.max(1, Math.ceil((retryAt - Date.now()) / 1000)));
}

function providerErrorResponse(error) {
  const status = Number(error?.status);
  const retryAfter = getRetryAfter(error);
  let responseStatus = 502;
  let code = 'GEMINI_ERROR';

  if (status === 400) {
    responseStatus = 400;
    code = 'GEMINI_INVALID_REQUEST';
  } else if (status === 403) {
    responseStatus = 503;
    code = 'GEMINI_PERMISSION_DENIED';
  } else if (status === 429) {
    responseStatus = 429;
    code = 'GEMINI_RATE_LIMITED';
  } else if (status === 404) {
    responseStatus = 503;
    code = 'GEMINI_MODEL_UNAVAILABLE';
  } else if (status === 503) {
    responseStatus = 503;
    code = 'GEMINI_UNAVAILABLE';
  } else if (status >= 500) {
    code = 'GEMINI_PROVIDER_ERROR';
  } else if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
    responseStatus = 504;
    code = 'GEMINI_TIMEOUT';
  } else if (!Number.isFinite(status)) {
    code = 'GEMINI_NETWORK_ERROR';
  }

  console.error('[ask-mina] Gemini request failed.', {
    status: Number.isFinite(status) ? status : undefined,
    code,
  });
  return jsonResponse(
    { error: 'The assistant is temporarily unavailable.', code },
    responseStatus,
    retryAfter && responseStatus === 429 ? { 'Retry-After': retryAfter } : {},
  );
}

export function createChatHandler({
  clientFactory = (apiKey, requestSignal) => new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: GEMINI_TIMEOUT_MS,
      retryOptions: { attempts: 1 },
      fetch: (input, options = {}) => {
        const signals = [options.signal, requestSignal].filter(Boolean);
        return globalThis.fetch(input, signals.length
          ? { ...options, signal: AbortSignal.any(signals) }
          : options);
      },
    },
  }),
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
    const interfaceLanguage = body?.language === 'ar' ? 'Arabic' : 'English';
    const responseLanguage = getResponseLanguage(
      messages[messages.length - 1].content,
      interfaceLanguage,
    );

    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      console.error('[ask-mina] GEMINI_API_KEY is not configured.');
      return jsonResponse({
        error: 'The assistant is not configured yet.',
        code: 'MISSING_GEMINI_API_KEY',
      }, 503);
    }

    const model = (env.GEMINI_MODEL ?? DEFAULT_GEMINI_MODEL).trim();
    if (!MODEL_NAME_PATTERN.test(model)) {
      console.error('[ask-mina] GEMINI_MODEL configuration is invalid.');
      return jsonResponse({
        error: 'The assistant is not configured correctly.',
        code: 'INVALID_GEMINI_MODEL',
      }, 500);
    }

    let limit;
    try {
      limit = await rateLimiter(request);
    } catch {
      console.error('[ask-mina] Rate limiter failed.');
      return jsonResponse({ error: 'The assistant is temporarily unavailable.' }, 503);
    }

    if (limit.limited) {
      return jsonResponse(
        { error: 'Rate limit reached.' },
        429,
        { 'Retry-After': String(limit.retryAfter) },
      );
    }

    let result;
    try {
      const client = clientFactory(apiKey, request.signal);
      result = await client.models.generateContent({
        model,
        contents: messages.map(({ role, content }) => ({
          role: role === 'assistant' ? 'model' : 'user',
          parts: [{ text: content }],
        })),
        config: {
          systemInstruction: `${assistantInstructions}\n\nThe latest visitor message is primarily in ${responseLanguage}. Respond naturally in ${responseLanguage} unless the visitor explicitly requests another language. The interface language is ${interfaceLanguage} and is only a fallback when the message language is unclear. For Arabic, use Arabic script and always refer to Mina using masculine Arabic grammar (e.g., هو، مطوّر، خريج، مهتم، يعمل/بيشتغل).`,
          maxOutputTokens: 500,
        },
      });
    } catch (error) {
      if (request.signal?.aborted) return jsonResponse({ error: 'Request cancelled.' }, 499);
      return providerErrorResponse(error);
    }

    const reply = typeof result?.text === 'string' ? result.text.trim() : '';
    if (!reply) {
      console.error('[ask-mina] Gemini response did not contain text.');
      return jsonResponse({
        error: 'The assistant could not create a response.',
        code: 'EMPTY_GEMINI_RESPONSE',
      }, 502);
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
