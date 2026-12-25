import {
  getOrCreateUser,
  markConversationReadForUser,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of POST /api/conversations/:id/read (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const convId = Number(id);
  if (!Number.isInteger(convId) || convId <= 0) {
    return jsonError(400, 'شناسه گفتگو نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const marked = await markConversationReadForUser(convId, user.id);
    if (marked === null) {
      return jsonError(404, 'گفتگو یافت نشد.');
    }
    return Response.json({ ok: true, marked });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'دسترسی به این گفتگو ندارید.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت خواندن پیام‌ها'));
  }
}
