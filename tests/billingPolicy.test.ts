import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  DEFAULT_PELLE_DAYS,
  FREE_LISTING_WINDOW_DAYS,
  FREE_PELLE_WINDOW_DAYS,
  MAX_PELLE_DAYS,
  computeCappedPromotionEnd,
  getFreeListingEndsAt,
  getFreePelleEndsAt,
  getRemainingListingFreeCount,
  getRemainingPromotionFreeCount,
  isFreePelleEligible,
  isListingEligibleForActivePromotion,
  isWithinFirstMonth,
  isWithinFirstYear,
} from '../src/lib/billingPolicy.ts';

const DAY_MS = 86_400_000;

describe('billingPolicy', () => {
  const signup = new Date('2026-01-01T00:00:00Z');

  test('window constants are 30 days (first month) and 365 days (first year)', () => {
    assert.equal(FREE_LISTING_WINDOW_DAYS, 30);
    assert.equal(FREE_PELLE_WINDOW_DAYS, 365);
    assert.equal(DEFAULT_PELLE_DAYS, 5);
    assert.equal(MAX_PELLE_DAYS, 5);
  });

  test('first-month free listing is active during first 30 days only', () => {
    assert.equal(isWithinFirstMonth(signup, new Date(signup.getTime())), true);
    assert.equal(isWithinFirstMonth(signup, new Date(signup.getTime() + 29 * DAY_MS)), true);
    assert.equal(
      isWithinFirstMonth(signup, new Date(signup.getTime() + 30 * DAY_MS - 1)),
      true
    );
    assert.equal(isWithinFirstMonth(signup, new Date(signup.getTime() + 30 * DAY_MS)), false);
    assert.equal(isWithinFirstMonth(signup, new Date(signup.getTime() + 90 * DAY_MS)), false);
  });

  test('first-year free pelle window is active during first 365 days only', () => {
    assert.equal(isWithinFirstYear(signup, new Date(signup.getTime())), true);
    assert.equal(isWithinFirstYear(signup, new Date(signup.getTime() + 364 * DAY_MS)), true);
    assert.equal(
      isWithinFirstYear(signup, new Date(signup.getTime() + 365 * DAY_MS - 1)),
      true
    );
    assert.equal(isWithinFirstYear(signup, new Date(signup.getTime() + 365 * DAY_MS)), false);
  });

  test('isFreePelleEligible enforces both first-year window and once-per-listing limit', () => {
    const insideYear = new Date(signup.getTime() + 60 * DAY_MS);
    const afterYear = new Date(signup.getTime() + 370 * DAY_MS);

    assert.equal(
      isFreePelleEligible({
        userCreatedAt: signup,
        alreadyUsedFreePelleForListing: false,
        now: insideYear,
      }),
      true
    );
    assert.equal(
      isFreePelleEligible({
        userCreatedAt: signup,
        alreadyUsedFreePelleForListing: true,
        now: insideYear,
      }),
      false
    );
    assert.equal(
      isFreePelleEligible({
        userCreatedAt: signup,
        alreadyUsedFreePelleForListing: false,
        now: afterYear,
      }),
      false
    );
  });

  test('handles invalid/missing signup dates safely as ineligible', () => {
    assert.equal(isWithinFirstMonth(null), false);
    assert.equal(isWithinFirstYear('not-a-date'), false);
    assert.equal(getFreeListingEndsAt(undefined), null);
    assert.equal(getFreePelleEndsAt('invalid'), null);
  });

  test('end-date helpers add 30 and 365 days respectively', () => {
    assert.equal(
      getFreeListingEndsAt(signup)?.getTime(),
      signup.getTime() + 30 * DAY_MS
    );
    assert.equal(
      getFreePelleEndsAt(signup)?.getTime(),
      signup.getTime() + 365 * DAY_MS
    );
  });

  test('admin-configurable listing quota supports unlimited and capped modes', () => {
    const inside = new Date(signup.getTime() + 10 * DAY_MS);
    const outside = new Date(signup.getTime() + 40 * DAY_MS);

    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 0,
        usedFreeListingCount: 15,
        now: inside,
      }),
      { eligible: true, remaining: null }
    );
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 5,
        usedFreeListingCount: 3,
        now: inside,
      }),
      { eligible: true, remaining: 2 }
    );
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 5,
        usedFreeListingCount: 5,
        now: inside,
      }),
      { eligible: false, remaining: 0 }
    );
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 0,
        usedFreeListingCount: 0,
        now: outside,
      }),
      { eligible: false, remaining: 0 }
    );
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 0,
        freeListingMaxCount: 10,
        usedFreeListingCount: 0,
        now: inside,
      }),
      { eligible: false, remaining: 0 }
    );
  });

  test('admin-configurable promotion quota supports pelle, ladder, urgent, renew', () => {
    const inside = new Date(signup.getTime() + 20 * DAY_MS);
    assert.deepEqual(
      getRemainingPromotionFreeCount({
        userCreatedAt: signup,
        days: 365,
        maxCountPerListing: 2,
        usedCountForListing: 1,
        now: inside,
      }),
      { eligible: true, remaining: 1 }
    );
    assert.deepEqual(
      getRemainingPromotionFreeCount({
        userCreatedAt: signup,
        days: 365,
        maxCountPerListing: 2,
        usedCountForListing: 2,
        now: inside,
      }),
      { eligible: false, remaining: 0 }
    );
    assert.deepEqual(
      getRemainingPromotionFreeCount({
        userCreatedAt: signup,
        days: 365,
        maxCountPerListing: 0,
        usedCountForListing: 0,
        now: inside,
      }),
      { eligible: false, remaining: 0 }
    );
  });

  test('active-cycle promotion eligibility requires active status and future expiresAt', () => {
    const now = new Date('2026-02-10T00:00:00Z');
    const future = new Date('2026-02-20T00:00:00Z');
    const past = new Date('2026-02-09T23:59:59Z');

    assert.equal(isListingEligibleForActivePromotion('active', future, now), true);
    assert.equal(isListingEligibleForActivePromotion('active', past, now), false);
    assert.equal(isListingEligibleForActivePromotion('active', null, now), false);
    assert.equal(isListingEligibleForActivePromotion('expired', future, now), false);
    assert.equal(isListingEligibleForActivePromotion('pending_payment', future, now), false);
    assert.equal(isListingEligibleForActivePromotion('pending_review', future, now), false);
  });

  test('computeCappedPromotionEnd never extends past listing expiry date', () => {
    const now = new Date('2026-02-10T00:00:00Z');
    const farExpiry = new Date('2026-03-01T00:00:00Z');
    const nearExpiry = new Date('2026-02-12T00:00:00Z');
    const pastExpiry = new Date('2026-02-09T00:00:00Z');

    assert.equal(
      computeCappedPromotionEnd(now, 3, farExpiry)?.getTime(),
      now.getTime() + 3 * DAY_MS
    );
    assert.equal(
      computeCappedPromotionEnd(now, 7, nearExpiry)?.getTime(),
      nearExpiry.getTime()
    );
    assert.equal(computeCappedPromotionEnd(now, 3, pastExpiry), null);
    assert.equal(computeCappedPromotionEnd(now, 3, null), null);
  });
});
