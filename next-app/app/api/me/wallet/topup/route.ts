import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { createWalletTopupOrder } from '@shared/db/trustAndRevenueRepo.ts';
import { WALLET_TOPUP_MAX, WALLET_TOPUP_MIN } from '@shared/lib/billingPolicy.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  amount: z.coerce.number().int().min(WALLET_TOPUP_MIN).max(WALLET_TOPUP_MAX),
});

/** Port of POST /api/me/wallet/topup (src/server/routes/billing.ts). */
export async function POST(req: Request) {
  const limited = await checkDbRateLimit(
    req,
    'wallet-actions',
    20,
    10 * 60_000,
    'تعداد درخواست‌های کیف پول در ۱۰ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );
  if (limited) return limited;

  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(
      400,
      `مبلغ شارژ کیف پول نامعتبر است. حداقل ${WALLET_TOPUP_MIN.toLocaleString('fa-IR')} تومان و حداکثر ${WALLET_TOPUP_MAX.toLocaleString('fa-IR')} تومان می‌توانید شارژ کنید.`
    );
  }

  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const order = await createWalletTopupOrder(user.id, parsed.data.amount);
    return Response.json({ order }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_AMOUNT') {
      return jsonError(400, 'مبلغ شارژ کیف پول نامعتبر است.');
    }
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(
        403,
        'حساب کاربری شما غیرفعال شده است و امکان شارژ کیف پول ندارید. برای پیگیری با مدیریت تماس بگیرید.'
      );
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت سفارش شارژ کیف پول'));
  }
}
