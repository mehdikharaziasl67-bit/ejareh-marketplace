import { getMyListingStats, getOrCreateUser } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '../../../../lib/auth';
import { jsonError } from '../../../../lib/http';

// Port of GET /api/me/listing-stats (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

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
    const stats = await getMyListingStats(user.id);
    return Response.json(stats);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت آمار آگهی‌ها'));
  }
}
