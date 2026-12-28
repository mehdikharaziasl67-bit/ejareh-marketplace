import { getJalaliParts } from '../utils/jalali.ts';

/**
 * Billing & free-quota policy helpers (pure functions, unit-tested).
 * Defaults match the initial policy, while all windows, counts & rates can be
 * changed at any time by the admin from /admin -> Settings:
 *   - New listing (listing_fee): the FIRST listing is free once per user
 *     (`freeListingMaxCount` = 1 by default, count-based with no signup
 *     window). Setting the count to 0 restores the legacy behaviour:
 *     unlimited free listings within `freeListingDays` days from signup.
 *     Every listing beyond the free count pays the registration fee.
 *   - Pelle (pelle): free up to `freePellePerListingCount` times per USER
 *     across all their listings within `freePelleDays` days from signup
 *     (default: 1 time in first year, usable on one listing of choice).
 *   - Renewal (renew): free ONCE per user on a single listing of their
 *     choice (`freeRenewCount` = 1 by default, user-wide count). Every
 *     renewal — free or paid — extends the listing by at most
 *     `MAX_RENEWAL_DAYS` (30) days; further renewals are paid.
 *   - Ladder / Urgent: paid by default (count 0), configurable by admin.
 *   - Rental approval commission: each owner gets `freeApprovedRentalsPerMonth`
 *     free approved rentals per Jalali month across all their listings
 *     (default: 5). From the next approval onward, the owner must pay the
 *     effective commission percent of the rental fee (default: 5%; Pro/Agency
 *     plan owners may have discounted percents) before approval completes.
 *     A separate renter share (`renterCommissionPercent`, default 0) can be
 *     invoiced to the renter without gating the approval.
 */
export const FREE_LISTING_WINDOW_DAYS = 30;
export const FREE_PELLE_WINDOW_DAYS = 365;
export const DEFAULT_PELLE_DAYS = 5;
export const MAX_PELLE_DAYS = 5;
export const DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH = 5;
export const DEFAULT_RENTAL_COMMISSION_PERCENT = 5;
const MS_PER_DAY = 86_400_000;

export interface FreeQuotaPolicy {
  freeListingDays: number;
  freeListingMaxCount: number; // 0 = unlimited within freeListingDays
  freePelleDays: number;
  freePellePerListingCount: number;
  freeLadderDays: number;
  freeLadderCount: number;
  freeUrgentDays: number;
  freeUrgentCount: number;
  freeRenewDays: number;
  freeRenewCount: number;
}

export const DEFAULT_FREE_QUOTA_POLICY: FreeQuotaPolicy = {
  freeListingDays: FREE_LISTING_WINDOW_DAYS,
  // Exactly one free listing per user by default; further listings are paid.
  freeListingMaxCount: 1,
  freePelleDays: FREE_PELLE_WINDOW_DAYS,
  freePellePerListingCount: 1,
  freeLadderDays: 365,
  freeLadderCount: 0,
  freeUrgentDays: 365,
  freeUrgentCount: 0,
  // Legacy signup-window field kept for settings compatibility; the free
  // renewal quota itself is a user-wide once-only count (see
  // getRemainingUserFreeRenewCount) with a 30-day extension cap.
  freeRenewDays: 365,
  // Exactly one free renewal per user (on one listing) by default.
  freeRenewCount: 1,
};

