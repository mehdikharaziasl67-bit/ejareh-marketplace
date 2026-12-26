import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CARD_TRACKING_ATTEMPTS,
  normalizeCardLast4,
  normalizeTrackingCode,
  validateCardTransferSubmission,
  validatePayerCardLast4,
  validatePayerName,
  validateTrackingRef,
} from '../src/lib/paymentVerification.ts';

const VALID_RECEIPT = 'data:image/png;base64,iVBORw0KGgo=';

const VALID_INPUT = {
  trackingRef: '4829103756',
  payerCardLast4: '6037',
  payerName: 'علی رضایی',
  receiptImageUrl: VALID_RECEIPT,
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
      assert.equal(result.receiptImageUrl, VALID_RECEIPT);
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

  test('rejects sequential, repeating, and fake tracking patterns (incl. 545454)', () => {
    for (const fake of ['123456', '11111111', '12121212', '545454', '123123', '90000012']) {
      assert.ok(validateTrackingRef(fake), `Expected trackingRef "${fake}" to fail`);
      assert.equal(
        validateCardTransferSubmission({ ...VALID_INPUT, trackingRef: fake }).valid,
        false
      );
    }
  });

  test('rejects repeated/sequential/fake card last4 (incl. 5454)', () => {
    for (const fake of ['603', '0000', '1111', '5454', '1212', '1234', '4321']) {
      assert.ok(validatePayerCardLast4(fake), `Expected last4 "${fake}" to fail`);
      assert.equal(
        validateCardTransferSubmission({ ...VALID_INPUT, payerCardLast4: fake }).valid,
        false
      );
    }
  });

  test('rejects gibberish, single-word, repeated-letter, and dummy payer names (incl. یییییییب)', () => {
    for (const fake of [
      'اب',
      '   ',
      'علی',
      'یییییییب',
      'سسسسس محمدی',
      'تست تستی',
      'فیک جعلی',
      'علی 123',
      'test user',
      'asdf qwer',
    ]) {
      assert.ok(validatePayerName(fake), `Expected payerName "${fake}" to fail`);
      assert.equal(
        validateCardTransferSubmission({ ...VALID_INPUT, payerName: fake }).valid,
        false
      );
    }
  });

  test('requires a valid small receipt image data URL', () => {
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, receiptImageUrl: null }).valid,
      false
    );
    assert.equal(
      validateCardTransferSubmission({ ...VALID_INPUT, receiptImageUrl: '' }).valid,
      false
    );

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
