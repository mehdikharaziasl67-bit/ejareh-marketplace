import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { createPromotionOrPackageOrder } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  orderType: z.enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
  listingId: z.coerce.number().int().positive().optional(),
  // No trackingRef at creation: card-to-card evidence is only accepted
  // through POST /api/orders/:id/tracking (full validation + receipt).
  couponCode: z.string().trim().max(32).optional(),
});

/** Port of POST /api/orders (src/server/routes/billing.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات سفارش ارتقا یا بسته نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const order = await createPromotionOrPackageOrder(user.id, parsed.data);
    const autoApplied = order.status === 'paid' || order.status === 'waived';
    return Response.json({ order, autoApplied }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(
        403,
        'حساب کاربری شما غیرفعال شده است و امکان ثبت سفارش جدید ندارید. برای پیگیری با مدیریت تماس بگیرید.'
      );
    }
    if (error instanceof Error && error.message === 'PROMOTION_REQUIRES_ACTIVE_LISTING') {
      return jsonError(
        400,
        'پله، فوری و نردبان فقط برای آگهی‌های فعال و تا پایان اعتبار ماه جاری یا دوره تمدید جدید قابل فعال‌سازی هستند.',
      );
    }
    if (error instanceof Error && error.message === 'LISTING_NOT_FOUND') {
      return jsonError(404, 'آگهی یافت نشد یا متعلق به شما نیست.');
    }
    if (error instanceof Error && error.message === 'RENEW_REQUIRES_SETTLED_LISTING') {
      return jsonError(
        400,
        'تمدید فقط برای آگهی‌هایی امکان‌پذیر است که هزینه انتشار آن‌ها تسویه شده و در وضعیت فعال، منقضی یا متوقف‌شده باشند.'
      );
    }
    if (error instanceof Error && error.message.startsWith('COUPON:')) {
      return jsonError(400, error.message.slice('COUPON:'.length));
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت سفارش'));
  }
}
