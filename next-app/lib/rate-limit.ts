import { sql } from 'drizzle-orm';
import { db } from '@shared/db/index.ts';
import { rateLimitHits } from '@shared/db/schema.ts';

/**
 * PostgreSQL-backed fixed-window rate limiting for Next route handlers
 * (port of src/server/rateLimit.ts with the same semantics: window starts
 * at first hit, counters shared in `rate_limit_hits`, fail-open on DB errors).
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return (
    req.headers.get('x-real-ip') ||
    req.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

/** Builds the shared counter key for a limiter bucket. */
export function buildRateLimitKey(name: string, primaryKey: string): string {
  return `${name}:${primaryKey}`;
}

/**
 * Returns a 429 Response when the limit is exceeded, otherwise null
 * (request may proceed). Fail-open on database errors, mirroring Express.
 * `keySuffix` overrides the IP bucket (e.g. a normalized phone number for
 * OTP requests) so limits also hold per target account.
 */
export async function checkDbRateLimit(
  req: Request,
  name: string,
  maxRequests: number,
  windowMs: number,
  message: string,
  keySuffix?: string
): Promise<Response | null> {
  const ip = getClientIp(req);
  const key = buildRateLimitKey(name, keySuffix || ip);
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
      return Response.json({ error: message }, { status: 429 });
    }
    return null;
  } catch (error) {
    console.error('[rate-limit] check failed, allowing request:', error);
    return null;
  }
}
