import { sendPreExpiryRenewalReminders } from '@shared/db/promoAndSmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of POST /api/admin/sms/send-renewal-reminders (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  try {
    const result = await sendPreExpiryRenewalReminders();
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در اجرای یادآوری تمدید'));
  }
}
