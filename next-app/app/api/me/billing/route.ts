import { getOrCreateUser } from '@shared/db/repository.ts';
import { getUserOrdersAndListings } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of GET /api/me/billing (src/server/routes/billing.ts). */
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
    const data = await getUserOrdersAndListings(user.id);
    return Response.json(data);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت سوابق مالی'));
  }
}
