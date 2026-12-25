import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidIranianNationalCode, normalizeDigits } from '../src/utils/nationalCode.ts';

// 0499370899: sum(i*(10-i)) = 266, 266 % 11 = 2 -> check digit must be 9.
const VALID = '0499370899';

describe('isValidIranianNationalCode', () => {
  test('accepts a code with a correct check digit', () => {
    assert.equal(isValidIranianNationalCode(VALID), true);
  });

  test('accepts Persian digits', () => {
    assert.equal(isValidIranianNationalCode('۰۴۹۹۳۷۰۸۹۹'), true);
  });

  test('rejects a wrong check digit', () => {
    assert.equal(isValidIranianNationalCode('0499370898'), false);
  });

  test('rejects repeated-digit codes', () => {
    assert.equal(isValidIranianNationalCode('1111111111'), false);
    assert.equal(isValidIranianNationalCode('0000000000'), false);
  });

  test('rejects wrong lengths and empty input', () => {
    assert.equal(isValidIranianNationalCode('049937089'), false); // 9 digits
    assert.equal(isValidIranianNationalCode('04993708991'), false); // 11 digits
    assert.equal(isValidIranianNationalCode(''), false);
    assert.equal(isValidIranianNationalCode('abcdefghij'), false);
  });
});

describe('normalizeDigits', () => {
  test('converts Persian and Arabic digits, strips separators', () => {
    assert.equal(normalizeDigits('۰۹۱۲-۳۴۵'), '0912345');
    assert.equal(normalizeDigits('٠٩١٢'), '0912');
    assert.equal(normalizeDigits('09 12 34'), '091234');
  });

  test('returns empty string when there are no digits', () => {
    assert.equal(normalizeDigits(''), '');
    assert.equal(normalizeDigits('abc-()'), '');
  });
});
