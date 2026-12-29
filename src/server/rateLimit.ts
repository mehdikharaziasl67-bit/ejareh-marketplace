import type { NextFunction, Request, Response } from 'express';
import { lt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { rateLimitHits } from '../db/schema.ts';

/**
 * PostgreSQL-backed fixed-window rate limiter.
 *
 * Replaces the previous per-process in-memory limiter: counters now live in
 * the `rate_limit_hits` table, so limits hold across restarts and are shared
 * between multiple server processes/instances. Semantics mirror the old
 * limiter: the window starts at the first hit, up to `maxRequests` requests
 * are allowed per window, further requests get 429 with the given message.
 *
 * On database errors the limiter fails OPEN (request is allowed): the
 * endpoints behind it (OTP, payments) depend on the same database, so a DB
 * outage already breaks them downstream with sanitized 500s.
 */
/** Builds the shared counter key for a limiter bucket. */
export function buildRateLimitKey(name: string, primaryKey: string): string {
  return `${name}:${primaryKey}`;
}

export function createDbRateLimiter(
  name: string,
  maxRequests: number,
  windowMs: number,
  message: string,
  // Optional per-request bucket override (e.g. a normalized phone number
  // for OTP requests) so limits also hold per target account, not only
  // per source IP — distributed IPs cannot bypass them.
  keyExtractor?: (req: Request) => string | null | undefined
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = buildRateLimitKey(name, keyExtractor?.(req) || ip);
    try {
      const resetAt = new Date(Date.now() + windowMs);
      const [row] = await db
        .insert(rateLimitHits)
        .values({ key, count: 1, resetAt })
        .onConflictDoUpdate({
          target: rateLimitHits.key,
          set: {
            count: sql`CASE WHEN ${rateLimitHits.resetAt} <= now() THEN 1 ELSE ${rateLimitHits.count} + 1 END`,
            resetAt: sql`CASE WHEN ${rateLimitHits.resetAt} <= now() THEN ${resetAt}::timestamptz ELSE ${rateLimitHits.resetAt} END`,
          },
        })
        .returning({ count: rateLimitHits.count });

      if (Number(row?.count ?? 1) > maxRequests) {
        res.status(429).json({ error: message });
        return;
      }
      next();
    } catch (error) {
      console.error('[rate-limit] check failed, allowing request:', error);
      next();
    }
  };
}

/**
 * Periodically deletes expired limiter rows (rows whose window ended more
 * than an hour ago). Safe to call once at startup; the timer is unref'd so
 * it never keeps the process alive on shutdown.
 */
export function startRateLimitCleanup(): void {
  const sweep = () => {
    void db
      .delete(rateLimitHits)
      .where(lt(rateLimitHits.resetAt, new Date(Date.now() - 60 * 60_000)))
      .catch((error) => console.error('[rate-limit] cleanup failed:', error));
  };
  const timer = setInterval(sweep, 10 * 60_000);
  timer.unref?.();
}
