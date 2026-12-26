import { z } from 'zod';
import { adminSendUserNotification } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().min(3).max(500),
});

/** Port of POST /api/admin/users/:id/notify (src/server/routes/admin.ts). */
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
    return jsonError(400, 'عنوان و متن اعلان معتبر وارد کنید.');
  }
  try {
    const created = await adminSendUserNotification(
      targetUserId,
      parsed.data.title,
      parsed.data.description,
    );
    if (!created) {
      return jsonError(404, 'کاربر یافت نشد.');
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ارسال اعلان'));
  }
}
