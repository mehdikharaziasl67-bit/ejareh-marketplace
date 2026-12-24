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

export async function sendMelipayamakPattern(
  phone: string,
  text: string,
  bodyIdEnvName: 'MELIPAYAMAK_PATTERN_BODY_ID' | 'MELIPAYAMAK_LISTING_BODY_ID' | 'MELIPAYAMAK_RENEW_BODY_ID'
): Promise<{ status: 'sent' | 'failed' | 'queued_not_configured'; detail: string }> {
  const username = process.env['MELIPAYAMAK_USERNAME'];
  const password = process.env['MELIPAYAMAK_PASSWORD'];
  const bodyId = Number(process.env[bodyIdEnvName]);

  if (!username || !password || !Number.isInteger(bodyId) || bodyId <= 0) {
    return { status: 'queued_not_configured', detail: `الگوی ${bodyIdEnvName} تنظیم نشده است` };
  }

  try {
    const response = await fetch('https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber', {
      method: 'POST',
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
      return { status: 'failed', detail: `HTTP ${response.status}` };
    }

    const data = (await response.json().catch(() => null)) as
      | { RetStatus?: number; Value?: string; StrRetStatus?: string }
      | null;

    if (!data || data.RetStatus !== 1) {
      return { status: 'failed', detail: String(data?.StrRetStatus ?? 'Rejected by provider').slice(0, 120) };
    }

    return { status: 'sent', detail: String(data.Value ?? 'OK').slice(0, 120) };
  } catch (error) {
    return {
      status: 'failed',
      detail: error instanceof Error ? error.message.slice(0, 120) : 'Network error',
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
    throw new Error('SMS_PROVIDER_REJECTED');
  }
}
