import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
  DEFAULT_PELLE_DAYS,
  DEFAULT_RENTAL_COMMISSION_PERCENT,
  FREE_LISTING_WINDOW_DAYS,
  FREE_PELLE_WINDOW_DAYS,
  MAX_PELLE_DAYS,
  MAX_RENEWAL_DAYS,
  computeCappedPromotionEnd,
  computeRenewalExpiry,
  evaluateRentalApprovalCommission,
  getFreeListingEndsAt,
  getFreePelleEndsAt,
  getJalaliYearMonthKey,
  getCappedRenewalDays,
  MAX_LISTING_OWNER_EDITS,
  getListingEditsRemaining,
  getRemainingListingEdits,
  isPrePublishListingStatus,
  getRemainingListingFreeCount,
  getRemainingPromotionFreeCount,
  getRemainingUserFreeRenewCount,
  isFreePelleEligible,
  isListingEligibleForActivePromotion,
  resolveRentalCommissionPercent,
  isWithinFirstMonth,
  isWithinFirstYear,
} from '../src/lib/billingPolicy.ts';

const DAY_MS = 86_400_000;

describe('billingPolicy - per-listing owner edit cap', () => {
  const cases: Array<[number, number]> = [
    [0, 3],
    [1, 2],
    [2, 1],
    [3, 0],
    [4, 0],
    [25, 0],
    [-1, 3],
    [1.9, 2],
  ];
  for (const [used, remaining] of cases) {
    test(`used=${used} -> remaining=${remaining}`, () => {
      assert.equal(MAX_LISTING_OWNER_EDITS, 3);
      assert.equal(getRemainingListingEdits(used), remaining);
    });
  }
});

