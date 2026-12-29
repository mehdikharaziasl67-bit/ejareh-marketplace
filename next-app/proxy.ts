import { NextResponse, type NextRequest } from 'next/server';
import {
  CORS_ALLOWED_HEADERS,
  CORS_ALLOWED_METHODS,
  isCorsOriginAllowed,
} from '@shared/lib/cors.ts';

/**
 * Next.js 16 proxy for `/api/*`: mirrors the Express CORS allowlist and
 * security header middleware in server.ts.
 */
export function proxy(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const allowOrigin = Boolean(origin && isCorsOriginAllowed(origin, host));

  const res =
    req.method === 'OPTIONS'
      ? new NextResponse(null, { status: 204 })
      : NextResponse.next();

  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  // Production-only browser hardening (see server.ts for rationale).
  if (process.env.NODE_ENV === 'production') {
    res.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
    res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  }
  res.headers.set('Vary', 'Origin');

  if (allowOrigin && origin) {
    res.headers.set('Access-Control-Allow-Origin', origin);
    res.headers.set('Access-Control-Allow-Credentials', 'true');
  }
  res.headers.set('Access-Control-Allow-Methods', CORS_ALLOWED_METHODS);
  res.headers.set('Access-Control-Allow-Headers', CORS_ALLOWED_HEADERS);

  return res;
}

export const config = {
  matcher: '/api/:path*',
};
