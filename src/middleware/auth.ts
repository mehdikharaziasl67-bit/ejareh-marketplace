import type { Request, Response, NextFunction } from 'express';
import { findValidUserSession } from '../db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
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
  provider: 'firebase' | 'otp';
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
  // Opaque hex session tokens have no dots, whereas Firebase JWTs have 3 dot-separated segments.
  if (!bearerToken.includes('.') && bearerToken.length >= 32) {
    const sessionRecord = await findValidUserSession(hashSessionToken(bearerToken));
    if (sessionRecord) {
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

  // 2) Try Firebase ID token (Google Sign-In on Web or Mobile)
  try {
    const decoded = await adminAuth.verifyIdToken(bearerToken);
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      phone: decoded.phone_number,
      provider: 'firebase',
    };
  } catch (error) {
    console.error('Error verifying Firebase token:', error);
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // 1) Try Authorization: Bearer <mobile-otp-session-token | firebase-id-token>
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
    if (sessionRecord.user.isBlacklisted) {
      res.status(403).json({
        error: sessionRecord.user.blacklistReason?.trim()
          ? `حساب کاربری شما غیرفعال شده است (${sessionRecord.user.blacklistReason.trim()}). برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.`
          : 'حساب کاربری شما غیرفعال شده است. برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.',
      });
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
