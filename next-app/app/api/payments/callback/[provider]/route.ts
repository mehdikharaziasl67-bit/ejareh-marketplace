import {
  getOrderForGatewayCallback,
  markGatewayOrderFailed,
  settleGatewayOrderAtomically,
} from '@shared/db/trustAndRevenueRepo.ts';
import {
  verifyGatewayPayment,
  type PaymentGatewayProvider,
} from '@shared/lib/paymentGateways.ts';
import { getPublicBaseUrl } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

/** Port of GET /api/payments/callback/:provider (src/server/routes/billing.ts). */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  // Unauthenticated by necessity (browser redirect back from the bank);
  // throttle forged-callback spam against the verify endpoint/database.
  const limited = await checkDbRateLimit(
    req,
    'payment-callback',
    60,
    10 * 60_000,
    'تعداد تلاش بازگشت از درگاه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.',
  );
  if (limited) return limited;

  const { provider: rawParam } = await params;
  const rawProvider = String(rawParam || '').toLowerCase();
  const searchParams = new URL(req.url).searchParams;
  const orderCode = (searchParams.get('order') ?? '').trim();

  const safeRedirect = (status: 'success' | 'failed' | 'cancelled', code?: string) => {
    const qs = new URLSearchParams({ tab: 'billing', payment: status });
    if (code) qs.set('order', code);
    return Response.redirect(new URL(`/dashboard?${qs.toString()}`, getPublicBaseUrl(req)), 302);
  };

  if (rawProvider !== 'zarinpal' && rawProvider !== 'zibal') {
    return safeRedirect('failed', orderCode);
  }
  const provider: PaymentGatewayProvider = rawProvider;

  try {
    const authority =
      provider === 'zarinpal'
        ? String(searchParams.get('Authority') ?? '').trim()
        : String(searchParams.get('trackId') ?? '').trim();

    const order = await getOrderForGatewayCallback(orderCode, authority);
    if (!order) {
      return safeRedirect('failed', orderCode);
    }

    if (order.status === 'paid' || order.status === 'waived') {
      return safeRedirect('success', order.orderCode);
    }

    const isCancelled =
      provider === 'zarinpal'
        ? String(searchParams.get('Status') ?? '').toUpperCase() !== 'OK'
        : String(searchParams.get('success') ?? '') !== '1';

    if (isCancelled || !authority) {
      await markGatewayOrderFailed(order.id, 'تراکنش توسط کاربر لغو یا در درگاه ناموفق شد.');
      return safeRedirect('cancelled', order.orderCode);
    }

    // Strictly verify exact DB amount server-to-server against the gateway
    const verification = await verifyGatewayPayment({
      provider,
      trackingId: authority,
      amountToman: Number(order.amount),
    });

    if (!verification.verified) {
      await markGatewayOrderFailed(order.id, 'تأیید تراکنش توسط درگاه بانکی انجام نشد.');
      return safeRedirect('failed', order.orderCode);
    }

    await settleGatewayOrderAtomically(order.id, verification.refId);
    return safeRedirect('success', order.orderCode);
  } catch (error) {
    console.error('Payment callback error:', error);
    return safeRedirect('failed', orderCode);
  }
}
