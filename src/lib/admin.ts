import type { Response, NextFunction } from 'express';
import type { AuthRequest } from '../middleware/auth.ts';
import { getUserByUid } from '../db/repository.ts';
import { normalizeIranPhone } from './melipayamak.ts';

// Admin access is granted via the ADMIN_EMAILS / ADMIN_PHONES env vars
// (see .env.example) or the users.is_admin database flag. There is intentionally
// no hardcoded fallback admin email: set ADMIN_EMAILS in production secrets.
let warnedMissingAdminAllowlist = false;

export function getAdminEmailAllowlist(): Set<string> {
  const fromEnv = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (fromEnv.length === 0 && process.env.NODE_ENV === 'production' && !warnedMissingAdminAllowlist) {
    warnedMissingAdminAllowlist = true;
    console.warn(
      '[security] ADMIN_EMAILS is not set in production. Admin access will rely solely on the users.is_admin database flag. Set ADMIN_EMAILS to the owner email(s) in secrets.'
    );
  }
  return new Set(fromEnv);
}

export function getAdminPhoneAllowlist(): Set<string> {
  const phones = (process.env.ADMIN_PHONES || '')
    .split(',')
    .map((p) => normalizeIranPhone(p))
    .filter((p): p is string => Boolean(p));
  return new Set(phones);
}

export async function isUserAdmin(user: {
  uid: string;
  email?: string;
  phone?: string;
  provider?: 'firebase' | 'otp';
}): Promise<boolean> {
  const allowlist = getAdminEmailAllowlist();
  // Grant via allowlist only for verified Firebase/Google emails (never unverified client input)
  if (user.provider === 'firebase' && user.email && allowlist.has(user.email.toLowerCase())) {
    return true;
  }
  // Grant via ADMIN_PHONES only for SMS-verified OTP accounts (uid = "phone:09...")
  if (user.provider === 'otp' && user.uid.startsWith('phone:')) {
    const verifiedPhone = normalizeIranPhone(user.uid.slice('phone:'.length));
    if (verifiedPhone && getAdminPhoneAllowlist().has(verifiedPhone)) {
      return true;
    }
  }
  const dbUser = await getUserByUid(user.uid);
  if (!dbUser) return false;
  if (dbUser.isAdmin) return true;
  if (dbUser.email && allowlist.has(dbUser.email.toLowerCase()) && user.provider === 'firebase') {
    return true;
  }
  return false;
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ error: 'برای دسترسی به پنل مدیریت وارد حساب کاربری شوید.' });
    return;
  }
  try {
    const allowed = await isUserAdmin(req.user);
    if (!allowed) {
      res.status(403).json({ error: 'دسترسی به پنل مدیریت فقط برای مالک و مدیر سایت مجاز است.' });
      return;
    }
    next();
  } catch (err) {
    console.error('Admin check error:', err);
    res.status(500).json({ error: 'خطا در بررسی سطح دسترسی مدیریت.' });
  }
};
