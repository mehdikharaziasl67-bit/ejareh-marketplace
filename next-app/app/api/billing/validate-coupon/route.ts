import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import {
  resolveDiscountPreviewOrderType,
  validateAndComputeDiscount,
} from '@shared/db/promoAndSmsRepo.ts';
import { getMonetizationSettingsRow } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  code: z.string().trim().min(3).max(32),
  orderType: z
    .enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency'])
    .optional(),
});

/** Port of POST /api/billing/validate-coupon (src/server/routes/billing.ts). */
export async function POST(req: Request) {
  // Throttled like the Express stack: without a limit this endpoint is an
  // oracle for brute-forcing valid discount codes.
  const limited = await checkDbRateLimit(
    req,
    'coupon-validate',
    10,
    10 * 60_000,
    'تعداد تلاش برای بررسی کد تخفیف در ۱۰ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.',
  );
  if (limited) return limited;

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
    const effectiveOrderType =
      parsed.data.orderType ?? (await resolveDiscountPreviewOrderType(parsed.data.code)) ?? 'pelle';
    const s = await getMonetizationSettingsRow();
    const baseAmount =
      effectiveOrderType === 'ladder'
        ? Number(s.ladderFee)
        : effectiveOrderType === 'pelle'
          ? Number(s.pelleFee)
          : effectiveOrderType === 'urgent'
            ? Number(s.urgentFee)
            : effectiveOrderType === 'renew'
              ? Number(s.renewFee)
              : effectiveOrderType === 'package_pro'
                ? Number(s.proPackagePrice)
                : effectiveOrderType === 'package_agency'
                  ? Number(s.agencyPackagePrice)
                  : Number(s.itemListingFee);
    const result = await validateAndComputeDiscount(
      user.id,
      parsed.data.code,
      effectiveOrderType,
      baseAmount,
    );
    if ('error' in result) {
      return jsonError(400, result.error);
    }
    return Response.json({
      valid: true,
      code: result.code,
      title: result.title,
      orderType: effectiveOrderType,
      baseAmount,
      discountAmount: result.discountAmount,
      finalAmount: result.finalAmount,
    });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بررسی کد تخفیف'));
  }
}
