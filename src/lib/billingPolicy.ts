/**
 * Billing & free-quota policy helpers (pure functions, unit-tested):
 *   - First month (30 days from user signup): registering a new listing is free.
 *   - After the first month: registering a new listing requires payment (unless
 *     paid ad credit or a 100% discount coupon is used).
 *   - First year (365 days from user signup): each listing may activate "pelle"
 *     free once. Additional pelle activations on the same listing, or any pelle
 *     after the first year, require payment.
 *   - Renewals, ladder, urgent, and packages always require payment (unless a
 *     100% discount coupon is applied).
 */
export const FREE_LISTING_WINDOW_DAYS = 30;
export const FREE_PELLE_WINDOW_DAYS = 365;
const MS_PER_DAY = 86_400_000;

function toValidDate(raw: Date | string | null | undefined): Date | null {
  if (!raw) return null;
  const date = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isWithinFirstMonth(
  userCreatedAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  const created = toValidDate(userCreatedAt);
  if (!created) return false;
  return now.getTime() - created.getTime() < FREE_LISTING_WINDOW_DAYS * MS_PER_DAY;
}

export function isWithinFirstYear(
  userCreatedAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  const created = toValidDate(userCreatedAt);
  if (!created) return false;
  return now.getTime() - created.getTime() < FREE_PELLE_WINDOW_DAYS * MS_PER_DAY;
}

export function getFreeListingEndsAt(
  userCreatedAt: Date | string | null | undefined
): Date | null {
  const created = toValidDate(userCreatedAt);
  if (!created) return null;
  return new Date(created.getTime() + FREE_LISTING_WINDOW_DAYS * MS_PER_DAY);
}

export function getFreePelleEndsAt(
  userCreatedAt: Date | string | null | undefined
): Date | null {
  const created = toValidDate(userCreatedAt);
  if (!created) return null;
  return new Date(created.getTime() + FREE_PELLE_WINDOW_DAYS * MS_PER_DAY);
}

export function isFreePelleEligible(input: {
  userCreatedAt: Date | string | null | undefined;
  alreadyUsedFreePelleForListing: boolean;
  now?: Date;
}): boolean {
  if (input.alreadyUsedFreePelleForListing) return false;
  return isWithinFirstYear(input.userCreatedAt, input.now ?? new Date());
}
