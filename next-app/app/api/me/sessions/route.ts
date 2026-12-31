import { cookies } from 'next/headers';
import {
  findActiveSessionIdByToken,
  getOrCreateUser,
  listUserSessions,
  revokeOtherUserSessions,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { SESSION_COOKIE_NAME } from '@shared/lib/session.ts';
import { requireAuth } from '../../../../lib/auth';
import { jsonError } from '../../../../lib/http';
import { checkDbRateLimit } from '../../../../lib/rate-limit';

// Port of GET /api/me/sessions + POST /api/me/sessions/revoke-others
// (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

async function currentSessionId(): Promise<number | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return findActiveSessionIdByToken(token);
}

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const sessions = await listUserSessions(user.id, await currentSessionId());
    return Response.json({ sessions });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت نشست‌های فعال'));
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;
  const limited = await checkDbRateLimit(
    req,
    'session-revoke',
    30,
    60_000,
    'تعداد تلاش برای لغو نشست‌ها زیاد است؛ لطفاً کمی صبر کنید.'
  );
  if (limited) return limited;
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const revoked = await revokeOtherUserSessions(user.id, await currentSessionId());
    return Response.json({ ok: true, revoked });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در لغو نشست‌های دیگر'));
  }
}
