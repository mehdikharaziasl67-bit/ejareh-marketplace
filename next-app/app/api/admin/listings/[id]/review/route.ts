import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { adminReviewListing } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  action: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional(),
  sendEmergencySms: z.boolean().optional(),
});

/** Port of POST /api/admin/listings/:id/review (src/server/routes/admin.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات بررسی آگهی نامعتبر است.');
  }
  if (parsed.data.action === 'reject' && (!parsed.data.reason || parsed.data.reason.trim().length < 3)) {
    return jsonError(400, 'لطفاً دلیل رد آگهی را حداقل در ۳ حرف بنویسید.');
  }
  try {
    const admin = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await adminReviewListing(
      listingId,
      admin.id,
      parsed.data.action,
      parsed.data.reason,
      Boolean(parsed.data.sendEmergencySms),
    );
    if (!updated) {
      return jsonError(404, 'آگهی یافت نشد.');
    }
    return Response.json({ ok: true, status: updated.status });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بررسی آگهی'));
  }
}