function toValidDate(raw: Date | string | null | undefined): Date | null {
  if (!raw) return null;
  const date = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isWithinQuotaDays(
  userCreatedAt: Date | string | null | undefined,
  days: number,
  now: Date = new Date()
): boolean {
  const safeDays = Math.max(0, Math.floor(Number(days) || 0));
  if (safeDays <= 0) return false;
  const created = toValidDate(userCreatedAt);
  if (!created) return false;
  return now.getTime() - created.getTime() < safeDays * MS_PER_DAY;
}

export function getQuotaEndsAt(
  userCreatedAt: Date | string | null | undefined,
  days: number
): Date | null {
  const safeDays = Math.max(0, Math.floor(Number(days) || 0));
  if (safeDays <= 0) return null;
  const created = toValidDate(userCreatedAt);
  if (!created) return null;
  return new Date(created.getTime() + safeDays * MS_PER_DAY);
}

export function isWithinFirstMonth(
  userCreatedAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  return isWithinQuotaDays(userCreatedAt, FREE_LISTING_WINDOW_DAYS, now);
}

export function isWithinFirstYear(
  userCreatedAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  return isWithinQuotaDays(userCreatedAt, FREE_PELLE_WINDOW_DAYS, now);
}

export function getFreeListingEndsAt(
  userCreatedAt: Date | string | null | undefined
): Date | null {
  return getQuotaEndsAt(userCreatedAt, FREE_LISTING_WINDOW_DAYS);
}

export function getFreePelleEndsAt(
  userCreatedAt: Date | string | null | undefined
): Date | null {
  return getQuotaEndsAt(userCreatedAt, FREE_PELLE_WINDOW_DAYS);
}

export function isFreePelleEligible(input: {
  userCreatedAt: Date | string | null | undefined;
  alreadyUsedFreePelleForListing: boolean;
  now?: Date;
}): boolean {
  if (input.alreadyUsedFreePelleForListing) return false;
  return isWithinFirstYear(input.userCreatedAt, input.now ?? new Date());
}

export function getRemainingListingFreeCount(input: {
  userCreatedAt: Date | string | null | undefined;
  freeListingDays: number;
  freeListingMaxCount: number;
  usedFreeListingCount: number;
  now?: Date;
}): { eligible: boolean; remaining: number | null } {
  const maxCount = Math.max(0, Math.floor(Number(input.freeListingMaxCount) || 0));
  const used = Math.max(0, Math.floor(Number(input.usedFreeListingCount) || 0));
  if (maxCount > 0) {
    // Count-based quota (default: exactly one free listing per user):
    // eligible until the user has used their free listings, regardless of
    // the signup window. Listings beyond the count pay the registration fee.
    const remaining = Math.max(0, maxCount - used);
    return { eligible: remaining > 0, remaining };
  }
  // Legacy mode (maxCount = 0): unlimited free listings within the window.
  if (!isWithinQuotaDays(input.userCreatedAt, input.freeListingDays, input.now ?? new Date())) {
    return { eligible: false, remaining: 0 };
  }
  return { eligible: true, remaining: null };
}

/** Hard cap for a single renewal extension: never more than 30 days. */
export const MAX_RENEWAL_DAYS = 30;

/**
 * Free renewal quota is USER-wide (not per listing): by default a user gets
 * exactly one free renewal, usable on a single listing of their choice.
 * Further renewals are paid. There is no signup-window condition.
 */
export function getRemainingUserFreeRenewCount(input: {
  maxCountPerUser: number;
  usedCountForUser: number;
}): { eligible: boolean; remaining: number } {
  const maxCount = Math.max(0, Math.floor(Number(input.maxCountPerUser) || 0));
  const used = Math.max(0, Math.floor(Number(input.usedCountForUser) || 0));
  const remaining = Math.max(0, maxCount - used);
  return { eligible: remaining > 0, remaining };
}

/** Caps any renewal extension at MAX_RENEWAL_DAYS (30). */
export function getCappedRenewalDays(validityDays: number): number {
  const days = Math.floor(Number(validityDays) || 30);
  return Math.min(MAX_RENEWAL_DAYS, Math.max(1, days));
}

/** Expiry produced by a renewal starting now: at most 30 days ahead. */
export function computeRenewalExpiry(now: Date, validityDays: number): Date {
  return new Date(now.getTime() + getCappedRenewalDays(validityDays) * MS_PER_DAY);
}

/** Maximum number of owner content edits allowed per listing. */
export const MAX_LISTING_OWNER_EDITS = 3;

/** Wallet top-up bounds in Toman (per single top-up order). */
export const WALLET_TOPUP_MIN = 10_000;
export const WALLET_TOPUP_MAX = 100_000_000;

/** Remaining owner edits for a listing that has used `usedEditCount` so far. */
export function getRemainingListingEdits(usedEditCount: number): number {
  const used = Math.max(0, Math.floor(Number(usedEditCount) || 0));
  return Math.max(0, MAX_LISTING_OWNER_EDITS - used);
}

/**
 * Listing statuses during the initial registration stages, before the
 * listing is published. Owner edits are unlimited (and not counted toward
 * the edit cap) while a listing is in one of these statuses; the
 * MAX_LISTING_OWNER_EDITS cap applies only after publication
 * (active / paused / expired).
 */
export const PRE_PUBLISH_LISTING_STATUSES: readonly string[] = [
  'draft',
  'pending_payment',
  'pending_review',
  'rejected',
];

/** True while a listing is still in its initial registration stages (not yet published). */
export function isPrePublishListingStatus(status: string | null | undefined): boolean {
  return status != null && PRE_PUBLISH_LISTING_STATUSES.includes(status);
}

/**
 * Remaining owner content edits for a listing: `null` while it is still in
 * its registration stages (unlimited), otherwise the capped remainder.
 */
export function getListingEditsRemaining(
  status: string | null | undefined,
  usedEditCount: number,
): number | null {
  if (isPrePublishListingStatus(status)) return null;
  return getRemainingListingEdits(usedEditCount);
}

export function getRemainingPromotionFreeCount(input: {
  userCreatedAt: Date | string | null | undefined;
  days: number;
  maxCountPerListing: number;
  usedCountForListing: number;
  now?: Date;
}): { eligible: boolean; remaining: number } {
  const maxCount = Math.max(0, Math.floor(Number(input.maxCountPerListing) || 0));
  if (maxCount === 0) {
    return { eligible: false, remaining: 0 };
  }
  if (!isWithinQuotaDays(input.userCreatedAt, input.days, input.now ?? new Date())) {
    return { eligible: false, remaining: 0 };
  }
  const used = Math.max(0, Math.floor(Number(input.usedCountForListing) || 0));
  const remaining = Math.max(0, maxCount - used);
  return { eligible: remaining > 0, remaining };
}

/**
 * Promotions (pelle, urgent, ladder) are only permitted while a listing is
 * actively published and before its current active cycle ends (`expiresAt`).
 * After expiry, the owner must renew first to start a new active cycle.
 */
export function isListingEligibleForActivePromotion(
  status: string | null | undefined,
  expiresAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (status !== 'active') return false;
  const end = toValidDate(expiresAt);
  if (!end) return false;
  return end.getTime() > now.getTime();
}

/**
 * Cap a timed promotion (pelle or urgent) so it never runs past the listing's
 * current monthly / renewed expiration date (`listingExpiresAt`).
 */
export function computeCappedPromotionEnd(
  now: Date,
  durationDays: number,
  listingExpiresAt: Date | string | null | undefined
): Date | null {
  const safeDays = Math.max(1, Math.floor(Number(durationDays) || 1));
  const rawEnd = new Date(now.getTime() + safeDays * MS_PER_DAY);
  const listingEnd = toValidDate(listingExpiresAt);
  if (!listingEnd) return null;
  if (listingEnd.getTime() <= now.getTime()) return null;
  return new Date(Math.min(rawEnd.getTime(), listingEnd.getTime()));
}

/**
 * Jalali calendar month key (e.g. '1405-10') used to bucket monthly free
 * approved rental quotas per listing.
 */
export function getJalaliYearMonthKey(date: Date = new Date()): string {
  const { jy, jm } = getJalaliParts(date);
  return `${jy}-${String(jm).padStart(2, '0')}`;
}

export interface RentalApprovalCommissionInput {
  currentMonthlyApprovedCount: number;
  freeApprovedRentalsPerMonth: number;
  commissionPercent: number;
  rentalFee: number;
}

export interface RentalApprovalCommissionResult {
  requiresCommission: boolean;
  commissionAmount: number;
  commissionPercent: number;
  freeMonthlyLimit: number;
  nextApprovalNumber: number;
}

/** Clamp a commission percent to the admin-allowed range (0–100, 2dp). */
export function clampCommissionPercent(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Number(value.toFixed(2))));
}

