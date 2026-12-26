import { z } from 'zod';
import { adminReviewUserKyc } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  action: z.enum(['verify', 'reject']),
  note: z.string().max(300).optional(),
});

/** Port of POST /api/admin/users/:id/kyc (src/server/routes/admin.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const targetUserId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات بررسی احراز هویت نامعتبر است.');
  }
  try {
    const updated = await adminReviewUserKyc(targetUserId, parsed.data.action, parsed.data.note);
    if (!updated) {
      return jsonError(404, 'کاربر یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بروزرسانی احراز هویت'));
  }
}
