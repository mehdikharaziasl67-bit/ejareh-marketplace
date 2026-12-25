import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { validateAndComputeDiscount } from '@shared/db/promoAndSmsRepo.ts';
import { getMonetizationSettingsRow } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  code: z.string().trim().min(3).max(32),
  orderType: z.enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
});

/** Port of POST /api/billing/validate-coupon (src/server/routes/billing.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'کد تخفیف یا نوع سفارش نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const s = await getMonetizationSettingsRow();
    const baseAmount =
      parsed.data.orderType === 'ladder'
        ? Number(s.ladderFee)
        : parsed.data.orderType === 'pelle'
          ? Number(s.pelleFee)
          : parsed.data.orderType === 'urgent'
            ? Number(s.urgentFee)
            : parsed.data.orderType === 'renew'
              ? Number(s.renewFee)
              : parsed.data.orderType === 'package_pro'
                ? Number(s.proPackagePrice)
                : parsed.data.orderType === 'package_agency'
                  ? Number(s.agencyPackagePrice)
                  : Number(s.itemListingFee);
    const result = await validateAndComputeDiscount(
      user.id,
      parsed.data.code,
      parsed.data.orderType,
      baseAmount,
    );
    if ('error' in result) {
      return jsonError(400, result.error);
    }
    return Response.json({
      valid: true,
      code: result.code,
      title: result.title,
      baseAmount,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount,
    });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بررسی کد تخفیف'));
  }
}
