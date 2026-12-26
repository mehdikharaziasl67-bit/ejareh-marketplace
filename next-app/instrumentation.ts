/**
 * Server startup hooks for the Next.js process. The legacy Express server
 * runs its periodic sweeps from server.ts; the unpaid-payment reminder
 * sweep is registered here so both stacks send the same payment nudges.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const globalForJobs = globalThis as typeof globalThis & {
    __ejarehPaymentReminderJob?: boolean;
  };
  if (globalForJobs.__ejarehPaymentReminderJob) return;
  globalForJobs.__ejarehPaymentReminderJob = true;

  const { sendUnpaidPaymentReminders } = await import(
    '@shared/db/trustAndRevenueRepo.ts'
  );
  const run = () => {
    sendUnpaidPaymentReminders()
      .then((res) => {
        if (res.reminded > 0) {
          console.log(`[payments] Sent ${res.reminded} unpaid-payment reminder(s).`);
        }
      })
      .catch((err) => console.error('[payments] Unpaid payment reminder sweep error:', err));
  };

  const initial = setTimeout(run, 15_000);
  initial.unref?.();
  const periodic = setInterval(run, 6 * 60 * 60_000);
  periodic.unref?.();
}
