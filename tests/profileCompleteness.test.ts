import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getMissingProfileFields,
  isHandoverProfileComplete,
} from '../src/lib/profileCompleteness.ts';

const complete = {
  fullName: 'علی رضایی',
  phone: '09123456789',
  nationalCode: '0499370899',
  bankCardLast4: '1234',
};

describe('handover profile completeness', () => {
  test('complete profile passes', () => {
    assert.equal(isHandoverProfileComplete(complete), true);
    assert.deepEqual(getMissingProfileFields(complete), []);
  });

  test('auto-generated placeholder name is not a real name', () => {
    const p = { ...complete, fullName: 'کاربر 1234' };
    assert.deepEqual(getMissingProfileFields(p), ['نام و نام خانوادگی']);
    assert.equal(isHandoverProfileComplete({ ...complete, fullName: 'کاربر اجاره' }), false);
  });

  test('missing mobile, invalid national code and missing card digits are reported', () => {
    const missing = getMissingProfileFields({
      fullName: 'علی رضایی',
      phone: null,
      nationalCode: '1111111111',
      bankCardLast4: null,
    });
    assert.deepEqual(missing, ['شماره موبایل', 'کد ملی ۱۰ رقمی', '۴ رقم آخر کارت بانکی']);
  });

  test('card digits must be exactly 4 digits', () => {
    assert.equal(isHandoverProfileComplete({ ...complete, bankCardLast4: '12' }), false);
    assert.equal(isHandoverProfileComplete({ ...complete, bankCardLast4: '12a4' }), false);
  });
});
