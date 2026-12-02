import { createHash } from 'node:crypto';
import { isIP } from 'node:net';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 10;
const MAX_LOCAL_BUCKETS = 5000;
const CLEANUP_INTERVAL = 100;
const localBuckets = new Map();
let requestsSinceCleanup = 0;

function getClientIdentity(request) {
  const vercelForwardedFor = request.headers.get('x-vercel-forwarded-for');
  const forwardedIp = vercelForwardedFor !== null
    ? vercelForwardedFor
    : request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip');
  const clientIp = forwardedIp?.split(',')[0].trim();
  const identity = clientIp && isIP(clientIp) ? clientIp : 'unknown';

  return createHash('sha256').update(identity).digest('hex');
}

function cleanupExpiredBuckets(now) {
  for (const [key, bucket] of localBuckets) {
    if (bucket.expiresAt <= now) localBuckets.delete(key);
  }
}

function consumeLocalLimit(identity, now) {
  requestsSinceCleanup += 1;
  if (requestsSinceCleanup >= CLEANUP_INTERVAL) {
    cleanupExpiredBuckets(now);
    requestsSinceCleanup = 0;
  }

  let bucket = localBuckets.get(identity);
  if (!bucket || bucket.expiresAt <= now) {
    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      cleanupExpiredBuckets(now);
    }

    if (localBuckets.size >= MAX_LOCAL_BUCKETS) {
      let oldestKey;
      let oldestExpiry = Infinity;
      for (const [key, value] of localBuckets) {
        if (value.expiresAt < oldestExpiry) {
          oldestKey = key;
          oldestExpiry = value.expiresAt;
        }
      }
      if (oldestKey !== undefined) localBuckets.delete(oldestKey);
    }

    bucket = { count: 0, expiresAt: now + WINDOW_MS };
    localBuckets.set(identity, bucket);
  }

  const retryAfter = Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000));
  if (bucket.count >= MAX_REQUESTS) {
    return { limited: true, retryAfter };
  }

  bucket.count += 1;
  return { limited: false, retryAfter };
}

export function consumeRateLimit(request, { now = Date.now() } = {}) {
  return consumeLocalLimit(getClientIdentity(request), now);
}
