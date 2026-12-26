import {
  getOrCreateConversationRecord,
  getOrCreateUser,
  getUserConversations,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

/** Port of POST /api/conversations (src/server/routes/requests.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const body = (await parseJsonBody(req)) as { listingId?: unknown } | undefined;
  const listingId = Number(body?.listingId);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return jsonError(400, 'شناسه کالا نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const conv = await getOrCreateConversationRecord(user.id, listingId);
    if (!conv) {
      return jsonError(404, 'کالا یافت نشد.');
    }
    const list = await getUserConversations(user.id);
    return Response.json({ conversationId: String(conv.id), conversations: list });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ایجاد گفتگو'));
  }
}
