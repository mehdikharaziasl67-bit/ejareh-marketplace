import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { saveRequestHandover } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { PROFILE_INCOMPLETE_ERROR, PROFILE_INCOMPLETE_MESSAGE } from '@shared/lib/profileCompleteness.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const handoverSchema = z.object({
  photos: z.array(z.string().max(460_000)).max(6).default([]),
  note: z.string().max(1200).default(''),
  confirm: z.boolean().default(true),
});

/** Port of POST /api/requests/:id/handover (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const requestId = Number(id);
  const parsed = handoverSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات صورت‌جلسه تحویل نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await saveRequestHandover(requestId, user.id, 'handover', parsed.data);
    if (!updated) {
      return jsonError(404, 'درخواست اجاره یافت نشد.');
    }
    return Response.json({ ok: true, request: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'دسترسی به این صورت‌جلسه ندارید.');
    }
    if (error instanceof Error && error.message === PROFILE_INCOMPLETE_ERROR) {
      return jsonError(422, PROFILE_INCOMPLETE_MESSAGE);
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت صورت‌جلسه تحویل'));
  }
}
