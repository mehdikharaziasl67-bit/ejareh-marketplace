import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { adminBulkReviewListings } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  listingIds: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum(['approve', 'pause']),
});

/** Port of POST /api/admin/listings/bulk-review (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'لیست آگهی‌ها یا عملیات گروهی نامعتبر است.');
  }
  try {
    const admin = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const count = await adminBulkReviewListings(parsed.data.listingIds, admin.id, parsed.data.action);
    return Response.json({ ok: true, count });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در عملیات گروهی آگهی‌ها'));
  }
}
