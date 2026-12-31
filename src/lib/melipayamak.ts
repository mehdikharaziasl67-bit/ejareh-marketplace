const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeIranPhone(raw: string): string | null {
  const ascii = raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/[\s\-()]/g, '');

  let cleaned = ascii;
  if (cleaned.startsWith('+98')) cleaned = `0${cleaned.slice(3)}`;
  else if (cleaned.startsWith('0098')) cleaned = `0${cleaned.slice(4)}`;
  else if (cleaned.startsWith('98') && cleaned.length === 12) cleaned = `0${cleaned.slice(2)}`;
  else if (cleaned.startsWith('9') && cleaned.length === 10) cleaned = `0${cleaned}`;

  return /^09\d{9}$/.test(cleaned) ? cleaned : null;
}

export function isMelipayamakConfigured(): boolean {
  const username = process.env['MELIPAYAMAK_USERNAME'];
  const password = process.env['MELIPAYAMAK_PASSWORD'];
  const bodyId = Number(process.env['MELIPAYAMAK_PATTERN_BODY_ID']);
  return Boolean(username && password && Number.isInteger(bodyId) && bodyId > 0);
}

export function getSmsTemplatesStatus() {
  const hasCreds = Boolean(process.env['MELIPAYAMAK_USERNAME'] && process.env['MELIPAYAMAK_PASSWORD']);
  const otpBodyId = Number(process.env['MELIPAYAMAK_PATTERN_BODY_ID']);
  const listingBodyId = Number(process.env['MELIPAYAMAK_LISTING_BODY_ID']);
  const renewBodyId = Number(process.env['MELIPAYAMAK_RENEW_BODY_ID']);
  return {
    credentialsConfigured: hasCreds,
    otpConfigured: hasCreds && Number.isInteger(otpBodyId) && otpBodyId > 0,
    listingConfigured: hasCreds && Number.isInteger(listingBodyId) && listingBodyId > 0,
    renewConfigured: hasCreds && Number.isInteger(renewBodyId) && renewBodyId > 0,
  };
}

const MELIPAYAMAK_ERROR_HINTS: Record<string, string> = {
  '0': 'نام کاربری یا رمز وب‌سرویس (API Key) اشتباه است',
  '-1': 'دسترسی وب‌سرویس غیرفعال است یا باید به جای رمز پنل از کلید API استفاده شود',
  '-2': 'محدودیت تعداد ارسال یا شماره گیرنده',
  '-3': 'خط خدماتی برای این حساب تعریف نشده است',
  '-4': 'کد متن (bodyId) در پنل ملی‌پیامک یافت نشد یا هنوز تایید نشده است',
  '-5': 'تعداد متغیرهای متن ارسالی با الگوی ثبت‌شده همخوانی ندارد',
  '-6': 'خطای داخلی سرور ملی‌پیامک',
  '-7': 'متن پیامک شامل کلمات فیلترشده است',
  '-10': 'وجود لینک غیرمجاز در متن پیامک',
  '2': 'اعتبار پنل پیامک کافی نیست',
  '11': 'پیامک ارسال نشد (وضعیت خط یا محدودیت پنل را بررسی کنید)',
  '35': 'شماره گیرنده در لیست سیاه مخابرات است',
};

export async function sendMelipayamakPattern(
  phone: string,
  text: string,
  bodyIdEnvName: 'MELIPAYAMAK_PATTERN_BODY_ID' | 'MELIPAYAMAK_LISTING_BODY_ID' | 'MELIPAYAMAK_RENEW_BODY_ID'
): Promise<{ status: 'sent' | 'failed' | 'queued_not_configured'; detail: string }> {
  const username = process.env['MELIPAYAMAK_USERNAME']?.trim();
  const password = process.env['MELIPAYAMAK_PASSWORD']?.trim();
  const bodyId = Number(process.env[bodyIdEnvName]);

  if (!username || !password || !Number.isInteger(bodyId) || bodyId <= 0) {
    return { status: 'queued_not_configured', detail: `الگوی ${bodyIdEnvName} تنظیم نشده است` };
  }

  try {
    const response = await fetch('https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber', {
      method: 'POST',
      // Bound provider latency (mirrors paymentGateways): a hung SMS
      // provider must not stall OTP requests or the retry queue forever.
      signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        password,
        text,
        to: phone,
        bodyId,
      }),
    });

    if (!response.ok) {
      const bodyPreview = (await response.text().catch(() => '')).slice(0, 120);
      return {
        status: 'failed',
        detail: `HTTP ${response.status}${bodyPreview ? ` — ${bodyPreview}` : ''}`,
      };
    }

    const data = (await response.json().catch(() => null)) as
      | { RetStatus?: number; Value?: string | number; StrRetStatus?: string }
      | null;

    const valueStr = data?.Value !== undefined && data?.Value !== null ? String(data.Value).trim() : '';
    const hint = MELIPAYAMAK_ERROR_HINTS[valueStr];

    if (!data || data.RetStatus !== 1 || hint) {
      const parts = [
        `RetStatus=${data?.RetStatus ?? 'null'}`,
        `Value=${valueStr || 'empty'}`,
        `StrRetStatus=${data?.StrRetStatus ?? 'empty'}`,
        hint ? `(${hint})` : '',
      ].filter(Boolean);
      return { status: 'failed', detail: parts.join(' | ').slice(0, 220) };
    }

    return { status: 'sent', detail: (valueStr || 'OK').slice(0, 120) };
  } catch (error) {
    const cause =
      error instanceof Error && 'cause' in error && error.cause instanceof Error
        ? ` (${error.cause.message})`
        : '';
    const detail = `${error instanceof Error ? error.message : 'Network error'}${cause}`;
    // Distinguish transport failures (timeout/DNS/connect — often a VPN or
    // routing issue on the server's network) from provider rejections
    // (panel credentials/credit/pattern), so OTP responses can tell the
    // user which one actually happened.
    const causeCode = (
      error as { cause?: { code?: unknown } } | null
    )?.cause?.code;
    const errName = error instanceof Error ? error.name : '';
    const isNetwork =
      errName === 'TimeoutError' ||
      errName === 'AbortError' ||
      detail.startsWith('fetch failed') ||
      (typeof causeCode === 'string' && causeCode.startsWith('UND_ERR'));
    return {
      status: 'failed',
      detail: (isNetwork ? `NETWORK: ${detail}` : detail).slice(0, 200),
    };
  }
}

export async function sendMelipayamakOtp(phone: string, code: string): Promise<void> {
  const result = await sendMelipayamakPattern(phone, code, 'MELIPAYAMAK_PATTERN_BODY_ID');
  if (result.status === 'queued_not_configured') {
    throw new Error('MELIPAYAMAK_NOT_CONFIGURED');
  }
  if (result.status !== 'sent') {
    console.error('Melipayamak send rejected:', result.detail);
    throw new Error(
      result.detail.startsWith('NETWORK:') ? 'SMS_PROVIDER_UNAVAILABLE' : 'SMS_PROVIDER_REJECTED'
    );
  }
}
