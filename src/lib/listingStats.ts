import { createHash } from 'crypto';

/**
 * Pure helpers for listing view tracking & owner statistics.
 * Server-side only (uses node:crypto for the anonymous viewer hash) —
 * import from repository/routes, never from client components.
 */

export const LISTING_STATS_TREND_DAYS = 7;

/** UTC day key (YYYY-MM-DD) used as the dedup bucket for view counting. */
export function getUtcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Stable anonymous viewer key from IP + user-agent. Hashed so raw IPs are
 * never stored; combined with the per-day unique index this dedups repeat
 * views from the same browser/network within a day.
 */
export function buildAnonViewerKey(ip: string, userAgent: string): string {
  const hash = createHash('sha256').update(`${ip}|${userAgent}`).digest('hex').slice(0, 32);
  return `a:${hash}`;
}

/** Viewer key for an authenticated user (stable across devices). */
export function buildUserViewerKey(userId: number): string {
  return `u:${userId}`;
}

/** The last `days` UTC day keys ending at `end` (inclusive, ascending). */
export function getLastNDayKeys(days: number, end: Date = new Date()): string[] {
  const safeDays = Math.max(1, Math.floor(days) || 1);
  const keys: string[] = [];
  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(end.getTime() - offset * 86_400_000);
    keys.push(getUtcDayKey(d));
  }
  return keys;
}

/** Fill a 7-day daily series (ascending) from a day→count map. */
export function buildDailySeries(
  countsByDay: Map<string, number>,
  days: number = LISTING_STATS_TREND_DAYS,
  end: Date = new Date()
): { date: string; count: number }[] {
  return getLastNDayKeys(days, end).map((date) => ({
    date,
    count: Math.max(0, Math.floor(Number(countsByDay.get(date) ?? 0) || 0)),
  }));
}

/** Requests-per-view conversion rate as a percentage (1 decimal, 0 when no views). */
export function computeConversionRate(requestsCount: number, viewsTotal: number): number {
  const views = Math.max(0, Math.floor(Number(viewsTotal) || 0));
  if (views <= 0) return 0;
  const requests = Math.max(0, Math.floor(Number(requestsCount) || 0));
  return Number(((requests / views) * 100).toFixed(1));
}
