import { findValidUserSession, getUserByUid } from '@shared/db/repository.ts';
import { adminAuth } from '@shared/lib/firebase-admin.ts';
import {
  BlacklistedUserError,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  assertNotBlacklisted,
  getBlacklistRejectionMessage,
  hashSessionToken,
  sessionCookieAttributes,
} from '@shared/lib/session.ts';
import { jsonError } from './http';

/**
 * Auth layer for Next route handlers — a faithful port of
 * src/middleware/auth.ts (Express) and the cookie helpers in
 * src/lib/session.ts, keeping identical resolution order, CSRF rules,
 * status codes and Persian error messages.
 *
 * Order: (1) Authorization Bearer (opaque mobile session token or Firebase
 * ID token), (2) HttpOnly session cookie with CSRF check on mutations.
 */
export interface AuthenticatedUser {
  uid: string;
  userId?: number;
  email?: string;
  name?: string;
  phone?: string;
  provider: 'firebase' | 'otp';
}

export type RequireAuthResult =
  | { user: AuthenticatedUser }
  | { response: Response };

export function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
}

export function getSessionToken(req: Request): string | null {
  const cookies = parseCookieHeader(req.headers.get('cookie'));
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return null;
  }
  return token;
}

export function isValidCsrfRequest(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const headerVal = req.headers.get(CSRF_HEADER_NAME);
  if (headerVal !== CSRF_HEADER_VALUE) {
    return false;
  }

  const expectedHost = String(
    req.headers.get('x-forwarded-host') || req.headers.get('host') || ''
  )
    .split(',')[0]
    .trim()
    .toLowerCase();

  const origin = req.headers.get('origin');
  if (origin && origin.length > 0) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
    return true;
  }

  const referer = req.headers.get('referer');
  if (referer && referer.length > 0) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      if (!expectedHost || refHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

async function resolveBearerUser(bearerToken: string): Promise<AuthenticatedUser | null> {
  // 1) Opaque OTP session token (native mobile clients sharing this DB).
  // Opaque tokens have no dots, whereas Firebase JWTs have 3 segments.
  if (!bearerToken.includes('.') && bearerToken.length >= 32) {
    const sessionRecord = await findValidUserSession(hashSessionToken(bearerToken));
    if (sessionRecord) {
      // A blacklisted account must not keep access via its mobile token:
      // the cookie path already rejects it with 403, so Bearer must too.
      assertNotBlacklisted(sessionRecord.user);
      return {
        uid: sessionRecord.user.uid,
        userId: sessionRecord.user.id,
        email: sessionRecord.user.email || undefined,
        name: sessionRecord.user.fullName,
        phone: sessionRecord.user.phone ?? undefined,
        provider: 'otp',
      };
    }
    return null;
  }

  // 2) Firebase ID token (Google Sign-In on web or mobile)
  let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decoded = await adminAuth.verifyIdToken(bearerToken);
  } catch (error) {
    console.error('Error verifying Firebase token:', error);
    return null;
  }
  // Firebase identity alone says nothing about the local account state:
  // enforce the blacklist against the DB row (when one exists) here too.
  const dbUser = await getUserByUid(decoded.uid);
  assertNotBlacklisted(dbUser);
  return {
    uid: decoded.uid,
    email: decoded.email,
    name: decoded.name,
    phone: decoded.phone_number,
    provider: 'firebase',
  };
}

