import type { Request, Response, NextFunction } from 'express';
import { findValidUserSession, getUserByUid } from '../db/repository.ts';
import {
  BlacklistedUserError,
  assertNotBlacklisted,
  getBlacklistRejectionMessage,
  getSessionTokenFromRequest,
  hashSessionToken,
  isValidCsrfRequest,
} from '../lib/session.ts';

export interface AuthenticatedUser {
  uid: string;
  userId?: number;
  email?: string;
  name?: string;
  phone?: string;
  provider: 'otp';
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  return token || null;
}

async function resolveBearerUser(bearerToken: string): Promise<AuthenticatedUser | null> {
  // 1) Try 14-day opaque OTP session token (used by native Mobile App clients sharing this DB)
  // Opaque hex session tokens (phone login only); Firebase/Google identities are not accepted.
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

  return null;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // 1) Try Authorization: Bearer <phone-login session token>
  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    try {
      const user = await resolveBearerUser(bearerToken);
      if (user) {
        req.user = user;
        next();
        return;
      }
      res.status(401).json({ error: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
      return;
    } catch (error) {
      if (error instanceof BlacklistedUserError) {
        res.status(403).json({ error: error.rejectionMessage });
        return;
      }
      console.error('Error verifying Bearer token:', error);
      res.status(500).json({ error: 'خطا در بررسی نشست کاربری.' });
      return;
    }
  }

  // 2) Try HttpOnly 14-day opaque session cookie (Web Mobile OTP login)
  const sessionToken = getSessionTokenFromRequest(req);
  if (!sessionToken) {
    res.status(401).json({ error: 'برای انجام این عملیات باید وارد حساب کاربری شوید.' });
    return;
  }

  // Enforce CSRF protection on all state-changing cookie-authenticated routes
  if (!isValidCsrfRequest(req)) {
    res.status(403).json({ error: 'درخواست نامعتبر یا غیرمجاز است.' });
    return;
  }

  try {
    const sessionRecord = await findValidUserSession(hashSessionToken(sessionToken));
    if (!sessionRecord) {
      res.status(401).json({ error: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
      return;
    }
    const blacklistMessage = getBlacklistRejectionMessage(sessionRecord.user);
    if (blacklistMessage) {
      res.status(403).json({ error: blacklistMessage });
      return;
    }

    req.user = {
      uid: sessionRecord.user.uid,
      userId: sessionRecord.user.id,
      email: sessionRecord.user.email || undefined,
      name: sessionRecord.user.fullName,
      phone: sessionRecord.user.phone ?? undefined,
      provider: 'otp',
    };
    next();
  } catch (error) {
    console.error('Error verifying session cookie:', error);
    res.status(500).json({ error: 'خطا در بررسی نشست کاربری.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const bearerToken = getBearerToken(req);
  if (bearerToken) {
    try {
      const user = await resolveBearerUser(bearerToken);
      if (user) {
        req.user = user;
        next();
        return;
      }
    } catch {
      // Ignore invalid optional token and continue as guest
    }
  }

  const sessionToken = getSessionTokenFromRequest(req);
  if (sessionToken && isValidCsrfRequest(req)) {
    try {
      const sessionRecord = await findValidUserSession(hashSessionToken(sessionToken));
      if (sessionRecord) {
        // Blacklisted accounts are treated as guests on optional-auth routes.
        assertNotBlacklisted(sessionRecord.user);
        req.user = {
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

  next();
};
