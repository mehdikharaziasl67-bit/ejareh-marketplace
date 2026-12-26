import { adminDeleteOrder } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of DELETE /api/admin/orders/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const orderId = Number(id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return jsonError(400, 'شناسه سفارش نامعتبر است.');
  }
  try {
    const deleted = await adminDeleteOrder(orderId);
    if (!deleted) {
      return jsonError(404, 'سفارش یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف سفارش'));
  }
}
