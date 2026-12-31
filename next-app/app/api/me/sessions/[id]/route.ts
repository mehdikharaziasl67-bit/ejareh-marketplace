import { cookies } from 'next/headers';
import {
  findActiveSessionIdByToken,
  getOrCreateUser,
  revokeUserSession,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { SESSION_COOKIE_NAME } from '@shared/lib/session.ts';
import { requireAuth } from '../../../../../lib/auth';
import { jsonError } from '../../../../../lib/http';
import { checkDbRateLimit } from '../../../../../lib/rate-limit';

// Port of DELETE /api/me/sessions/:id (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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
    const { id } = await params;
    const sessionId = Number.parseInt(id, 10);
    if (!Number.isFinite(sessionId) || sessionId <= 0) {
      return jsonError(400, 'شناسه نشست معتبر نیست.');
    }
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
    const currentSessionId = await findActiveSessionIdByToken(token);
    const result = await revokeUserSession(user.id, sessionId, currentSessionId);
    if (result === 'current') {
      return jsonError(
        400,
        'نشست فعلی را از اینجا نمی‌توانید لغو کنید؛ برای خروج از دکمه خروج استفاده کنید.'
      );
    }
    if (result === 'not_found') {
      return jsonError(404, 'نشست یافت نشد یا قبلاً لغو شده است.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در لغو نشست'));
  }
}