/**
 * Resolve the owner's effective commission percent for a rental approval:
 * active Pro/Agency plan owners use their plan's discounted percent when
 * the admin configured one (non-null); everyone else (including expired
 * plans) falls back to the standard percent.
 */
export function resolveRentalCommissionPercent(input: {
  plan?: string | null;
  planExpiresAt?: Date | null;
  standardPercent: number;
  proPercent?: number | null;
  agencyPercent?: number | null;
  now?: Date;
}): number {
  const standard = clampCommissionPercent(input.standardPercent);
  const now = input.now ?? new Date();
  const planActive =
    input.planExpiresAt == null || input.planExpiresAt.getTime() > now.getTime();
  if (planActive && input.plan === 'agency' && input.agencyPercent != null) {
    return clampCommissionPercent(input.agencyPercent);
  }
  if (planActive && input.plan === 'pro' && input.proPercent != null) {
    return clampCommissionPercent(input.proPercent);
  }
  return standard;
}

/**
 * Determine whether approving a rental request requires paying a site
 * commission based on how many approvals the owner already has in the
 * current Jalali month (across all their listings). Commission is always
 * computed on `rentalFee` (never on the refundable deposit).
 */
export function evaluateRentalApprovalCommission(
  input: RentalApprovalCommissionInput
): RentalApprovalCommissionResult {
  const currentCount = Math.max(0, Math.floor(Number(input.currentMonthlyApprovedCount) || 0));
  const freeMonthlyLimit = Math.max(0, Math.floor(Number(input.freeApprovedRentalsPerMonth) || 0));
  const rawPercent = Number(input.commissionPercent);
  const commissionPercent = Number.isFinite(rawPercent)
    ? Math.max(0, Math.min(100, Number(rawPercent.toFixed(2))))
    : 0;
  const safeRentalFee = Math.max(0, Math.round(Number(input.rentalFee) || 0));
  const nextApprovalNumber = currentCount + 1;

  if (currentCount < freeMonthlyLimit || commissionPercent <= 0 || safeRentalFee <= 0) {
    return {
      requiresCommission: false,
      commissionAmount: 0,
      commissionPercent,
      freeMonthlyLimit,
      nextApprovalNumber,
    };
  }

  const commissionAmount = Math.round((safeRentalFee * commissionPercent) / 100);
  if (commissionAmount <= 0) {
    return {
      requiresCommission: false,
      commissionAmount: 0,
      commissionPercent,
      freeMonthlyLimit,
      nextApprovalNumber,
    };
  }

  return {
    requiresCommission: true,
    commissionAmount,
    commissionPercent,
    freeMonthlyLimit,
    nextApprovalNumber,
  };
}
