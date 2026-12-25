import { z } from 'zod';
import { createRentalRequestRecord, getOrCreateUser } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const createRequestSchema = z.object({
  listingId: z.coerce.number().int().positive(),
  startDateLabel: z.string().min(1).max(40),
  endDateLabel: z.string().min(1).max(40),
  days: z.number().int().min(1).max(1825),
  notes: z.string().max(500).optional(),
});

/** Port of POST /api/requests (src/server/routes/requests.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = createRequestSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات درخواست اجاره نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const created = await createRentalRequestRecord(user.id, parsed.data);
    if (!created) {
      return jsonError(404, 'کالای موردنظر یافت نشد.');
    }
    return Response.json({ request: created }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(403, 'حساب شما مسدود است و امکان ثبت درخواست اجاره ندارید.');
    }
    if (error instanceof Error && error.message === 'SELF_REQUEST') {
      return jsonError(400, 'امکان ثبت درخواست اجاره برای آگهی خودتان وجود ندارد.');
    }
    if (error instanceof Error && error.message === 'DUPLICATE_DATE_REQUEST') {
      return jsonError(
        409,
        'شما قبلاً برای این کالا در این بازه زمانی درخواست فعال دارید. برای افزایش مدت، از بخش «تمدید تاریخ اجاره» فقط تاریخ جدید را انتخاب کنید.',
      );
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت درخواست اجاره'));
  }
}
