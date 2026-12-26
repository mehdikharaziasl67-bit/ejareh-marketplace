import {
  getOrCreateUser,
  markNotificationReadAuthorized,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of PATCH /api/notifications/:id/read (src/server/routes/requests.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const notificationId = Number(id);
  if (!Number.isInteger(notificationId) || notificationId <= 0) {
    return jsonError(400, 'شناسه اعلان نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await markNotificationReadAuthorized(notificationId, user.id);
    if (!updated) {
      return jsonError(404, 'اعلان موردنظر یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت وضعیت اعلان'));
  }
}
