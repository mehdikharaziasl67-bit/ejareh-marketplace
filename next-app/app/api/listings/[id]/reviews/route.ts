import { z } from 'zod';
import { createReviewRecord, getOrCreateUser } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

/** Port of POST /api/listings/:id/reviews (src/server/routes/listings.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  const parsed = reviewSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
    return jsonError(400, 'امتیاز (۱ تا ۵) و متن نظر (حداقل ۵ حرف) الزامی است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const result = await createReviewRecord(
      listingId,
      { id: user.id, fullName: user.fullName, avatarInitials: user.avatarInitials },
      parsed.data,
    );
    if (!result) {
      return jsonError(404, 'آگهی موردنظر یافت نشد.');
    }
    return Response.json(result, { status: 201 });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت نظر'));
  }
}
