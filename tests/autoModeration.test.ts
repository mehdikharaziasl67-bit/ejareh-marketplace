import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateListingModeration,
  parseCustomBannedKeywords,
} from '../src/lib/autoModeration.ts';

const CLEAN = {
  title: 'دوربین کانن ای‌او‌اس',
  description: 'توضیح کامل و دقیق درباره کالای مورد نظر برای اجاره به همراه لوازم جانبی',
  priceDaily: 500_000,
  deposit: 1_000_000,
  imagesCount: 2,
  rules: [],
};

describe('evaluateListingModeration', () => {
  test('clean listing: low risk, auto-approve eligible', () => {
    const result = evaluateListingModeration(CLEAN);
    assert.equal(result.riskLevel, 'low');
    assert.equal(result.score, 0);
    assert.equal(result.blockedByKeywords, false);
    assert.equal(result.eligibleForAutoApprove, true);
    assert.deepEqual(result.matchedKeywords, []);
  });

  test('default banned keyword blocks publication', () => {
    const result = evaluateListingModeration({ ...CLEAN, title: 'فروش اسلحه شکاری' });
    assert.equal(result.blockedByKeywords, true);
    assert.equal(result.riskLevel, 'high');
    assert.ok(result.score >= 70);
    assert.equal(result.eligibleForAutoApprove, false);
    assert.ok(result.matchedKeywords.includes('اسلحه'));
  });

  test('admin custom banned keywords also block', () => {
    const result = evaluateListingModeration(
      { ...CLEAN, description: 'این یک کالای ممنوعه ویژه است با توضیحات کامل و دقیق' },
      'کالای ممنوعه'
    );
    assert.equal(result.blockedByKeywords, true);
    assert.ok(result.matchedKeywords.includes('کالای ممنوعه'));
  });

  test('16-digit bank card number in text is flagged (medium risk alone)', () => {
    const result = evaluateListingModeration({
      ...CLEAN,
      description: 'برای پرداخت به کارت 6037 9911 2233 4455 واریز کنید با توضیحات کامل',
    });
    assert.equal(result.riskLevel, 'medium');
    assert.ok(result.flags.some((f) => f.includes('شماره کارت بانکی')));
    assert.equal(result.eligibleForAutoApprove, false);
  });

  test('embedded phone number is flagged', () => {
    const result = evaluateListingModeration({
      ...CLEAN,
      description: 'برای هماهنگی مستقیم تماس بگیرید: 09123456789 با توضیحات کامل',
    });
    assert.ok(result.flags.some((f) => f.includes('شماره تماس')));
    assert.ok(result.score >= 20);
  });

  test('external links are flagged', () => {
    const result = evaluateListingModeration({
      ...CLEAN,
      description: 'عکس‌های بیشتر در https://example.com/album با توضیحات کامل و دقیق',
    });
    assert.ok(result.flags.some((f) => f.includes('لینک خارجی')));
  });

  test('short description + no images accumulate to medium risk', () => {
    const result = evaluateListingModeration({
      ...CLEAN,
      description: 'کوتاه',
      imagesCount: 0,
    });
    assert.equal(result.score, 30);
    assert.equal(result.riskLevel, 'medium');
    assert.equal(result.eligibleForAutoApprove, false);
  });

  test('unrealistically low daily price is flagged', () => {
    const result = evaluateListingModeration({ ...CLEAN, priceDaily: 5_000 });
    assert.ok(result.flags.some((f) => f.includes('غیرواقعی')));
  });
});

describe('parseCustomBannedKeywords', () => {
  test('splits on latin/persian separators and normalizes', () => {
    const parsed = parseCustomBannedKeywords('مورد خاص, چیز دیگر؛سوم\nچهارم');
    assert.deepEqual(parsed, ['مورد خاص', 'چیز دیگر', 'سوم', 'چهارم']);
  });

  test('empty input yields empty list; short tokens filtered', () => {
    assert.deepEqual(parseCustomBannedKeywords(''), []);
    assert.deepEqual(parseCustomBannedKeywords(null), []);
    assert.deepEqual(parseCustomBannedKeywords('ا, اب'), ['اب']);
  });
});
