import { z } from 'zod';
import { adminReviewOrder } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  action: z.enum(['approve', 'reject', 'waive']),
  adminNote: z.string().max(400).optional(),
});

/** Port of POST /api/admin/orders/:id/review (src/server/routes/admin.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const orderId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(orderId) || orderId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات بررسی سفارش نامعتبر است.');
  }
  try {
    const updated = await adminReviewOrder(orderId, parsed.data.action, parsed.data.adminNote);
    if (!updated) {
      return jsonError(404, 'سفارش یافت نشد.');
    }
    return Response.json({ ok: true, order: updated });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بررسی سفارش'));
  }
}
