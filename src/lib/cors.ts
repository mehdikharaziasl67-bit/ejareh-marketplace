/**
 * Shared CORS allowlist for both the Express server (server.ts) and the
 * Next.js API proxy (next-app/proxy.ts).
 *
 * Never reflect arbitrary Origin values with credentials: only origins that
 * are explicitly configured (CORS_ALLOWED_ORIGINS / APP_URL), same-origin
 * requests, and — outside production — local/preview hosts are allowed.
 */
export const CORS_ALLOWED_METHODS = 'GET, POST, PATCH, PUT, DELETE, OPTIONS';
export const CORS_ALLOWED_HEADERS =
  'Content-Type, Authorization, X-Client-Platform, X-Requested-With, Accept';

export function getConfiguredCorsOrigins(): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw: string) => {
    const value = raw.trim().replace(/\/$/, '');
    if (!value) return;
    try {
      origins.add(new URL(value).origin);
    } catch {
      origins.add(value);
    }
  };
  (process.env.CORS_ALLOWED_ORIGINS || '').split(',').forEach(addOrigin);
  if (process.env.APP_URL) addOrigin(process.env.APP_URL);
  return origins;
}

export function isCorsOriginAllowed(
  origin: string,
  host: string | null | undefined,
): boolean {
  if (getConfiguredCorsOrigins().has(origin)) return true;
  try {
    const parsed = new URL(origin);
    const normalizedHost = host?.split(',')[0]?.trim().toLowerCase();
    if (normalizedHost && parsed.host.toLowerCase() === normalizedHost) return true;
    if (process.env.NODE_ENV !== 'production') {
      const hostname = parsed.hostname.toLowerCase();
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
      if (hostname.endsWith('.e2b.app')) return true;
    }
  } catch {
    return false;
  }
  return false;
}
