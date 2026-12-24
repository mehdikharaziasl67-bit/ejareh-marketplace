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

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // 1) Try Firebase ID token Bearer header (Google Sign-In)
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    if (bearerToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(bearerToken);
        req.user = {
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
          phone: decoded.phone_number,
          provider: 'firebase',
        };
        next();
        return;
      } catch (error) {
        console.error('Error verifying Firebase token:', error);
        res.status(401).json({ error: 'نشست کاربری معتبر نیست یا منقضی شده است.' });
        return;
      }
    }
  }

  // 2) Try HttpOnly 14-day opaque session cookie (Mobile OTP login)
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
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice('Bearer '.length).trim();
    if (bearerToken) {
      try {
        const decoded = await adminAuth.verifyIdToken(bearerToken);
        req.user = {
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
          phone: decoded.phone_number,
          provider: 'firebase',
        };
        next();
        return;
      } catch {
        // Ignore invalid optional token and continue as guest
      }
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

