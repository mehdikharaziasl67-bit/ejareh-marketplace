import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import {
  attachGatewayAuthority,
  getMonetizationSettingsRow,
  getOrderByIdForUser,
} from '@shared/db/trustAndRevenueRepo.ts';
import {
  getConfiguredGateways,
  initiateGatewayPayment,
  type PaymentGatewayProvider,
} from '@shared/lib/paymentGateways.ts';
import { requireAuth } from '@/lib/auth';
import { getPublicBaseUrl, jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const schema = z.object({
  orderId: z.coerce.number().int().positive(),
  // NOTE: no client-chosen provider — the admin-configured gateway mode
  // (monetization settings) is authoritative.
});

/** Port of POST /api/payments/initiate (src/server/routes/billing.ts). */
export async function POST(req: Request) {
  const limited = await checkDbRateLimit(
    req,
    'payment-init',
    15,
    10 * 60_000,
    'تعداد درخواست اتصال به درگاه زیاد است؛ لطفاً کمی صبر کنید.',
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
      auth.user.phone,
    );
    const order = await getOrderByIdForUser(parsed.data.orderId, user.id);
    if (!order) {
      return jsonError(404, 'سفارش یافت نشد یا متعلق به شما نیست.');
    }
    if (order.status === 'paid' || order.status === 'waived') {
      return jsonError(400, 'این سفارش قبلاً تسویه شده است.');
    }
    if (Number(order.amount) <= 0) {
      return jsonError(400, 'مبلغ سفارش برای اتصال به درگاه نامعتبر است.');
    }

    const settings = await getMonetizationSettingsRow();
    // The admin-configured gateway mode is authoritative; a client may
    // not force initiation through the other gateway.
    const chosenProvider: PaymentGatewayProvider | null =
      settings.gatewayMode === 'zarinpal' || settings.gatewayMode === 'zibal'
        ? settings.gatewayMode
        : null;

    if (!chosenProvider) {
      return jsonError(400, 'درگاه آنلاین فعال نیست؛ لطفاً از روش کارت‌به‌کارت استفاده کنید.');
    }

    const configured = getConfiguredGateways();
    if (!configured[chosenProvider]) {
      return jsonError(
        503,
        chosenProvider === 'zarinpal'
          ? 'کد مرچنت زرین‌پال (ZARINPAL_MERCHANT_ID) هنوز روی سرور تنظیم نشده است.'
          : 'کد مرچنت زیبال (ZIBAL_MERCHANT_ID) هنوز روی سرور تنظیم نشده است.',
      );
    }

    const baseUrl = getPublicBaseUrl(req);
    const callbackUrl = `${baseUrl}/api/payments/callback/${chosenProvider}?order=${encodeURIComponent(order.orderCode)}`;
    const initResult = await initiateGatewayPayment({
      provider: chosenProvider,
      orderCode: order.orderCode,
      amountToman: Number(order.amount),
      description: `پرداخت سفارش ${order.orderCode} در پلتفرم اجاره`,
      callbackUrl,
      mobile: user.phone,
    });

    const attached = await attachGatewayAuthority(order.id, initResult.trackingId);
    if (!attached) {
      // The order was settled (or otherwise left the payable states)
      // while the gateway initiation was in flight.
      return jsonError(400, 'این سفارش قبلاً تسویه شده است.');
    }
    return Response.json({
      provider: chosenProvider,
      trackingId: initResult.trackingId,
      redirectUrl: initResult.redirectUrl,
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'INVALID_AMOUNT') {
      return jsonError(400, 'مبلغ سفارش برای اتصال به درگاه نامعتبر است.');
    }
    if (code === 'GATEWAY_NOT_CONFIGURED') {
      return jsonError(503, 'کد مرچنت درگاه روی سرور تنظیم نشده است.');
    }
    if (code === 'GATEWAY_INIT_FAILED' || code === 'GATEWAY_INVALID_REDIRECT') {
      return jsonError(502, 'پاسخ معتبری از درگاه بانکی دریافت نشد؛ لطفاً دوباره تلاش کنید.');
    }
    console.error('Payment initiate error:', error);
    return jsonError(500, 'خطا در اتصال به درگاه پرداخت آنلاین.');
  }
}
