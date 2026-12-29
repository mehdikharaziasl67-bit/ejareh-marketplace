import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CITIES_LABEL,
  formatCityList,
  parseCityList,
  resolveDefaultSearchCities,
  splitCityList,
} from '../src/lib/searchCity.ts';

describe('city list parsing', () => {
  test('splitCityList: comma list, "all" and empty', () => {
    assert.deepEqual(splitCityList('مشهد,دهدشت'), ['مشهد', 'دهدشت']);
    assert.deepEqual(splitCityList(ALL_CITIES_LABEL), []);
    assert.deepEqual(splitCityList(''), []);
    assert.deepEqual(splitCityList(null), []);
  });

  test('parseCityList keeps only known cities, in canonical order, unique', () => {
    assert.deepEqual(parseCityList('مشهد,ناشناخته,مشهد'), ['مشهد']);
  });

  test('formatCityList: empty selection means all cities', () => {
    assert.equal(formatCityList([]), ALL_CITIES_LABEL);
    assert.equal(formatCityList(['مشهد', 'کرج']), 'مشهد,کرج');
  });
});

describe('default search cities', () => {
  test('saved multi-city selection wins over profile city', () => {
    assert.deepEqual(
      resolveDefaultSearchCities({ lastSearchCity: 'مشهد,کرج', city: 'تهران' }),
      ['کرج', 'مشهد']
    );
  });

  test('saved "all cities" is respected (not replaced by profile city)', () => {
    assert.deepEqual(
      resolveDefaultSearchCities({ lastSearchCity: ALL_CITIES_LABEL, city: 'تهران' }),
      []
    );
  });

  test('first login falls back to profile city', () => {
    assert.deepEqual(resolveDefaultSearchCities({ lastSearchCity: null, city: 'اصفهان' }), ['اصفهان']);
  });

  test('unknown values fall back to all cities', () => {
    assert.deepEqual(resolveDefaultSearchCities({ lastSearchCity: 'شهر نامعتبر', city: 'بی‌نام' }), []);
    assert.deepEqual(resolveDefaultSearchCities({}), []);
  });
});
