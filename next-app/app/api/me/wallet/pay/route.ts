import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import {
  WalletInsufficientBalanceError,
  WalletOrderNotPayableError,
  payOrderFromWallet,
} from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  orderId: z.coerce.number().int().positive(),
});

/** Port of POST /api/me/wallet/pay (src/server/routes/billing.ts). */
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
    return jsonError(400, 'شناسه سفارش نامعتبر است.');
  }

  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const result = await payOrderFromWallet(user.id, parsed.data.orderId);
    if (!result) {
      return jsonError(404, 'سفارش یافت نشد یا متعلق به شما نیست.');
    }
    return Response.json(result);
  } catch (error) {
    if (error instanceof WalletInsufficientBalanceError) {
      return jsonError(
        402,
        `موجودی کیف پول شما کافی نیست. مبلغ سفارش: ${error.requiredAmount.toLocaleString('fa-IR')} تومان، موجودی فعلی: ${error.currentBalance.toLocaleString('fa-IR')} تومان. ابتدا کیف پول را شارژ کنید.`
      );
    }
    if (error instanceof WalletOrderNotPayableError) {
      return jsonError(409, error.message);
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در پرداخت از کیف پول'));
  }
}
