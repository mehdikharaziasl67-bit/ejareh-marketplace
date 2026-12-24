import crypto from 'crypto';

// Runtime-only fallback secret ensures local preview starts cleanly even before JWT_SECRET is set.
// Always configure a strong JWT_SECRET in Settings -> Secrets for production deployments.
const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env['JWT_SECRET'];
  return configured && configured.trim().length >= 16 ? configured.trim() : RUNTIME_FALLBACK_SECRET;
}

export function hashOtpCode(phone: string, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${phone}:${code}`)
    .digest('hex');
}

export function verifyOtpHash(phone: string, code: string, storedHash: string): boolean {
  const computed = Buffer.from(hashOtpCode(phone, code), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}
