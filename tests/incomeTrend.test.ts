import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildIncomeTrend, getJalaliYearMonth } from '../src/lib/incomeTrend.ts';

// 2025-05-15 is 1404-02-25 in the Jalali calendar (Ordibehesht).
const NOW = new Date('2025-05-15T12:00:00Z');

describe('getJalaliYearMonth', () => {
  test('maps Gregorian dates to Jalali year/month', () => {
    assert.deepEqual(getJalaliYearMonth(new Date('2025-03-25T12:00:00Z')), { year: 1404, month: 1 });
    assert.deepEqual(getJalaliYearMonth(new Date('2025-05-15T12:00:00Z')), { year: 1404, month: 2 });
    assert.deepEqual(getJalaliYearMonth(new Date('2025-02-10T12:00:00Z')), { year: 1403, month: 11 });
  });
});

describe('buildIncomeTrend', () => {
  test('buckets by Jalali month, zero-fills, and counts old rows only in the total', () => {
    const trend = buildIncomeTrend(
      [
        { at: '2025-03-25T12:00:00Z', amount: 1000 }, // Farvardin 1404
        { at: '2025-05-02T12:00:00Z', amount: 2000 }, // Ordibehesht 1404
        { at: new Date('2025-05-10T12:00:00Z'), amount: 3000 }, // Ordibehesht 1404
        { at: '2023-01-15T12:00:00Z', amount: 777 }, // outside the 12-month window
      ],
      { now: NOW },
    );

    assert.equal(trend.series.length, 12);
    assert.equal(trend.series[0].key, '1403-03');
    assert.equal(trend.series[11].key, '1404-02');
    assert.equal(trend.series[11].label, 'اردیبهشت');
    assert.equal(trend.series.find((b) => b.key === '1403-12')?.label, 'اسفند');
    assert.equal(trend.series.find((b) => b.key === '1404-01')?.label, 'فروردین');

    const farvardin = trend.series.find((b) => b.key === '1404-01');
    assert.equal(farvardin?.amount, 1000);
    assert.equal(farvardin?.requests, 1);

    const ordibehesht = trend.series[11];
    assert.equal(ordibehesht.amount, 5000);
    assert.equal(ordibehesht.requests, 2);

    assert.equal(trend.series[0].amount, 0);
    assert.equal(trend.totalAllTime, 6777);
    assert.equal(trend.thisMonthAmount, 5000);
    assert.equal(trend.previousMonthAmount, 1000);
    assert.equal(trend.growthPercent, 400);
  });

  test('returns zeros and null growth for empty input', () => {
    const trend = buildIncomeTrend([], { now: NOW });
    assert.equal(trend.series.length, 12);
    assert.ok(trend.series.every((b) => b.amount === 0 && b.requests === 0));
    assert.equal(trend.totalAllTime, 0);
    assert.equal(trend.thisMonthAmount, 0);
    assert.equal(trend.previousMonthAmount, 0);
    assert.equal(trend.growthPercent, null);
  });

  test('growth is null when the previous month has no income', () => {
    const trend = buildIncomeTrend([{ at: '2025-05-02T12:00:00Z', amount: 500 }], { now: NOW });
    assert.equal(trend.thisMonthAmount, 500);
    assert.equal(trend.previousMonthAmount, 0);
    assert.equal(trend.growthPercent, null);
  });

  test('ignores invalid rows (bad date, non-positive or NaN amount)', () => {
    const trend = buildIncomeTrend(
      [
        { at: 'not-a-date', amount: 100 },
        { at: '2025-05-02T12:00:00Z', amount: Number.NaN },
        { at: '2025-05-02T12:00:00Z', amount: -50 },
        { at: '2025-05-02T12:00:00Z', amount: 0 },
      ],
      { now: NOW },
    );
    assert.equal(trend.totalAllTime, 0);
    assert.ok(trend.series.every((b) => b.amount === 0 && b.requests === 0));
  });

  test('respects a custom window size', () => {
    const trend = buildIncomeTrend([], { months: 3, now: NOW });
    assert.deepEqual(
      trend.series.map((b) => b.key),
      ['1403-12', '1404-01', '1404-02'],
    );
    assert.equal(trend.months, 3);
  });
});
