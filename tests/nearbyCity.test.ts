import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getCityNamesWithin } from '../src/lib/searchCity.ts';

describe('nearby city scope', () => {
  test('city itself is always included', () => {
    assert.ok(getCityNamesWithin('تهران').includes('تهران'));
  });

  test('close neighbour (Karaj, ~40 km from Tehran) is included', () => {
    assert.ok(getCityNamesWithin('تهران').includes('کرج'));
  });

  test('distant city (Mashhad) is excluded', () => {
    assert.equal(getCityNamesWithin('تهران').includes('مشهد'), false);
  });

  test('unknown city returns only itself', () => {
    assert.deepEqual(getCityNamesWithin('شهر ناشناخته'), ['شهر ناشناخته']);
  });
});
