import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CARD_TRACKING_ATTEMPTS,
  normalizeCardLast4,
  normalizeTrackingCode,
  validateCardTransferSubmission,
} from '../src/lib/paymentVerification.ts';

const VALID_INPUT = {
  trackingRef: '4829103756',
  payerCardLast4: '6037',
  payerName: 'علی رضایی',
};

describe('normalizers', () => {
  test('normalizeTrackingCode converts digits and strips separators', () => {
    assert.equal(normalizeTrackingCode('۱۲۳۴-۵۶۷ ۸۹'), '123456789');
    assert.equal(normalizeTrackingCode(' 6037_9911 '), '60379911');
  });

  test('normalizeCardLast4 keeps the first 4 digits', () => {
    assert.equal(normalizeCardLast4('6037-9912'), '6037');
    assert.equal(normalizeCardLast4('۶۰۳۷۹۹'), '6037');
    assert.equal(normalizeCardLast4('12'), '12');
  });
});

describe('validateCardTransferSubmission', () => {
  test('accepts a well-formed submission', () => {
    const result = validateCardTransferSubmission(VALID_INPUT);
    assert.equal(result.valid, true);
    if (result.valid) {
      assert.equal(result.trackingRef, '4829103756');
      assert.equal(result.payerCardLast4, '6037');
      assert.equal(result.receiptImageUrl, null);
    }
  });

  test('accepts Persian-digit tracking codes (normalized to ASCII)', () => {
    const result = validateCardTransferSubmission({
      ...VALID_INPUT,
      trackingRef: '۴۸۲۹۱۰۳۷۵۶',
    });
    assert.equal(result.valid, true);
    if (result.valid) assert.equal(result.trackingRef, '4829103756');
  });

  test('rejects too-short tracking codes', () => {
    const result = validateCardTransferSubmission({ ...VALID_INPUT, trackingRef: '12345' });
    assert.equal(result.valid, false);
  });

  test('rejects sequential and repeating tracking patterns', () => {
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, trackingRef: '123456' }).valid,
      false
    );
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, trackingRef: '11111111' }).valid,
      false
    );
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, trackingRef: '12121212' }).valid,
      false
    );
  });

  test('rejects invalid card last4', () => {
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, payerCardLast4: '603' }).valid,
      false
    );
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, payerCardLast4: '0000' }).valid,
      false
    );
  });

  test('rejects incomplete payer names', () => {
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, payerName: 'اب' }).valid,
      false
    );
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, payerName: '   ' }).valid,
      false
    );
  });

  test('receipt image must be a small image data URL', () => {
    const good = validateCardTransferSubmission({
      ...VALID_INPUT,
      receiptImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    assert.equal(good.valid, true);

    const bad = validateCardTransferSubmission({
      ...VALID_INPUT,
      receiptImageUrl: 'https://example.com/receipt.jpg',
    });
    assert.equal(bad.valid, false);

    const huge = validateCardTransferSubmission({
      ...VALID_INPUT,
      receiptImageUrl: 'data:image/jpeg;base64,' + 'A'.repeat(600_000),
    });
    assert.equal(huge.valid, false);
  });

  test('max tracking attempts constant', () => {
    assert.equal(MAX_CARD_TRACKING_ATTEMPTS, 3);
  });
});
