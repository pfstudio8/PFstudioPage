import { ValidationError } from './validation.mjs';

/**
 * Lightweight bounded in-memory sliding-window rate limiter per middleware instance.
 * Enforces an upper cap on tracked keys to avoid unbounded memory growth under IP spray.
 */
export function createRateLimiter({ maxTrackedKeys = 10000 } = {}) {
  const buckets = new Map();

  let lastSweep = -Infinity;
  function pruneExpired(now) {
    if (now - lastSweep < 1000) return;
    lastSweep = now;
    for (const [key, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(key);
    }
  }

  return {
    consume(key, { max, windowMs }) {
      const now = Date.now();
      let entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        pruneExpired(now);
        if (!buckets.has(key) && buckets.size >= maxTrackedKeys) {
          const err = new ValidationError('Demasiadas solicitudes. Intentá nuevamente más tarde.', 429);
          err.retryAfter = 60;
          throw err;
        }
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
