import crypto from 'crypto';

// Runtime-only fallback secret ensures local preview starts cleanly even before JWT_SECRET is set.
// Always configure a strong JWT_SECRET in Settings -> Secrets for production deployments.
const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const MIN_SECRET_LENGTH = 16;

function getConfiguredSecret(): string | undefined {
  const configured = process.env['JWT_SECRET']?.trim();
  return configured && configured.length >= MIN_SECRET_LENGTH ? configured : undefined;
}

function isProductionRuntime(): boolean {
  return process.env['NODE_ENV'] === 'production';
}

/**
 * Fail fast in production when JWT_SECRET is missing/too short.
 * Without a stable secret, OTP code hashes become invalid on every restart
 * (users mid-login are locked out) and the deployment silently runs insecurely.
 */
export function assertJwtSecretConfigured(): void {
  if (!isProductionRuntime()) return;
  if (!getConfiguredSecret()) {
    throw new Error(
      'JWT_SECRET must be set (at least 16 characters) in production. Refusing to start with an ephemeral fallback secret.'
    );
  }
}

let fallbackSecretWarned = false;

function getSigningSecret(): string {
  const configured = getConfiguredSecret();
  if (configured) return configured;
  if (isProductionRuntime()) {
    // Defense in depth: never silently fall back to an ephemeral secret in production.
    throw new Error('JWT_SECRET must be set (at least 16 characters) in production.');
  }
  if (!fallbackSecretWarned) {
    fallbackSecretWarned = true;
    console.warn(
      '[security] JWT_SECRET is not set; using an ephemeral per-process secret. OTP codes will be invalidated on restart. Set a strong JWT_SECRET in production.'
    );
  }
  return RUNTIME_FALLBACK_SECRET;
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
