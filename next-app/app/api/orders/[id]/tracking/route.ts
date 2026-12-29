import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { submitOrderTrackingRef } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  trackingRef: z.string().trim().min(6, 'کد پیگیری بانکی باید حداقل ۶ رقم باشد.').max(40),
  payerCardLast4: z.string().trim().min(4, '۴ رقم آخر کارت مبدأ الزامی است.').max(10),
  payerName: z.string().trim().min(3, 'نام صاحب کارت واریزکننده الزامی است.').max(80),
  receiptImageUrl: z.string().max(600_000).optional().nullable(),
});

/** Port of POST /api/orders/:id/tracking (src/server/routes/billing.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = await checkDbRateLimit(
    req,
    'tracking-submit',
    8,
    15 * 60_000,
    'تعداد تلاش ثبت کد پیگیری کارت‌به‌کارت در ۱۵ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.',
  );
  if (limited) return limited;

  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const orderId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(orderId) || orderId <= 0 || !parsed.success) {
    const firstIssue = parsed.success ? null : parsed.error.issues[0]?.message;
    return jsonError(
      400,
      firstIssue ||
        'مشخصات واریز کارت‌به‌کارت (کد پیگیری ۶ تا ۲۴ رقمی، ۴ رقم آخر کارت و نام صاحب کارت) را کامل وارد کنید.',
    );
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await submitOrderTrackingRef(orderId, user.id, {
      trackingRef: parsed.data.trackingRef,
      payerCardLast4: parsed.data.payerCardLast4,
      payerName: parsed.data.payerName,
      receiptImageUrl: parsed.data.receiptImageUrl ?? null,
    });
    if (!updated) {
      return jsonError(404, 'سفارش یافت نشد.');
    }
    return Response.json({ ok: true, order: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(
        403,
        'حساب کاربری شما غیرفعال شده است و امکان ثبت فیش ندارید. برای پیگیری با مدیریت تماس بگیرید.',
      );
    }
    if (error instanceof Error && error.message === 'ALREADY_SETTLED') {
      return jsonError(400, 'این سفارش قبلاً تسویه یا تأیید شده است.');
    }
    if (error instanceof Error && error.message === 'DUPLICATE_TRACKING_REF') {
      return jsonError(
        409,
        'این کد پیگیری قبلاً برای سفارش دیگری ثبت شده است و قابل استفاده مجدد نیست. لطفاً کد پیگیری واقعی و یکتای تراکنش جدید را وارد کنید.',
      );
    }
    if (error instanceof Error && error.message === 'DUPLICATE_RECEIPT_IMAGE') {
      return jsonError(
        409,
        'این تصویر رسید قبلاً برای سفارش دیگری ثبت شده است و قابل استفاده مجدد نیست. لطفاً تصویر رسید واقعی و یکتای تراکنش جدید را ارسال کنید.',
      );
    }
    if (error instanceof Error && error.message === 'MAX_ATTEMPTS_EXCEEDED') {
      return jsonError(
        429,
        'حداکثر تعداد تلاش مجاز (۳ بار) برای ثبت کد پیگیری این فاکتور تکمیل شده است. لطفاً از درگاه پرداخت آنلاین استفاده کنید یا با پشتیبانی تماس بگیرید.',
      );
    }
    if (error instanceof Error && error.message.startsWith('VALIDATION:')) {
      return jsonError(400, error.message.slice('VALIDATION:'.length));
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت کد پیگیری'));
  }
}
