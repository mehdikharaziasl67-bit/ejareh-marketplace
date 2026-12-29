import crypto from 'crypto';
import type { Express } from 'express';
import { z } from 'zod';
import {
  consumeValidOtpChallenge,
  createOtpChallenge,
  createUserSession,
  deleteMyAccountRecord,
  deleteOtpChallenge,
  getFavoriteListingIds,
  getLatestOtpForPhone,
  getMyListingStats,
  getOrCreateUser,
  getUserByUid,
  getUserConversations,
  getUserRequestsAndNotifications,
  findActiveSessionIdByToken,
  listUserSessions,
  revokeAllUserSessionsForUser,
  revokeOtherUserSessions,
  revokeUserSession,
  revokeUserSessionByHash,
  updateUserProfile,
} from '../../db/repository.ts';
import { hashOtpCode, verifyOtpHash } from '../../lib/jwt.ts';
import {
  isMelipayamakConfigured,
  normalizeIranPhone,
  sendMelipayamakOtp,
} from '../../lib/melipayamak.ts';
import { normalizeDigits } from '../../utils/nationalCode.ts';
import {
  clearSessionCookie,
  generateSessionToken,
  getSessionTokenFromRequest,
  hashSessionToken,
  isValidCsrfRequest,
  SESSION_TTL_MS,
  setSessionCookie,
} from '../../lib/session.ts';
import { isUserAdmin } from '../../lib/admin.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';
import { createDbRateLimiter } from '../rateLimit.ts';

const otpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
});

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().min(4).max(10),
  clientPlatform: z.enum(['web', 'mobile']).optional(),
});

/**
 * Authentication & profile routes (OTP login, logout, /api/me).
 * Extracted from server.ts as the first step of splitting the monolith
 * into per-domain route modules; behaviour is unchanged.
 */
