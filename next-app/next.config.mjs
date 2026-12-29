import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Shared backend code lives in ../src during the migration (the existing
  // Drizzle repositories are reused as-is), so Turbopack's root must be the
  // repository root for those cross-directory imports to resolve.
  turbopack: { root: path.resolve(process.cwd(), '..') },
  // pg must stay external (native-ish driver) instead of being bundled.
  serverExternalPackages: ['pg'],
  // Self-contained server build for the standalone Docker image (Dockerfile.next).
  output: 'standalone',
  // Parity with app.disable('x-powered-by') and security headers in server.ts.
  poweredByHeader: false,
  async headers() {
    const headers = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ];
    // Production-only browser hardening (see server.ts for rationale).
    if (process.env.NODE_ENV === 'production') {
      headers.push(
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      );
    }
    return [
      {
        source: '/:path*',
        headers,
      },
      // Public, cookie-independent reference data: safe to cache briefly at
      // shared caches/CDNs (s-maxage); browsers revalidate (no max-age).
      {
        source: '/api/monetization/settings',
        headers: [
          { key: 'Cache-Control', value: 'public, s-maxage=60, stale-while-revalidate=300' },
        ],
      },
      {
        source: '/api/cms',
        headers: [
          { key: 'Cache-Control', value: 'public, s-maxage=60, stale-while-revalidate=300' },
        ],
      },
      {
        source: '/api/promos/active',
        headers: [
          { key: 'Cache-Control', value: 'public, s-maxage=60, stale-while-revalidate=300' },
        ],
      },
    ];
  },
};

export default nextConfig;
