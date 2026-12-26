import { getOrCreateUser, toggleFavoriteRecord } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

/** Port of POST /api/favorites/toggle (src/server/routes/listings.ts). */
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
    const result = await toggleFavoriteRecord(user.id, listingId);
    return Response.json(result);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در تغییر نشان‌شده'));
  }
}