export async function requireAuth(req: Request): Promise<RequireAuthResult> {
  // 1) Authorization: Bearer <mobile-otp-session-token | firebase-id-token>
  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    try {
      const user = await resolveBearerUser(bearerToken);
      if (user) {
        return { user };
      }
      return { response: jsonError(401, 'نشست کاربری معتبر نیست یا منقضی شده است.') };
    } catch (error) {
      if (error instanceof BlacklistedUserError) {
        return { response: jsonError(403, error.rejectionMessage) };
      }
      console.error('Error verifying Bearer token:', error);
      return { response: jsonError(500, 'خطا در بررسی نشست کاربری.') };
    }
  }

  // 2) HttpOnly session cookie
  const sessionToken = getSessionToken(req);
  if (!sessionToken) {
    return {
      response: jsonError(401, 'برای انجام این عملیات باید وارد حساب کاربری شوید.'),
    };
  }

  // CSRF protection on state-changing cookie-authenticated routes
  if (!isValidCsrfRequest(req)) {
    return { response: jsonError(403, 'درخواست نامعتبر یا غیرمجاز است.') };
  }

  try {
    const sessionRecord = await findValidUserSession(hashSessionToken(sessionToken));
    if (!sessionRecord) {
      return { response: jsonError(401, 'نشست کاربری معتبر نیست یا منقضی شده است.') };
    }
    const blacklistMessage = getBlacklistRejectionMessage(sessionRecord.user);
    if (blacklistMessage) {
      return { response: jsonError(403, blacklistMessage) };
    }

    return {
      user: {
        uid: sessionRecord.user.uid,
        userId: sessionRecord.user.id,
        email: sessionRecord.user.email || undefined,
        name: sessionRecord.user.fullName,
        phone: sessionRecord.user.phone ?? undefined,
        provider: 'otp',
      },
    };
  } catch (error) {
    console.error('Error verifying session cookie:', error);
    return { response: jsonError(500, 'خطا در بررسی نشست کاربری.') };
  }
}

export async function getOptionalUser(req: Request): Promise<AuthenticatedUser | null> {
  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    try {
      const user = await resolveBearerUser(bearerToken);
      if (user) return user;
    } catch {
      // Ignore invalid optional token and continue as guest
    }
  }

  const sessionToken = getSessionToken(req);
  if (sessionToken && isValidCsrfRequest(req)) {
    try {
      const sessionRecord = await findValidUserSession(hashSessionToken(sessionToken));
      if (sessionRecord) {
        // Blacklisted accounts are treated as guests on optional-auth routes.
        assertNotBlacklisted(sessionRecord.user);
        return {
          uid: sessionRecord.user.uid,
          userId: sessionRecord.user.id,
          email: sessionRecord.user.email || undefined,
          name: sessionRecord.user.fullName,
          phone: sessionRecord.user.phone ?? undefined,
          provider: 'otp',
        };
      }
    } catch {
      // Continue as guest on lookup errors
    }
  }

  return null;
}

/** Appends the session Set-Cookie header (identical attributes to Express). */
export function applySessionCookie(res: Response, rawToken: string): Response {
  const cookie = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    `Max-Age=${SESSION_TTL_SECONDS}`,
    ...sessionCookieAttributes(),
  ].join('; ');
  res.headers.append('Set-Cookie', cookie);
  return res;
}

/** Appends the clear-session Set-Cookie header (identical to Express logout). */
export function applyClearSessionCookie(res: Response): Response {
  const cookie = [`${SESSION_COOKIE_NAME}=`, 'Max-Age=0', ...sessionCookieAttributes()].join('; ');
  res.headers.append('Set-Cookie', cookie);
  return res;
}

/**
 * Next port of the `requireAdmin` Express middleware (src/lib/admin.ts)
 * composed with requireAuth: same 401/403/500 semantics and messages.
 */
export async function requireAdminUser(
  req: Request,
): Promise<{ user: AuthenticatedUser } | { response: Response }> {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth;
  try {
    const { isUserAdmin } = await import('@shared/lib/admin.ts');
    const allowed = await isUserAdmin(auth.user);
    if (!allowed) {
      return {
        response: jsonError(
          403,
          'دسترسی به پنل مدیریت فقط برای مالک و مدیر سایت مجاز است.',
        ),
      };
    }
    return { user: auth.user };
  } catch (err) {
    console.error('Admin check error:', err);
    return { response: jsonError(500, 'خطا در بررسی سطح دسترسی مدیریت.') };
  }
}
