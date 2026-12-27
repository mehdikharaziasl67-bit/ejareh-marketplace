import crypto from 'crypto';
import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'ejareh_session';
export const SESSION_TTL_DAYS = 14;
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * SESSION_TTL_DAYS; // 14 days
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;
export const CSRF_HEADER_NAME = 'x-requested-with';
export const CSRF_HEADER_VALUE = 'Ejareh-Web';

/**
 * Blacklist gate shared by every auth path (session cookie, opaque mobile
 * Bearer token and Firebase Bearer token) in both the Express and Next
 * stacks. Returns the Persian 403 message for a blacklisted user, or null
 * when the user may proceed.
 */
export interface BlacklistableUser {
  isBlacklisted?: boolean | null;
  blacklistReason?: string | null;
}

export function getBlacklistRejectionMessage(
  user: BlacklistableUser | null | undefined,
): string | null {
  if (!user?.isBlacklisted) return null;
  const reason = user.blacklistReason?.trim();
  return reason
    ? `حساب کاربری شما غیرفعال شده است (${reason}). برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.`
    : 'حساب کاربری شما غیرفعال شده است. برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.';
}

/** Thrown by Bearer resolution when the resolved account is blacklisted. */
export class BlacklistedUserError extends Error {
  readonly rejectionMessage: string;

  constructor(message: string) {
    super(message);
    this.name = 'BlacklistedUserError';
    this.rejectionMessage = message;
  }
}

export function assertNotBlacklisted(user: BlacklistableUser | null | undefined): void {
  const message = getBlacklistRejectionMessage(user);
  if (message) throw new BlacklistedUserError(message);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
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

export function getSessionTokenFromRequest(req: Request): string | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return null;
  }
  return token;
}

export function sessionCookieAttributes(): string[] {
  const isProduction = process.env['NODE_ENV'] === 'production';
  return [
    'Path=/',
    'HttpOnly',
    // Secure + SameSite=None + Partitioned require HTTPS and are the
    // production/cross-site posture. Outside production (plain-HTTP local
    // dev) browsers would silently drop such a cookie, breaking OTP login
    // on http://localhost — so fall back to SameSite=Lax there. CSRF is
    // still enforced server-side via isValidCsrfRequest.
    ...(isProduction ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
}

export function setSessionCookie(res: Response, rawToken: string): void {
  const cookie = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    `Max-Age=${SESSION_TTL_SECONDS}`,
    ...sessionCookieAttributes(),
  ].join('; ');
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: Response): void {
  const cookie = [`${SESSION_COOKIE_NAME}=`, 'Max-Age=0', ...sessionCookieAttributes()].join('; ');
  res.setHeader('Set-Cookie', cookie);
}

export function isValidCsrfRequest(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const headerVal = req.headers[CSRF_HEADER_NAME];
  if (headerVal !== CSRF_HEADER_VALUE) {
    return false;
  }

  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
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

  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.length > 0) {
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
