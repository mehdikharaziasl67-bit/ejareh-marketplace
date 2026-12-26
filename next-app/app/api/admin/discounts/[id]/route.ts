import { z } from 'zod';
import {
  deleteAdminDiscountCode,
  toggleAdminDiscountCode,
} from '@shared/db/promoAndSmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

/** Port of PATCH /api/admin/discounts/:id (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id: rawId } = await params;
  const id = Number(rawId);
  const parsed = z.object({ isActive: z.boolean() }).safeParse(await parseJsonBody(req));
  if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات نامعتبر است.');
  }
  try {
    const updated = await toggleAdminDiscountCode(id, parsed.data.isActive);
    if (!updated) {
      return jsonError(404, 'کد تخفیف یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در تغییر وضعیت کد تخفیف'));
  }
}

/** Port of DELETE /api/admin/discounts/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonError(400, 'شناسه نامعتبر است.');
  }
  try {
    const deleted = await deleteAdminDiscountCode(id);
    if (!deleted) {
      return jsonError(404, 'کد تخفیف یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف کد تخفیف'));
  }
}
