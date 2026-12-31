import crypto from 'crypto';
import { z } from 'zod';
import {
  createOtpChallenge,
  deleteOtpChallenge,
  getLatestOtpForPhone,
} from '@shared/db/repository.ts';
import { hashOtpCode } from '@shared/lib/jwt.ts';
import {
  isMelipayamakConfigured,
  normalizeIranPhone,
  sendMelipayamakOtp,
} from '@shared/lib/melipayamak.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { checkDbRateLimit } from '../../../../../lib/rate-limit';
import { jsonError, parseJsonBody } from '../../../../../lib/http';

// Port of POST /api/auth/otp/request (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

const otpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
});

export async function POST(req: Request) {
  // Generous per-IP cap: shared VPN exit IPs must not lock out strangers;
  // the per-phone cap below is the real victim protection (mirrors Express).
  const limited = await checkDbRateLimit(
    req,
    'otp-request',
    30,
    15 * 60_000,
    'تعداد درخواست کد تأیید بیش از حد مجاز است؛ لطفاً چند دقیقه دیگر تلاش کنید.'
  );
  if (limited) return limited;

  // Per-phone hourly cap on code requests (mirrors the Express limiter):
  // peek at a clone of the body for the normalized target phone so the
  // shared rate_limit_hits bucket is keyed by phone, not only by IP.
  let phoneKey: string | undefined;
  try {
    const peeked = (await req
      .clone()
      .json()
      .catch(() => null)) as { phone?: unknown } | null;
    const normalized =
      typeof peeked?.phone === 'string' ? normalizeIranPhone(peeked.phone) : null;
    if (normalized) phoneKey = `phone:${normalized}`;
  } catch {
    phoneKey = undefined;
  }
  if (phoneKey) {
    const phoneLimited = await checkDbRateLimit(
      req,
      'otp-request-phone',
      5,
      60 * 60_000,
      'تعداد درخواست کد تأیید برای این شماره بیش از حد مجاز است؛ لطفاً یک ساعت دیگر تلاش کنید.',
      phoneKey
    );
    if (phoneLimited) return phoneLimited;
  }

  const parsed = otpRequestSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'شماره موبایل واردشده نامعتبر است.');
  }

  const phone = normalizeIranPhone(parsed.data.phone);
  if (!phone) {
    return jsonError(400, 'لطفاً یک شماره موبایل معتبر ایرانی (مثل 09123456789) وارد کنید.');
  }

  if (!isMelipayamakConfigured()) {
    return jsonError(
      503,
      'سرویس پیامکی ملی‌پیامک هنوز پیکربندی نشده است. لطفاً اطلاعات ملی‌پیامک را در بخش تنظیمات محرمانه (Secrets) سرور وارد کنید.'
    );
  }

  try {
    const latest = await getLatestOtpForPhone(phone);
    const cooldownMs = 60 * 1000;
    if (latest) {
      const elapsed = Date.now() - latest.createdAt.getTime();
      if (elapsed >= 0 && elapsed < cooldownMs) {
        const retryAfterSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
        return jsonError(429, `لطفاً ${retryAfterSeconds} ثانیه دیگر برای ارسال مجدد کد صبر کنید.`, {
          retryAfterSeconds,
        });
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
      return jsonError(
        unavailable ? 503 : 502,
        unavailable
          ? 'ارسال پیامک در حال حاضر ممکن نیست؛ اتصال به مرکز پیامک برقرار نشد. چند دقیقه دیگر یا با اینترنت بدون فیلترشکن تلاش کنید.'
          : 'ارسال پیامک از طریق ملی‌پیامک انجام نشد. لطفاً اطلاعات پنل یا موجودی پیامک را بررسی کنید.'
      );
    }

    return Response.json({
      ok: true,
      phone,
      expiresInSeconds: 120,
      resendAfterSeconds: 60,
    });
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در ثبت درخواست کد تایید')
    );
  }
}
