import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  addJalaliMonths,
  diffDays,
  doRentalDateRangesOverlap,
  formatJalaliFull,
  formatJalaliNumeric,
  formatJalaliShort,
  getJalaliMonthLength,
  getJalaliParts,
  isBeforeDay,
  isJalaliLeapYear,
  isSameDay,
  jalaliToDate,
  parseJalaliLabel,
} from '../src/utils/jalali.ts';

describe('Jalali leap years and month lengths', () => {
  test('known leap years (1399, 1403, 1408) and common years', () => {
    assert.equal(isJalaliLeapYear(1399), true);
    assert.equal(isJalaliLeapYear(1403), true);
    assert.equal(isJalaliLeapYear(1408), true);
    assert.equal(isJalaliLeapYear(1404), false);
    assert.equal(isJalaliLeapYear(1405), false);
  });

  test('month lengths: 31 / 30 / Esfand depends on leap year', () => {
    assert.equal(getJalaliMonthLength(1405, 1), 31);
    assert.equal(getJalaliMonthLength(1405, 6), 31);
    assert.equal(getJalaliMonthLength(1405, 7), 30);
    assert.equal(getJalaliMonthLength(1405, 11), 30);
    assert.equal(getJalaliMonthLength(1403, 12), 30); // leap Esfand
    assert.equal(getJalaliMonthLength(1405, 12), 29); // common Esfand
  });
});

describe('Gregorian <-> Jalali conversion', () => {
  test('Nowruz 1405 = 2026-03-21 (Saturday)', () => {
    const parts = getJalaliParts(new Date(2026, 2, 21));
    assert.deepEqual(parts, { jy: 1405, jm: 1, jd: 1, weekdayIndex: 0 });
  });

  test('round-trip جلالی -> میلادی -> جلالی', () => {
    for (const [jy, jm, jd] of [
      [1405, 10, 15],
      [1403, 12, 30],
      [1400, 6, 31],
      [1399, 12, 29],
    ] as const) {
      const date = jalaliToDate(jy, jm, jd);
      const parts = getJalaliParts(date);
      assert.equal(parts.jy, jy);
      assert.equal(parts.jm, jm);
      assert.equal(parts.jd, jd);
    }
  });

  test('addDays / diffDays are consistent (incl. negative)', () => {
    const base = jalaliToDate(1405, 10, 10);
    assert.equal(diffDays(base, addDays(base, 10)), 10);
    assert.equal(diffDays(addDays(base, 3), base), -3);
    assert.equal(diffDays(base, base), 0);
  });

  test('addJalaliMonths wraps across years', () => {
    assert.deepEqual(addJalaliMonths(1405, 11, 3), { jy: 1406, jm: 2 });
    assert.deepEqual(addJalaliMonths(1405, 1, -1), { jy: 1404, jm: 12 });
    assert.deepEqual(addJalaliMonths(1405, 5, 0), { jy: 1405, jm: 5 });
  });

  test('isSameDay / isBeforeDay', () => {
    const a = new Date(2026, 0, 5, 15, 30);
    const b = new Date(2026, 0, 5, 1, 0);
    const c = addDays(a, 1);
    assert.equal(isSameDay(a, b), true);
    assert.equal(isBeforeDay(a, c), true);
    assert.equal(isBeforeDay(c, a), false);
    assert.equal(isBeforeDay(a, b), false);
  });
});

describe('Jalali formatting', () => {
  test('full / short / numeric formats use Persian digits', () => {
    const date = jalaliToDate(1405, 10, 5);
    assert.equal(formatJalaliFull(date), '۵ دی ۱۴۰۵');
    assert.equal(formatJalaliShort(date), '۵ دی');
    assert.equal(formatJalaliNumeric(date), '۱۴۰۵/۱۰/۰۵');
  });
});

describe('parseJalaliLabel', () => {
  test('parses full label with Persian digits and year', () => {
    const date = parseJalaliLabel('۵ دی ۱۴۰۵');
    assert.ok(date);
    const parts = getJalaliParts(date);
    assert.equal(parts.jy, 1405);
    assert.equal(parts.jm, 10);
    assert.equal(parts.jd, 5);
  });

  test('missing year defaults to the current Jalali year', () => {
    const date = parseJalaliLabel('۱۵ فروردین');
    assert.ok(date);
    const parts = getJalaliParts(date);
    assert.equal(parts.jy, getJalaliParts(new Date()).jy);
    assert.equal(parts.jm, 1);
    assert.equal(parts.jd, 15);
  });

  test('day is clamped to the month length (31 Mehr -> 30)', () => {
    const date = parseJalaliLabel('۳۱ مهر ۱۴۰۵');
    assert.ok(date);
    const parts = getJalaliParts(date);
    assert.equal(parts.jm, 7);
    assert.equal(parts.jd, 30);
  });

  test('invalid labels return null', () => {
    assert.equal(parseJalaliLabel(''), null);
    assert.equal(parseJalaliLabel('۳۲ دی ۱۴۰۵'), null);
    assert.equal(parseJalaliLabel('۵ ناماه ۱۴۰۵'), null);
    assert.equal(parseJalaliLabel('دی'), null);
  });

  test('format -> parse round-trip', () => {
    const date = jalaliToDate(1405, 2, 20);
    const parsed = parseJalaliLabel(formatJalaliFull(date));
    assert.ok(parsed);
    assert.equal(isSameDay(parsed, date), true);
  });
});

describe('doRentalDateRangesOverlap ([start, end) semantics)', () => {
  test('adjacent ranges do not overlap', () => {
    assert.equal(
      doRentalDateRangesOverlap('۱ دی ۱۴۰۵', '۵ دی ۱۴۰۵', '۵ دی ۱۴۰۵', '۱۰ دی ۱۴۰۵'),
      false
    );
  });

  test('partial overlap and identical ranges overlap', () => {
    assert.equal(
      doRentalDateRangesOverlap('۱ دی ۱۴۰۵', '۶ دی ۱۴۰۵', '۵ دی ۱۴۰۵', '۱۰ دی ۱۴۰۵'),
      true
    );
    assert.equal(
      doRentalDateRangesOverlap('۱ دی ۱۴۰۵', '۵ دی ۱۴۰۵', '۱ دی ۱۴۰۵', '۵ دی ۱۴۰۵'),
      true
    );
  });

  test('disjoint ranges do not overlap', () => {
    assert.equal(
      doRentalDateRangesOverlap('۱ دی ۱۴۰۵', '۳ دی ۱۴۰۵', '۱۰ دی ۱۴۰۵', '۱۲ دی ۱۴۰۵'),
      false
    );
  });

  test('unparseable labels fall back to exact string equality', () => {
    assert.equal(doRentalDateRangesOverlap('x', 'y', 'x', 'y'), true);
    assert.equal(doRentalDateRangesOverlap('x', 'y', 'x', 'z'), false);
  });
});
