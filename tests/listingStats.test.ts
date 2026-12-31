import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  buildAnonViewerKey,
  buildDailySeries,
  buildUserViewerKey,
  computeConversionRate,
  getLastNDayKeys,
  getUtcDayKey,
} from '../src/lib/listingStats.ts';

describe('listingStats helpers', () => {
  test('getUtcDayKey formats an ISO day key', () => {
    assert.equal(getUtcDayKey(new Date('2026-12-28T19:48:12.334Z')), '2026-12-28');
  });

  test('getLastNDayKeys returns ascending inclusive day keys', () => {
    const keys = getLastNDayKeys(7, new Date('2026-12-28T12:00:00Z'));
    assert.deepEqual(keys, [
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
    ]);
    // Year boundary
    assert.deepEqual(getLastNDayKeys(3, new Date('2027-01-01T00:30:00Z')), [
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });

  test('buildDailySeries fills missing days with zero and clamps negatives', () => {
    const counts = new Map<string, number>([
      ['2026-12-27', 4],
      ['2026-12-28', -2],
    ]);
    const series = buildDailySeries(counts, 3, new Date('2026-12-28T12:00:00Z'));
    assert.deepEqual(series, [
      { date: '2026-12-26', count: 0 },
      { date: '2026-12-27', count: 4 },
      { date: '2026-12-28', count: 0 },
    ]);
  });

  test('viewer keys are stable and namespaced', () => {
    assert.equal(buildUserViewerKey(42), 'u:42');
    const a1 = buildAnonViewerKey('192.168.1.5', 'Mozilla/5.0');
    const a2 = buildAnonViewerKey('192.168.1.5', 'Mozilla/5.0');
    const b = buildAnonViewerKey('10.0.0.9', 'Mozilla/5.0');
    assert.equal(a1, a2);
    assert.notEqual(a1, b);
    assert.match(a1, /^a:[0-9a-f]{32}$/);
    // Raw IP never appears in the stored key
    assert.equal(a1.includes('192.168'), false);
  });

  test('computeConversionRate handles zero views and rounds to 1 decimal', () => {
    assert.equal(computeConversionRate(3, 0), 0);
    assert.equal(computeConversionRate(0, 100), 0);
    assert.equal(computeConversionRate(1, 3), 33.3);
    assert.equal(computeConversionRate(5, 200), 2.5);
    assert.equal(computeConversionRate(-4, -10), 0);
  });
});
