/**
 * Canonical public base URL for the Next.js app (SEO metadata, sitemap).
 * Production must set APP_URL; localhost fallback is for local dev only.
 * (The legacy Express app derives this from the request in
 * src/lib/publicUrl.ts; the Next app intentionally prefers the env value.)
 */
export function getSiteBaseUrl(): string {
  return (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}