describe('billingPolicy - pre-publish listings have unlimited edits', () => {
  const prePublishStatuses = ['draft', 'pending_payment', 'pending_review', 'rejected'];
  for (const status of prePublishStatuses) {
    test(`${status}: unlimited (null) regardless of used count`, () => {
      assert.equal(isPrePublishListingStatus(status), true);
      assert.equal(getListingEditsRemaining(status, 0), null);
      assert.equal(getListingEditsRemaining(status, 3), null);
      assert.equal(getListingEditsRemaining(status, 99), null);
    });
  }

  const publishedStatuses = ['active', 'paused', 'expired'];
  for (const status of publishedStatuses) {
    test(`${status}: capped at ${MAX_LISTING_OWNER_EDITS} edits`, () => {
      assert.equal(isPrePublishListingStatus(status), false);
      assert.equal(getListingEditsRemaining(status, 0), MAX_LISTING_OWNER_EDITS);
      assert.equal(getListingEditsRemaining(status, 1), MAX_LISTING_OWNER_EDITS - 1);
      assert.equal(getListingEditsRemaining(status, 3), 0);
    });
  }

  test('unknown or missing status is treated as published', () => {
    assert.equal(isPrePublishListingStatus(undefined), false);
    assert.equal(isPrePublishListingStatus(null), false);
    assert.equal(isPrePublishListingStatus('something-else'), false);
    assert.equal(getListingEditsRemaining(undefined, 1), 2);
  });
});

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
    // Count-based mode (maxCount > 0) ignores the signup window entirely:
    // the free listings remain until the count is used up, whenever that is.
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 0,
        freeListingMaxCount: 10,
        usedFreeListingCount: 0,
        now: inside,
      }),
      { eligible: true, remaining: 10 }
    );
  });

  test('only the first listing is free by default; later listings are paid', () => {
    const longAfterSignup = new Date(signup.getTime() + 400 * DAY_MS);
    // Not used yet -> the single free listing is still available, even long
    // after signup (no signup-window condition in count mode).
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 1,
        usedFreeListingCount: 0,
        now: longAfterSignup,
      }),
      { eligible: true, remaining: 1 }
    );
    // Already used -> no more free listings, registration fee applies.
    assert.deepEqual(
      getRemainingListingFreeCount({
        userCreatedAt: signup,
        freeListingDays: 30,
        freeListingMaxCount: 1,
        usedFreeListingCount: 1,
        now: longAfterSignup,
      }),
      { eligible: false, remaining: 0 }
    );
  });

  test('free renewal is once per user and any renewal is capped at 30 days', () => {
    assert.deepEqual(
      getRemainingUserFreeRenewCount({ maxCountPerUser: 1, usedCountForUser: 0 }),
      { eligible: true, remaining: 1 }
    );
    assert.deepEqual(
      getRemainingUserFreeRenewCount({ maxCountPerUser: 1, usedCountForUser: 1 }),
      { eligible: false, remaining: 0 }
    );
    assert.deepEqual(
      getRemainingUserFreeRenewCount({ maxCountPerUser: 0, usedCountForUser: 0 }),
      { eligible: false, remaining: 0 }
    );

    assert.equal(MAX_RENEWAL_DAYS, 30);
    assert.equal(getCappedRenewalDays(90), 30);
    assert.equal(getCappedRenewalDays(30), 30);
    assert.equal(getCappedRenewalDays(14), 14);
    const now = new Date('2026-03-01T00:00:00Z');
    assert.equal(
      computeRenewalExpiry(now, 90).getTime() - now.getTime(),
      30 * DAY_MS
    );
    assert.equal(
      computeRenewalExpiry(now, 7).getTime() - now.getTime(),
      7 * DAY_MS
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

  test('rental commission defaults are 5 free approvals/month and 3% fee', () => {
    assert.equal(DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH, 5);
    assert.equal(DEFAULT_RENTAL_COMMISSION_PERCENT, 5);
  });

  test('getJalaliYearMonthKey returns YYYY-MM formatted Jalali month key', () => {
    const key = getJalaliYearMonthKey(new Date('2026-12-26T12:00:00Z'));
    assert.match(key, /^\d{4}-\d{2}$/);
    assert.equal(key, '1405-10');
  });

  test('evaluateRentalApprovalCommission keeps first 5 approvals free and charges 3% from the 6th', () => {
    for (let count = 0; count < 5; count += 1) {
      assert.deepEqual(
        evaluateRentalApprovalCommission({
          currentMonthlyApprovedCount: count,
          freeApprovedRentalsPerMonth: 5,
          commissionPercent: 3,
          rentalFee: 1_000_000,
        }),
        {
          requiresCommission: false,
          commissionAmount: 0,
          commissionPercent: 3,
          freeMonthlyLimit: 5,
          nextApprovalNumber: count + 1,
        }
      );
    }

    assert.deepEqual(
      evaluateRentalApprovalCommission({
        currentMonthlyApprovedCount: 5,
        freeApprovedRentalsPerMonth: 5,
        commissionPercent: 3,
        rentalFee: 1_000_000,
      }),
      {
        requiresCommission: true,
        commissionAmount: 30_000,
        commissionPercent: 3,
        freeMonthlyLimit: 5,
        nextApprovalNumber: 6,
      }
    );

    // Supports admin-configured custom percent (e.g. 2.5%) and limit (e.g. 0 = always charge)
    assert.deepEqual(
      evaluateRentalApprovalCommission({
        currentMonthlyApprovedCount: 0,
        freeApprovedRentalsPerMonth: 0,
        commissionPercent: 2.5,
        rentalFee: 400_000,
      }),
      {
        requiresCommission: true,
        commissionAmount: 10_000,
        commissionPercent: 2.5,
        freeMonthlyLimit: 0,
        nextApprovalNumber: 1,
      }
    );

    // Setting commissionPercent to 0 disables commission even past monthly limit
    assert.equal(
      evaluateRentalApprovalCommission({
        currentMonthlyApprovedCount: 12,
        freeApprovedRentalsPerMonth: 5,
        commissionPercent: 0,
        rentalFee: 1_000_000,
      }).requiresCommission,
      false
    );
  });

  test('resolveRentalCommissionPercent applies active Pro/Agency discounts and falls back otherwise', () => {
    const now = new Date('2026-12-28T12:00:00Z');
    const future = new Date('2027-01-27T12:00:00Z');
    const past = new Date('2026-11-27T12:00:00Z');
    const base = { standardPercent: 5, proPercent: 3, agencyPercent: 2, now };

    // No plan / free plan → standard percent
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: 'free', planExpiresAt: future }), 5);
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: null, planExpiresAt: null }), 5);
    // Active discounted plans
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: 'pro', planExpiresAt: future }), 3);
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: 'agency', planExpiresAt: future }), 2);
    // No expiry recorded → treated as active
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: 'pro', planExpiresAt: null }), 3);
    // Expired plan → standard percent
    assert.equal(resolveRentalCommissionPercent({ ...base, plan: 'pro', planExpiresAt: past }), 5);
    // Plan percent not configured (null) → standard percent
    assert.equal(
      resolveRentalCommissionPercent({ ...base, plan: 'agency', planExpiresAt: future, agencyPercent: null }),
      5
    );
    // Out-of-range values are clamped
    assert.equal(
      resolveRentalCommissionPercent({ standardPercent: 150, proPercent: -5, plan: 'pro', planExpiresAt: future, now }),
      0
    );
    assert.equal(resolveRentalCommissionPercent({ standardPercent: 150, plan: 'free', now }), 100);
  });
});
