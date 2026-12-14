import { ValidationError } from './validation.mjs';

/**
 * Lightweight bounded in-memory sliding-window rate limiter per middleware instance.
 * Enforces an upper cap on tracked keys to avoid unbounded memory growth under IP spray.
 */
export function createRateLimiter({ maxTrackedKeys = 10000 } = {}) {
  const buckets = new Map();

  function pruneExpired(now) {
    if (buckets.size <= maxTrackedKeys) return;
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
      if (buckets.size <= maxTrackedKeys) break;
    }
    if (buckets.size > maxTrackedKeys) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
  }

  return {
    consume(key, { max, windowMs }) {
      const now = Date.now();
      let entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        pruneExpired(now);
        entry = { count: 1, resetAt: now + windowMs };
        buckets.set(key, entry);
        return;
      }
      entry.count += 1;
      if (entry.count > max) {
        const retrySec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        const err = new ValidationError(
          `Demasiadas solicitudes. Intentá nuevamente en ${retrySec} segundos.`,
          429,
        );
        err.retryAfter = retrySec;
        throw err;
      }
    },
  };
}
