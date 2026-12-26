import { getOrCreateUser, getUserNotifications } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of GET /api/notifications (src/server/routes/requests.ts). */
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const data = await getUserNotifications(user.id);
    return Response.json(data);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت اعلان‌ها'));
  }
}
