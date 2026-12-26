import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { createRenterReviewRecord } from '@shared/db/trustAndRevenueRepo.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const renterReviewSchema = z.object({
  rating: z.number().min(1).max(5),
  onTimeReturn: z.boolean().default(true),
  itemConditionOk: z.boolean().default(true),
  comment: z.string().max(800).default(''),
});

/** Port of POST /api/requests/:id/renter-review (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const requestId = Number(id);
  const parsed = renterReviewSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات امتیازدهی نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const created = await createRenterReviewRecord(requestId, user.id, parsed.data);
    if (!created) {
      return jsonError(404, 'درخواست اجاره یافت نشد.');
    }
    return Response.json({ ok: true, review: created }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'فقط مالک این قرارداد مجاز به امتیازدهی است.');
    }
    if (error instanceof Error && error.message === 'NOT_COMPLETED') {
      return jsonError(400, 'امتیازدهی پس از پایان و تأیید بازگشت کالا امکان‌پذیر است.');
    }
    // Express parity: fixed message (e.g. duplicate review), not sanitized detail.
    return jsonError(500, 'امتیاز این قرارداد قبلاً ثبت شده است یا خطایی رخ داد.');
  }
}
