import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { submitUserKyc } from '@shared/db/trustAndRevenueRepo.ts';
import {
  isValidIranianNationalCode,
  normalizeDigits,
} from '@shared/utils/nationalCode.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const kycSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  nationalCode: z.string().min(10).max(14),
  bankCardLast4: z.string().min(4).max(8),
});

/** Port of POST /api/me/kyc (src/server/routes/requests.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = kycSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'نام، کد ملی ۱۰ رقمی و ۴ رقم آخر کارت بانکی الزامی است.');
  }
  const cleanNational = normalizeDigits(parsed.data.nationalCode);
  const cleanCard4 = normalizeDigits(parsed.data.bankCardLast4).slice(-4);
  if (!isValidIranianNationalCode(cleanNational)) {
    return jsonError(400, 'کد ملی وارد شده معتبر نیست.');
  }
  if (!/^\d{4}$/.test(cleanCard4)) {
    return jsonError(400, '۴ رقم آخر کارت بانکی باید عدد ۴ رقمی باشد.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await submitUserKyc(user.id, {
      fullName: parsed.data.fullName,
      nationalCode: cleanNational,
      bankCardLast4: cleanCard4,
    });
    return Response.json({ kycStatus: updated.kycStatus, ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(403, 'این کد ملی در لیست سیاه سیستم مسدود شده است.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت احراز هویت'));
  }
}
