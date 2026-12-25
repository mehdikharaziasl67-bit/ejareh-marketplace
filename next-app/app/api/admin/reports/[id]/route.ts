import { z } from 'zod';
import { adminUpdateReportStatus } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({ status: z.enum(['open', 'reviewing', 'resolved']) });

/** Port of PATCH /api/admin/reports/:id (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const reportId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(reportId) || reportId <= 0 || !parsed.success) {
    return jsonError(400, 'وضعیت گزارش نامعتبر است.');
  }
  try {
    const updated = await adminUpdateReportStatus(reportId, parsed.data.status);
    if (!updated) {
      return jsonError(404, 'گزارش یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بروزرسانی گزارش'));
  }
}
