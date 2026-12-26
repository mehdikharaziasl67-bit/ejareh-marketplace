import { adminRemoveBlacklistEntry } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of DELETE /api/admin/blacklist/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const entryId = Number(id);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return jsonError(400, 'شناسه رکورد نامعتبر است.');
  }
  try {
    const deleted = await adminRemoveBlacklistEntry(entryId);
    if (!deleted) {
      return jsonError(404, 'رکورد یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف از لیست سیاه'));
  }
}
