import { ValidationError } from './validation.mjs';

/**
 * Lightweight bounded in-memory fixed-window rate limiter per middleware instance.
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

// Cross-instance enforcement for PostgreSQL. Identifiers are HMACs computed
// by the caller; raw emails and client IPs are not stored in the table.
export function createPostgresRateLimiter() {
  let nextPruneAt = 0;
  return {
    async consume(db, key, { max, windowMs }) {
      if (db.engine !== 'postgresql') return;
      const now = Date.now();
      if (now >= nextPruneAt) {
        nextPruneAt = now + 60000;
        await db.run('DELETE FROM security_rate_limits WHERE reset_at <= NOW()');
      }
      const row = await db.get(
        `INSERT INTO security_rate_limits (bucket, hits, reset_at)
         VALUES (?, 1, NOW() + (? * INTERVAL '1 millisecond'))
         ON CONFLICT (bucket) DO UPDATE SET
           hits = CASE WHEN security_rate_limits.reset_at <= NOW() THEN 1
                       ELSE LEAST(security_rate_limits.hits + 1, ?) END,
           reset_at = CASE WHEN security_rate_limits.reset_at <= NOW() THEN EXCLUDED.reset_at
                           ELSE security_rate_limits.reset_at END
         RETURNING hits, EXTRACT(EPOCH FROM (reset_at - NOW())) AS retry_after`,
        [key, windowMs, max + 1],
      );
      if (!row || !Number.isFinite(Number(row.hits))) throw new Error('Rate limiter unavailable');
      if (Number(row.hits) > max) {
        const err = new ValidationError('Demasiadas solicitudes. Intentá nuevamente más tarde.', 429);
        err.retryAfter = Math.max(1, Math.ceil(Number(row.retry_after) || 1));
        throw err;
      }
    },
  };
}
