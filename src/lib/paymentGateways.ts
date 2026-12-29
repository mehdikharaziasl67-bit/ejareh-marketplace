export type PaymentGatewayProvider = 'zarinpal' | 'zibal';

const ALLOWED_REDIRECT_HOSTS: Record<PaymentGatewayProvider, Set<string>> = {
  zarinpal: new Set(['payment.zarinpal.com', 'sandbox.zarinpal.com', 'www.zarinpal.com']),
  zibal: new Set(['gateway.zibal.ir']),
};

export function getConfiguredGateways(): { zarinpal: boolean; zibal: boolean } {
  return {
    zarinpal: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim()),
    zibal: Boolean(process.env.ZIBAL_MERCHANT_ID?.trim()),
  };
}

function isAllowedRedirectUrl(provider: PaymentGatewayProvider, rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_REDIRECT_HOSTS[provider].has(parsed.hostname);
  } catch {
    return false;
  }
}

export async function initiateGatewayPayment(input: {
  provider: PaymentGatewayProvider;
  orderCode: string;
  amountToman: number;
  description: string;
  callbackUrl: string;
  mobile?: string | null;
}): Promise<{ trackingId: string; redirectUrl: string }> {
  const amountRials = Math.round(input.amountToman) * 10;
  if (!Number.isFinite(amountRials) || amountRials < 1000) {
    throw new Error('INVALID_AMOUNT');
  }

  if (input.provider === 'zarinpal') {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID?.trim();
    if (!merchantId) throw new Error('GATEWAY_NOT_CONFIGURED');
    const isSandbox = process.env.ZARINPAL_SANDBOX === 'true';
    const apiHost = isSandbox ? 'sandbox.zarinpal.com' : 'api.zarinpal.com';
    const payHost = isSandbox ? 'sandbox.zarinpal.com' : 'payment.zarinpal.com';

    const response = await fetch(`https://${apiHost}/pg/v4/payment/request.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountRials,
        currency: 'IRR',
        callback_url: input.callbackUrl,
        description: input.description.slice(0, 200),
        metadata: {
          order_id: input.orderCode,
          ...(input.mobile ? { mobile: input.mobile } : {}),
        },
      }),
    });

    const payload = (await response.json().catch(() => null)) as {
      data?: { code?: number; authority?: string; message?: string };
      errors?: { code?: number; message?: string } | unknown[];
    } | null;

    if (!response.ok || payload?.data?.code !== 100 || !payload?.data?.authority) {
      throw new Error('GATEWAY_INIT_FAILED');
    }

    const authority = String(payload.data.authority);
    const redirectUrl = `https://${payHost}/pg/StartPay/${encodeURIComponent(authority)}`;
    if (!isAllowedRedirectUrl('zarinpal', redirectUrl)) {
      throw new Error('GATEWAY_INVALID_REDIRECT');
    }
    return { trackingId: authority, redirectUrl };
  }

  // Zibal v1
  const merchant = process.env.ZIBAL_MERCHANT_ID?.trim();
  if (!merchant) throw new Error('GATEWAY_NOT_CONFIGURED');

  const response = await fetch('https://gateway.zibal.ir/v1/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      merchant,
      amount: amountRials,
      callbackUrl: input.callbackUrl,
      description: input.description.slice(0, 200),
      orderId: input.orderCode,
      ...(input.mobile ? { mobile: input.mobile } : {}),
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    result?: number;
    trackId?: number | string;
    message?: string;
  } | null;

  if (!response.ok || payload?.result !== 100 || !payload?.trackId) {
    throw new Error('GATEWAY_INIT_FAILED');
  }

  const trackId = String(payload.trackId);
  const redirectUrl = `https://gateway.zibal.ir/start/${encodeURIComponent(trackId)}`;
  if (!isAllowedRedirectUrl('zibal', redirectUrl)) {
    throw new Error('GATEWAY_INVALID_REDIRECT');
  }
  return { trackingId: trackId, redirectUrl };
}

export async function verifyGatewayPayment(input: {
  provider: PaymentGatewayProvider;
  trackingId: string;
  amountToman: number;
}): Promise<{ verified: boolean; refId: string; code: number }> {
  const amountRials = Math.round(input.amountToman) * 10;

  if (input.provider === 'zarinpal') {
    const merchantId = process.env.ZARINPAL_MERCHANT_ID?.trim();
    if (!merchantId) throw new Error('GATEWAY_NOT_CONFIGURED');
    const isSandbox = process.env.ZARINPAL_SANDBOX === 'true';
    const apiHost = isSandbox ? 'sandbox.zarinpal.com' : 'api.zarinpal.com';

    const response = await fetch(`https://${apiHost}/pg/v4/payment/verify.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        merchant_id: merchantId,
        amount: amountRials,
        authority: input.trackingId,
      }),
    });

    const payload = (await response.json().catch(() => null)) as {
      data?: { code?: number; ref_id?: number | string; amount?: number | string };
    } | null;
    const code = Number(payload?.data?.code ?? 0);
    // Defense in depth (mirrors the strict Zibal check): when the gateway
    // echoes the verified amount, it must match this order exactly. Code
    // 101 ("already verified") is only accepted with a matching amount.
    const gatewayAmount = payload?.data?.amount;
    const amountOk =
      gatewayAmount === undefined || gatewayAmount === null || Number(gatewayAmount) === amountRials;
    const verified = response.ok && (code === 100 || code === 101) && amountOk;
    return {
      verified,
      refId: payload?.data?.ref_id ? String(payload.data.ref_id) : input.trackingId,
      code,
    };
  }

  // Zibal v1 verify
  const merchant = process.env.ZIBAL_MERCHANT_ID?.trim();
  if (!merchant) throw new Error('GATEWAY_NOT_CONFIGURED');
  const numericTrackId = Number(input.trackingId);
  if (!Number.isInteger(numericTrackId) || numericTrackId <= 0) {
    return { verified: false, refId: '', code: 0 };
  }

  const response = await fetch('https://gateway.zibal.ir/v1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      merchant,
      trackId: numericTrackId,
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    result?: number;
    amount?: number;
    refNumber?: number | string;
  } | null;
  const code = Number(payload?.result ?? 0);
  // The paid amount must come back from the gateway and match the order
  // exactly. A missing amount field must never pass verification: the
  // trackId alone only proves *some* payment happened, not that this
  // order was paid in full (cross-order replay risk).
  const amountOk = payload?.amount !== undefined && Number(payload.amount) === amountRials;
  const verified = response.ok && (code === 100 || code === 201) && amountOk;
  return {
    verified,
    refId: payload?.refNumber ? String(payload.refNumber) : input.trackingId,
    code,
  };
}
