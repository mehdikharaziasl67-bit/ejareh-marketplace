import { listAdminDiscountCodes, listAdminSmsLogs } from '@shared/db/promoAndSmsRepo.ts';
import { getSmsTemplatesStatus } from '@shared/lib/melipayamak.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of GET /api/admin/promos-and-sms (src/server/routes/admin.ts). */
export async function GET(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  try {
    const [discounts, smsLogs] = await Promise.all([
      listAdminDiscountCodes(),
      listAdminSmsLogs(80),
    ]);
    return Response.json({
      discounts,
      smsLogs,
      smsTemplates: getSmsTemplatesStatus(),
    });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت اطلاعات پیامک و تخفیف'));
  }
}