export function registerAuthRoutes(app: Express): void {
  // Per-IP OTP caps are deliberately generous: many users share one VPN
  // exit IP, so a tight per-IP cap would lock out innocent strangers. Victim
  // protection comes from the per-phone caps below instead.
  const otpRequestLimiter = createDbRateLimiter(
    'otp-request',
    30,
    15 * 60_000,
    'تعداد درخواست کد تأیید بیش از حد مجاز است؛ لطفاً چند دقیقه دیگر تلاش کنید.'
  );
  const otpVerifyLimiter = createDbRateLimiter(
    'otp-verify',
    60,
    15 * 60_000,
    'تعداد تلاش برای بررسی کد تأیید زیاد است؛ لطفاً کمی صبر کنید.'
  );
  // Per-phone hourly cap on code requests: the per-IP limiter alone can be
  // bypassed with distributed IPs to SMS-bomb a victim number (and run up
  // provider cost). The normalized target phone is the bucket key.
  const otpRequestPhoneLimiter = createDbRateLimiter(
    'otp-request-phone',
    5,
    60 * 60_000,
    'تعداد درخواست کد تأیید برای این شماره بیش از حد مجاز است؛ لطفاً یک ساعت دیگر تلاش کنید.',
    (req) => {
      const rawPhone = (req.body as { phone?: unknown } | undefined)?.phone;
      const phone = typeof rawPhone === 'string' ? normalizeIranPhone(rawPhone) : null;
      return phone ? `phone:${phone}` : null;
    }
  );

  // Self-service account deletion is destructive: throttle attempts like
  // the other sensitive endpoints (per-IP, DB-backed).
  const accountDeleteLimiter = createDbRateLimiter(
    'account-delete',
    5,
    15 * 60_000,
    'تعداد تلاش برای حذف حساب زیاد است؛ لطفاً کمی صبر کنید.'
  );

  const sessionRevokeLimiter = createDbRateLimiter(
    'session-revoke',
    30,
    60_000,
    'تعداد تلاش برای لغو نشست‌ها زیاد است؛ لطفاً کمی صبر کنید.'
  );

  const resolveCurrentSessionId = async (req: AuthRequest): Promise<number | null> => {
    const rawToken = getSessionTokenFromRequest({
      headers: { cookie: req.headers.cookie },
    } as unknown as Parameters<typeof getSessionTokenFromRequest>[0]);
    return findActiveSessionIdByToken(rawToken);
  };

  app.post('/api/auth/otp/request', otpRequestLimiter, otpRequestPhoneLimiter, async (req, res) => {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شماره موبایل واردشده نامعتبر است.' });
      return;
    }

    const phone = normalizeIranPhone(parsed.data.phone);
    if (!phone) {
      res.status(400).json({ error: 'لطفاً یک شماره موبایل معتبر ایرانی (مثل 09123456789) وارد کنید.' });
      return;
    }

    if (!isMelipayamakConfigured()) {
      res.status(503).json({
        error:
          'سرویس پیامکی ملی‌پیامک هنوز پیکربندی نشده است. لطفاً اطلاعات ملی‌پیامک را در بخش تنظیمات محرمانه (Secrets) سرور وارد کنید.',
      });
      return;
    }

    try {
      const latest = await getLatestOtpForPhone(phone);
      const cooldownMs = 60 * 1000;
      if (latest) {
        const elapsed = Date.now() - latest.createdAt.getTime();
        if (elapsed >= 0 && elapsed < cooldownMs) {
          const retryAfterSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
          res.status(429).json({
            error: `لطفاً ${retryAfterSeconds} ثانیه دیگر برای ارسال مجدد کد صبر کنید.`,
            retryAfterSeconds,
          });
          return;
        }
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashOtpCode(phone, code);
      const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

      const challenge = await createOtpChallenge(phone, codeHash, expiresAt);

      try {
        await sendMelipayamakOtp(phone, code);
      } catch (smsError) {
        await deleteOtpChallenge(challenge.id);
        console.error('OTP SMS delivery failed:', smsError instanceof Error ? smsError.message : smsError);
        const unavailable =
          smsError instanceof Error && smsError.message === 'SMS_PROVIDER_UNAVAILABLE';
        res.status(unavailable ? 503 : 502).json({
          error: unavailable
            ? 'ارسال پیامک در حال حاضر ممکن نیست؛ اتصال به مرکز پیامک برقرار نشد. چند دقیقه دیگر یا با اینترنت بدون فیلترشکن تلاش کنید.'
            : 'ارسال پیامک از طریق ملی‌پیامک انجام نشد. لطفاً اطلاعات پنل یا موجودی پیامک را بررسی کنید.',
        });
        return;
      }

      res.json({
        ok: true,
        phone,
        expiresInSeconds: 120,
        resendAfterSeconds: 60,
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در ثبت درخواست کد تایید'),
      });
    }
  });

  app.post('/api/auth/otp/verify', otpVerifyLimiter, async (req, res) => {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات ورود ناقص است.' });
      return;
    }

    const phone = normalizeIranPhone(parsed.data.phone);
    const code = normalizeDigits(parsed.data.code);
    if (!phone || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد تایید ۶ رقمی نامعتبر است.' });
      return;
    }

    try {
      const result = await consumeValidOtpChallenge(phone, (storedHash) =>
        verifyOtpHash(phone, code, storedHash)
      );

      if (result === 'NOT_FOUND') {
        res.status(400).json({ error: 'کد تایید فعالی برای این شماره یافت نشد. دوباره درخواست دهید.' });
        return;
      }
      if (result === 'EXPIRED') {
        res.status(400).json({ error: 'کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید.' });
        return;
      }
      if (result === 'MAX_ATTEMPTS') {
        res.status(429).json({
          error: 'تعداد تلاش‌های اشتباه بیش از حد مجاز بوده است. لطفاً کد جدید دریافت کنید.',
        });
        return;
      }
      if (result === 'INVALID') {
        res.status(401).json({ error: 'کد تایید واردشده صحیح نیست.' });
        return;
      }

      const uid = `phone:${phone}`;
      const user = await getOrCreateUser(uid, '', `کاربر ${phone.slice(-4)}`, phone);
      if (user.isBlacklisted) {
        const reason = user.blacklistReason?.trim();
        res.status(403).json({
          error: reason
            ? `حساب کاربری شما غیرفعال شده است (${reason}). برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.`
            : 'حساب کاربری شما غیرفعال شده است. برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.',
        });
        return;
      }

      // Create a 14-day revocable opaque session; store only SHA-256 hash in PostgreSQL
      const rawSessionToken = generateSessionToken();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await createUserSession(
        user.id,
        hashSessionToken(rawSessionToken),
        expiresAt,
        req.headers['user-agent'],
        req.ip
      );
      setSessionCookie(res, rawSessionToken);

      const isMobileClient =
        parsed.data.clientPlatform === 'mobile' ||
        String(req.headers['x-client-platform'] ?? '').toLowerCase() === 'mobile';

      res.json({
        ...(isMobileClient
          ? {
              sessionToken: rawSessionToken,
              expiresAt: expiresAt.toISOString(),
            }
          : {}),
        user: {
          id: String(user.id),
          uid: user.uid,
          email: user.email,
          phone: user.phone ?? phone,
          fullName: user.fullName,
          avatarInitials: user.avatarInitials,
          city: user.city,
          role: user.role,
          verified: user.verified,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در تایید کد ورود'),
      });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const cookieToken = getSessionTokenFromRequest(req);
    if (!bearerToken && cookieToken && !isValidCsrfRequest(req)) {
      res.status(403).json({ error: 'درخواست خروج نامعتبر است.' });
      return;
    }
    try {
      if (bearerToken && !bearerToken.includes('.')) {
        await revokeUserSessionByHash(hashSessionToken(bearerToken));
      }
      if (cookieToken) {
        await revokeUserSessionByHash(hashSessionToken(cookieToken));
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در خروج از حساب کاربری'),
      });
    }
  });

  app.post('/api/auth/logout-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      await revokeAllUserSessionsForUser(user.id);
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در خروج از همه دستگاه‌ها'),
      });
    }
  });

  // Authenticated Endpoints (Protected by OTP HS256 JWT or Firebase ID Token)
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const [favorites, dashboard, conversations, adminFlag] = await Promise.all([
        getFavoriteListingIds(user.id),
        getUserRequestsAndNotifications(user.id),
        getUserConversations(user.id),
        isUserAdmin(req.user!),
      ]);
      res.json({
        user: {
          id: String(user.id),
          uid: user.uid,
          email: user.email,
          phone: user.phone ?? undefined,
          fullName: user.fullName,
          avatarInitials: user.avatarInitials,
          city: user.city,
          lastSearchCity: user.lastSearchCity ?? null,
          role: user.role,
          verified: user.verified,
          isAdmin: adminFlag,
          kycStatus: user.kycStatus,
          isBlacklisted: user.isBlacklisted,
          renterRating: user.renterRating,
          renterReviewCount: user.renterReviewCount,
          monetizationPlan: user.monetizationPlan,
          adCreditBalance: user.adCreditBalance,
          smsOptIn: user.smsOptIn,
        },
        favorites,
        requests: dashboard.requests,
        notifications: dashboard.notifications,
        conversations,
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در همگام‌سازی حساب کاربری'),
      });
    }
  });

  app.get('/api/me/listing-stats', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const stats = await getMyListingStats(user.id);
      res.json(stats);
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در دریافت آمار آگهی‌ها'),
      });
    }
  });

  app.get('/api/me/sessions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const currentSessionId = await resolveCurrentSessionId(req);
      const sessions = await listUserSessions(user.id, currentSessionId);
      res.json({ sessions });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در دریافت نشست‌های فعال'),
      });
    }
  });

  app.post('/api/me/sessions/revoke-others', requireAuth, sessionRevokeLimiter, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const currentSessionId = await resolveCurrentSessionId(req);
      const revoked = await revokeOtherUserSessions(user.id, currentSessionId);
      res.json({ ok: true, revoked });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در لغو نشست‌های دیگر'),
      });
    }
  });

  app.delete('/api/me/sessions/:id', requireAuth, sessionRevokeLimiter, async (req: AuthRequest, res) => {
    try {
      const sessionId = Number.parseInt(String(req.params.id), 10);
      if (!Number.isFinite(sessionId) || sessionId <= 0) {
        return res.status(400).json({ error: 'شناسه نشست معتبر نیست.' });
      }
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const currentSessionId = await resolveCurrentSessionId(req);
      const result = await revokeUserSession(user.id, sessionId, currentSessionId);
      if (result === 'current') {
        return res
          .status(400)
          .json({ error: 'نشست فعلی را از اینجا نمی‌توانید لغو کنید؛ برای خروج از دکمه خروج استفاده کنید.' });
      }
      if (result === 'not_found') {
        return res.status(404).json({ error: 'نشست یافت نشد یا قبلاً لغو شده است.' });
      }
      return res.json({ ok: true });
    } catch (error) {
      return res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در لغو نشست'),
      });
    }
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      email: z.string().trim().email().max(120).or(z.literal('')).optional(),
      city: z.string().trim().min(2).max(60).optional(),
      lastSearchCity: z.string().trim().min(2).max(300).optional(),
      role: z.enum(['renter', 'owner']).optional(),
      smsOptIn: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات پروفایل نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateUserProfile(req.user!.uid, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
        return;
      }
      res.json({
        user: {
          id: String(updated.id),
          uid: updated.uid,
          email: updated.email,
          phone: updated.phone ?? undefined,
          fullName: updated.fullName,
          avatarInitials: updated.avatarInitials,
          city: updated.city,
          lastSearchCity: updated.lastSearchCity ?? null,
          role: updated.role,
          verified: updated.verified,
          smsOptIn: updated.smsOptIn,
        },
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی پروفایل') });
    }
  });

  // DELETE /api/me — soft-delete own account (shared logic in repository.ts).
  // Sessions are revoked inside the transaction; also clear the caller's
  // cookie here so web clients drop it immediately.
  app.delete('/api/me', accountDeleteLimiter, requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getUserByUid(req.user!.uid);
      if (!user) {
        res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
        return;
      }
      const result = await deleteMyAccountRecord(user.id);
      if (!result.ok) {
        res.status(result.status).json({ error: result.message });
        return;
      }
      clearSessionCookie(res);
      res.json({ ok: true, message: 'حساب شما با موفقیت حذف شد.' });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در حذف حساب کاربری'),
      });
    }
  });
}
