import { z } from 'zod';
import {
  consumeValidOtpChallenge,
  createUserSession,
  getOrCreateUser,
} from '@shared/db/repository.ts';
import { verifyOtpHash } from '@shared/lib/jwt.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { normalizeDigits } from '@shared/utils/nationalCode.ts';
import {
  SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
} from '@shared/lib/session.ts';
import { checkDbRateLimit, getClientIp } from '../../../../../lib/rate-limit';
import { applySessionCookie } from '../../../../../lib/auth';
import { jsonError, parseJsonBody } from '../../../../../lib/http';
// normalizeIranPhone lives in the shared melipayamak lib.
import { normalizeIranPhone } from '@shared/lib/melipayamak.ts';

// Port of POST /api/auth/otp/verify (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().min(4).max(10),
  clientPlatform: z.enum(['web', 'mobile']).optional(),
});

export async function POST(req: Request) {
  // Generous per-IP cap: shared VPN exit IPs must not lock out strangers
  // (mirrors the Express limiter; OTP codes also expire quickly).
  const limited = await checkDbRateLimit(
    req,
    'otp-verify',
    60,
    15 * 60_000,
    'تعداد تلاش برای بررسی کد تأیید زیاد است؛ لطفاً کمی صبر کنید.'
  );
  if (limited) return limited;

  const parsed = otpVerifySchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات ورود ناقص است.');
  }

  const phone = normalizeIranPhone(parsed.data.phone);
  const code = normalizeDigits(parsed.data.code);
  if (!phone || !/^\d{6}$/.test(code)) {
    return jsonError(400, 'شماره موبایل یا کد تایید ۶ رقمی نامعتبر است.');
  }

  try {
    const result = await consumeValidOtpChallenge(phone, (storedHash) =>
      verifyOtpHash(phone, code, storedHash)
    );

    if (result === 'NOT_FOUND') {
      return jsonError(400, 'کد تایید فعالی برای این شماره یافت نشد. دوباره درخواست دهید.');
    }
    if (result === 'EXPIRED') {
      return jsonError(400, 'کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید.');
    }
    if (result === 'MAX_ATTEMPTS') {
      return jsonError(
        429,
        'تعداد تلاش‌های اشتباه بیش از حد مجاز بوده است. لطفاً کد جدید دریافت کنید.'
      );
    }
    if (result === 'INVALID') {
      return jsonError(401, 'کد تایید واردشده صحیح نیست.');
    }

    const uid = `phone:${phone}`;
    const user = await getOrCreateUser(uid, '', `کاربر ${phone.slice(-4)}`, phone);
    if (user.isBlacklisted) {
      const reason = user.blacklistReason?.trim();
      return jsonError(
        403,
        reason
          ? `حساب کاربری شما غیرفعال شده است (${reason}). برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.`
          : 'حساب کاربری شما غیرفعال شده است. برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.'
      );
    }

    // Create a 14-day revocable opaque session; store only SHA-256 hash in PostgreSQL
    const rawSessionToken = generateSessionToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await createUserSession(
      user.id,
      hashSessionToken(rawSessionToken),
      expiresAt,
      req.headers.get('user-agent') ?? undefined,
      getClientIp(req)
    );

    const isMobileClient =
      parsed.data.clientPlatform === 'mobile' ||
      String(req.headers.get('x-client-platform') ?? '').toLowerCase() === 'mobile';

    const res = Response.json({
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
    return applySessionCookie(res, rawSessionToken);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در تایید کد ورود'));
  }
}
