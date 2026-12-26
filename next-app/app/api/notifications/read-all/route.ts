import { getOrCreateUser, markAllNotificationsRead } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of POST /api/notifications/read-all (src/server/routes/requests.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    await markAllNotificationsRead(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بروزرسانی اعلان‌ها'));
  }
}
