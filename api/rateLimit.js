import { createHash } from 'node:crypto';

const WINDOW_SECONDS = 10 * 60;
const MAX_REQUESTS = 10;
const MAX_LOCAL_BUCKETS = 5000;
const localBuckets = new Map();

const RATE_LIMIT_SCRIPT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
return {count, redis.call("TTL", KEYS[1])}
`;

export class RateLimitUnavailableError extends Error {
  constructor() {
    super('Shared rate limiting is not available.');
    this.name = 'RateLimitUnavailableError';
  }
}

function getClientIdentity(request) {
  const address = request.headers.get('x-vercel-forwarded-for')
    || request.headers.get('x-forwarded-for')
    || request.headers.get('x-real-ip')
    || 'unknown';
  const clientIp = address.split(',')[0].trim() || 'unknown';

  return createHash('sha256').update(clientIp).digest('hex');
}

function consumeLocalLimit(identity, now) {
  let bucket = localBuckets.get(identity);

  if (!bucket || bucket.expiresAt <= now) {
    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      for (const [key, value] of localBuckets) {
        if (value.expiresAt <= now) localBuckets.delete(key);
      }
    }

    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      const oldest = [...localBuckets.entries()]
        .reduce((previous, current) => current[1].expiresAt < previous[1].expiresAt ? current : previous);
      localBuckets.delete(oldest[0]);
    }

    bucket = { count: 0, expiresAt: now + WINDOW_SECONDS * 1000 };
    localBuckets.set(identity, bucket);
  }

  if (bucket.count >= MAX_REQUESTS) {
    return {
      limited: true,
      retryAfter: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
    };
  }

  bucket.count += 1;
  return {
    limited: false,
    retryAfter: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
  };
}

export async function consumeRateLimit(
  request,
  { fetchImpl = globalThis.fetch, env = process.env, now = Date.now() } = {},
) {
  const identity = getClientIdentity(request);
  const redisUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (Boolean(redisUrl) !== Boolean(redisToken)) {
    throw new RateLimitUnavailableError();
  }

  if (!redisUrl) {
    if (env.VERCEL) throw new RateLimitUnavailableError();
    return consumeLocalLimit(identity, now);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(redisUrl);
  } catch {
    throw new RateLimitUnavailableError();
  }
  if (parsedUrl.protocol !== 'https:') throw new RateLimitUnavailableError();

  const key = `ask-mina:rate:${identity}`;
  let response;
  try {
    response = await fetchImpl(redisUrl.replace(/\/+$/, ''), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redisToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        'EVAL',
        RATE_LIMIT_SCRIPT,
        '1',
        key,
        String(WINDOW_SECONDS),
      ]),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    throw new RateLimitUnavailableError();
  }

  if (!response.ok) throw new RateLimitUnavailableError();

  let result;
  try {
    result = await response.json();
  } catch {
    throw new RateLimitUnavailableError();
  }

  const count = Number(result?.result?.[0]);
  const retryAfter = Number(result?.result?.[1]);
  if (result?.error || !Number.isFinite(count) || !Number.isFinite(retryAfter)) {
    throw new RateLimitUnavailableError();
  }

  return {
    limited: count > MAX_REQUESTS,
    retryAfter: Math.max(1, retryAfter),
  };
}
