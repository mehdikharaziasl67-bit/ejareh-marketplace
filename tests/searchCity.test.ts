import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_CITIES_LABEL, resolveDefaultSearchCity } from '../src/lib/searchCity.ts';

describe('default search city', () => {
  test('last chosen search city wins over profile city', () => {
    assert.equal(
      resolveDefaultSearchCity({ lastSearchCity: 'مشهد', city: 'تهران' }),
      'مشهد'
    );
  });

  test('"all cities" as last choice is respected (not replaced by profile city)', () => {
    assert.equal(
      resolveDefaultSearchCity({ lastSearchCity: ALL_CITIES_LABEL, city: 'تهران' }),
      ALL_CITIES_LABEL
    );
  });

  test('first login falls back to profile city', () => {
    assert.equal(resolveDefaultSearchCity({ lastSearchCity: null, city: 'اصفهان' }), 'اصفهان');
  });

  test('unknown city values fall back to all cities', () => {
    assert.equal(resolveDefaultSearchCity({ lastSearchCity: 'شهر نامعتبر', city: 'بی‌نام' }), ALL_CITIES_LABEL);
    assert.equal(resolveDefaultSearchCity({}), ALL_CITIES_LABEL);
  });
});
