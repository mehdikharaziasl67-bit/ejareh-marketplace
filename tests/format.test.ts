import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LISTING_REGISTRATION_FEES,
  calculateRentalCost,
  formatCompactToman,
  formatDurationFa,
  formatPersianCurrencyInput,
  formatToman,
  getEffectiveMonthlyPrice,
  getEffectiveYearlyPrice,
  getListingRegistrationFee,
  parsePersianNumberInput,
  toPersianDigits,
} from '../src/utils/format.ts';

describe('Persian digit / money formatting', () => {
  test('toPersianDigits converts Latin digits only', () => {
    assert.equal(toPersianDigits(123), '۱۲۳');
    assert.equal(toPersianDigits('a1b2'), 'a۱b۲');
  });

  test('parsePersianNumberInput keeps digits, strips separators and leading zeros', () => {
    assert.equal(parsePersianNumberInput('۱۲۳٬۴۵۶'), '123456');
    assert.equal(parsePersianNumberInput('۰۰۱۲۳'), '123');
    assert.equal(parsePersianNumberInput(''), '');
    assert.equal(parsePersianNumberInput('abc'), '');
  });

  test('formatPersianCurrencyInput groups thousands with Persian separators', () => {
    assert.equal(formatPersianCurrencyInput('650000'), '۶۵۰٬۰۰۰');
    assert.equal(formatPersianCurrencyInput(undefined), '');
  });

  test('formatToman', () => {
    assert.equal(formatToman(35000), '۳۵٬۰۰۰ تومان');
  });

  test('formatCompactToman uses میلیون above 1,000,000', () => {
    assert.equal(formatCompactToman(50000), '۵۰٬۰۰۰ تومان');
    assert.equal(formatCompactToman(2_500_000), '۲.۵ میلیون تومان');
    assert.equal(formatCompactToman(3_000_000), '۳ میلیون تومان');
  });
});

describe('pricing helpers', () => {
  test('effective monthly/yearly price fallbacks', () => {
    assert.equal(getEffectiveMonthlyPrice(100_000, undefined), 3_000_000);
    assert.equal(getEffectiveMonthlyPrice(100_000, 2_500_000), 2_500_000);
    assert.equal(getEffectiveMonthlyPrice(100_000, 0), 3_000_000);
    assert.equal(getEffectiveYearlyPrice(100_000, 2_500_000), 30_000_000);
  });

  test('registration fee tiers', () => {
    assert.equal(getListingRegistrationFee({ categoryId: 'cameras' }), LISTING_REGISTRATION_FEES.item);
    assert.equal(
      getListingRegistrationFee({ categoryId: 'real-estate', title: 'سوئیت کنار دریا' }),
      LISTING_REGISTRATION_FEES.shortStayProperty
    );
    assert.equal(
      getListingRegistrationFee({ categoryId: 'real-estate', title: 'آپارتمان دوخوابه' }),
      LISTING_REGISTRATION_FEES.longTermProperty
    );
    // Specs pricing model wins over keyword heuristics.
    assert.equal(
      getListingRegistrationFee({
        categoryId: 'real-estate',
        title: 'خانه بزرگ',
        specs: [{ label: 'مدل قیمت‌گذاری', value: 'روزانه' }],
      }),
      LISTING_REGISTRATION_FEES.shortStayProperty
    );
  });

  test('formatDurationFa', () => {
    assert.equal(formatDurationFa(1), '۱ روز');
    assert.equal(formatDurationFa(45), '۱ ماه و ۱۵ روز');
    assert.equal(formatDurationFa(30), '۱ ماه (۳۰ روز)');
    assert.equal(formatDurationFa(365), '۱۲ ماه (۳۶۵ روز)');
  });
});

describe('calculateRentalCost', () => {
  test('daily tier for short rentals, zero service fee, deposit added', () => {
    const cost = calculateRentalCost(3, 100_000, undefined, undefined, 50_000);
    assert.equal(cost.appliedTier, 'daily');
    assert.equal(cost.baseRentalFee, 300_000);
    assert.equal(cost.serviceFee, 0);
    assert.equal(cost.totalEstimated, 350_000);
    assert.equal(cost.savings, 0);
  });

  test('days below 1 are clamped to 1', () => {
    const cost = calculateRentalCost(0, 100_000, undefined, undefined, 0);
    assert.equal(cost.days, 1);
    assert.equal(cost.baseRentalFee, 100_000);
  });

  test('weekly tier when cheaper than daily', () => {
    const cost = calculateRentalCost(8, 100_000, 600_000, undefined, 0);
    assert.equal(cost.appliedTier, 'weekly');
    assert.equal(cost.baseRentalFee, 700_000); // 1 week + 1 day
    assert.equal(cost.savings, 100_000);
  });

  test('monthly tier for 30+ days with a monthly price', () => {
    const cost = calculateRentalCost(35, 100_000, undefined, 2_500_000, 0);
    assert.equal(cost.appliedTier, 'monthly');
    assert.equal(cost.baseRentalFee, 3_000_000); // 1 month + 5 days
  });

  test('long-term property is always priced monthly-based', () => {
    const cost = calculateRentalCost(65, 100_000, undefined, 2_700_000, 1_000_000, {
      isLongTermProperty: true,
    });
    assert.equal(cost.appliedTier, 'monthly');
    assert.equal(cost.baseRentalFee, 5_850_000); // 2 months + 5/30 of a month
    assert.equal(cost.savings, 0);
    assert.equal(cost.totalEstimated, 6_850_000);
  });
});
