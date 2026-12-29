import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { verifyGatewayPayment } from '../src/lib/paymentGateways.ts';

const originalFetch = globalThis.fetch;
const originalZibal = process.env['ZIBAL_MERCHANT_ID'];
const originalZarinpal = process.env['ZARINPAL_MERCHANT_ID'];

function stubFetch(payload: unknown): void {
  globalThis.fetch = (async () =>
    ({
      ok: true,
      json: async () => payload,
    }) as Response) as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalZibal === undefined) delete process.env['ZIBAL_MERCHANT_ID'];
  else process.env['ZIBAL_MERCHANT_ID'] = originalZibal;
  if (originalZarinpal === undefined) delete process.env['ZARINPAL_MERCHANT_ID'];
  else process.env['ZARINPAL_MERCHANT_ID'] = originalZarinpal;
});

describe('verifyGatewayPayment (Zibal amount binding)', () => {
  it('rejects verification when the gateway returns no amount', async () => {
    process.env['ZIBAL_MERCHANT_ID'] = 'test-merchant';
    stubFetch({ result: 100, refNumber: 'REF-1' });
    const result = await verifyGatewayPayment({
      provider: 'zibal',
      trackingId: '12345',
      amountToman: 50000,
    });
    assert.equal(result.verified, false);
  });

  it('rejects verification when the paid amount differs from the order amount', async () => {
    process.env['ZIBAL_MERCHANT_ID'] = 'test-merchant';
    // Order is 50,000 Toman -> 500,000 Rials; gateway reports only 100,000 Rials.
    stubFetch({ result: 100, amount: 100_000, refNumber: 'REF-2' });
    const result = await verifyGatewayPayment({
      provider: 'zibal',
      trackingId: '12345',
      amountToman: 50000,
    });
    assert.equal(result.verified, false);
  });

  it('accepts verification when result and amount both match', async () => {
    process.env['ZIBAL_MERCHANT_ID'] = 'test-merchant';
    stubFetch({ result: 100, amount: 500_000, refNumber: 'REF-3' });
    const result = await verifyGatewayPayment({
      provider: 'zibal',
      trackingId: '12345',
      amountToman: 50000,
    });
    assert.equal(result.verified, true);
    assert.equal(result.refId, 'REF-3');
  });
});

describe('verifyGatewayPayment (Zarinpal)', () => {
  it('treats code 101 (already verified) as verified', async () => {
    process.env['ZARINPAL_MERCHANT_ID'] = 'test-merchant';
    stubFetch({ data: { code: 101, ref_id: 999 } });
    const result = await verifyGatewayPayment({
      provider: 'zarinpal',
      trackingId: 'authority-xyz',
      amountToman: 50000,
    });
    assert.equal(result.verified, true);
    assert.equal(result.refId, '999');
  });
});
