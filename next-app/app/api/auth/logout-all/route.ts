import {
  getOrCreateUser,
  revokeAllUserSessionsForUser,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { applyClearSessionCookie, requireAuth } from '../../../../lib/auth';
import { jsonError } from '../../../../lib/http';

// Port of POST /api/auth/logout-all (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    await revokeAllUserSessionsForUser(user.id);
    const res = Response.json({ ok: true });
    return applyClearSessionCookie(res);
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در خروج از همه دستگاه‌ها')
    );
  }
}
