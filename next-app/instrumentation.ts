/**
 * Server startup hooks for the Next.js process (parity with server.ts):
 * fail-fast JWT_SECRET guard in production, periodic expiry/reminder/SMS
 * sweeps, and rate-limit table cleanup.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { assertJwtSecretConfigured } = await import('@shared/lib/jwt.ts');
  assertJwtSecretConfigured();

  const globalForJobs = globalThis as typeof globalThis & {
    __ejarehBackgroundJobsStarted?: boolean;
  };
  if (globalForJobs.__ejarehBackgroundJobsStarted) return;
  globalForJobs.__ejarehBackgroundJobsStarted = true;

  const [
    { sendPreExpiryRenewalReminders, processPendingSmsQueue },
    { expireStaleListings, sendUnpaidPaymentReminders },
    { startRateLimitCleanup },
    { purgeExpiredOtpCodes },
  ] = await Promise.all([
    import('@shared/db/promoAndSmsRepo.ts'),
    import('@shared/db/trustAndRevenueRepo.ts'),
    import('@shared/server/rateLimit.ts'),
    import('@shared/db/repository.ts'),
  ]);

  startRateLimitCleanup();

  const runExpirySweep = () => {
    sendPreExpiryRenewalReminders()
      .then((res) => {
        if (res.reminded > 0) {
          console.log(`[listings] Sent ${res.reminded} pre-expiry renewal reminder(s).`);
        }
      })
      .catch((err) => console.error('[listings] Renewal reminder sweep error:', err));
    expireStaleListings()
      .then((count) => {
        if (count > 0) {
          console.log(`[listings] Expired ${count} stale listing(s).`);
        }
      })
      .catch((err) => console.error('[listings] Expiry sweep error:', err));
    sendUnpaidPaymentReminders()
      .then((res) => {
        if (res.reminded > 0) {
          console.log(`[payments] Sent ${res.reminded} unpaid-payment reminder(s).`);
        }
      })
      .catch((err) => console.error('[payments] Unpaid payment reminder sweep error:', err));
    purgeExpiredOtpCodes()
      .then((count) => {
        if (count > 0) console.log(`[otp] Purged ${count} expired OTP code(s).`);
      })
      .catch((err) => console.error('[otp] Purge sweep error:', err));
  };

  const initialExpiryTimer = setTimeout(runExpirySweep, 10_000);
  initialExpiryTimer.unref?.();
  const periodicExpiryTimer = setInterval(runExpirySweep, 6 * 60 * 60_000);
  periodicExpiryTimer.unref?.();

  const runSmsQueueSweep = () => {
    processPendingSmsQueue()
      .then((res) => {
        if (res.processed > 0) {
          console.log(`[sms] Processed ${res.processed} queued SMS (${res.sent} sent).`);
        }
      })
      .catch((err) => console.error('[sms] SMS queue sweep error:', err));
  };

  const initialSmsTimer = setTimeout(runSmsQueueSweep, 15_000);
  initialSmsTimer.unref?.();
  const periodicSmsTimer = setInterval(runSmsQueueSweep, 5 * 60_000);
  periodicSmsTimer.unref?.();
}
