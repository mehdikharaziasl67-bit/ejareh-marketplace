import { randomBytes } from 'crypto';
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  conversations,
  favorites,
  listingMonthlyRentalStats,
  listingViews,
  listings,
  listingSpecs,
  messages,
  notifications,
  otpCodes,
  paymentOrders,
  rentalRequests,
  renterReviews,
  reviews,
  safetyReports,
  users,
  userSessions,
} from './schema.ts';
import { dispatchSmsNotification } from './promoAndSmsRepo.ts';
import { doRentalDateRangesOverlap } from '../utils/jalali.ts';
import { evaluateListingModeration } from '../lib/autoModeration.ts';
import {
  DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
  DEFAULT_RENTAL_COMMISSION_PERCENT,
  MAX_LISTING_OWNER_EDITS,
  evaluateRentalApprovalCommission,
  resolveRentalCommissionPercent,
  isPrePublishListingStatus,
  getJalaliYearMonthKey,
  getRemainingListingFreeCount,
} from '../lib/billingPolicy.ts';
import {
  ensureRenterCommissionInvoice,
  getMonetizationSettingsRow,
  isIdentityBlacklisted,
  makeOrderCode,
} from './trustAndRevenueRepo.ts';
import { getBlacklistRejectionMessage, hashSessionToken } from '../lib/session.ts';
import {
  LISTING_STATS_TREND_DAYS,
  buildDailySeries,
  buildUserViewerKey,
  computeConversionRate,
  getLastNDayKeys,
  getUtcDayKey,
} from '../lib/listingStats.ts';
import { buildIncomeTrend } from '../lib/incomeTrend.ts';
import { getCityNamesWithin, splitCityList } from '../lib/searchCity.ts';
import {
  describeUserAgent,
  shouldAlertNewLogin,
} from '../lib/sessionRisk.ts';

/** Thrown when an owner tries to edit a listing beyond the per-listing edit cap. */
export class ListingEditLimitError extends Error {
  readonly listingId: number;
  readonly usedEdits: number;
  readonly maxEdits: number;
  constructor(listingId: number, usedEdits: number) {
    super('ویرایش این آگهی به پایان رسیده است؛ حداکثر ۳ بار امکان ویرایش وجود دارد.');
    this.name = 'ListingEditLimitError';
    this.listingId = listingId;
    this.usedEdits = usedEdits;
    this.maxEdits = MAX_LISTING_OWNER_EDITS;
  }
}

export class RentalCommissionRequiredError extends Error {
  readonly orderId: string;
  readonly orderCode: string;
  readonly commissionAmount: number;
  readonly commissionPercent: number;
  readonly monthlyApprovedCount: number;
  readonly freeMonthlyLimit: number;
  readonly periodKey: string;

  constructor(params: {
    message: string;
    orderId: string;
    orderCode: string;
    commissionAmount: number;
    commissionPercent: number;
    monthlyApprovedCount: number;
    freeMonthlyLimit: number;
    periodKey: string;
  }) {
    super(params.message);
    this.name = 'RentalCommissionRequiredError';
    this.orderId = params.orderId;
    this.orderCode = params.orderCode;
    this.commissionAmount = params.commissionAmount;
    this.commissionPercent = params.commissionPercent;
    this.monthlyApprovedCount = params.monthlyApprovedCount;
    this.freeMonthlyLimit = params.freeMonthlyLimit;
    this.periodKey = params.periodKey;
  }
}

function handleDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('خطا در ارتباط با پایگاه داده. لطفاً دوباره تلاش کنید.', { cause: error });
}

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^\d+$/.test(p) && !/^[۰-۹]+$/.test(p));
  if (parts.length === 0) return 'کا';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

function isSafeImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('blob:') || value.startsWith('javascript:')) return false;
  if (value.startsWith('/assets/') || value.startsWith('/images/')) return value.length <= 400;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
    return value.length <= 450_000;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatRelativeFa(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return 'همین الان';
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin.toLocaleString('fa-IR')} دقیقه پیش`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours.toLocaleString('fa-IR')} ساعت پیش`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'دیروز';
  if (diffDays < 30) return `${diffDays.toLocaleString('fa-IR')} روز پیش`;
  return date.toLocaleDateString('fa-IR');
}

export async function getUserByUid(uid: string) {
  try {
    const [row] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return row ?? null;
  } catch (error) {
    handleDbError('getUserByUid', error);
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  phone?: string
) {
  try {
    const safePhone = phone?.trim() || null;
    const safeName =
      displayName?.trim() ||
      (email ? email.split('@')[0] : '') ||
      (safePhone ? `کاربر ${safePhone.slice(-4)}` : 'کاربر اجاره');
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.uid, uid)).limit(1);
    let welcomeCredit = 0;
    if (!existing) {
      const settings = await getMonetizationSettingsRow().catch(() => null);
      if (settings && settings.welcomeCreditAmount > 0) {
        welcomeCredit = Math.min(20, Math.max(0, settings.welcomeCreditAmount));
      }
    }
    const result = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(users)
        .values({
          uid,
          email,
          phone: safePhone,
          fullName: safeName,
          avatarInitials: makeInitials(safeName),
          adCreditBalance: welcomeCredit,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            ...(email ? { email } : {}),
            ...(safePhone ? { phone: safePhone } : {}),
            updatedAt: new Date(),
          },
        })
        .returning();
      if (!existing && welcomeCredit > 0 && inserted[0]) {
        await tx.insert(notifications).values({
          userId: inserted[0].id,
          title: `هدیه خوش‌آمدگویی: ${welcomeCredit.toLocaleString('fa-IR')} اعتبار ثبت آگهی`,
          description: `بابت عضویت در اجاره، ${welcomeCredit.toLocaleString('fa-IR')} اعتبار رایگان ثبت آگهی به حساب شما اضافه شد.`,
          type: 'system',
        });
      }
      return inserted;
    });
    return result[0];
  } catch (error) {
    handleDbError('getOrCreateUser', error);
  }
}

export async function updateUserProfile(
  uid: string,
  data: {
    fullName?: string;
    email?: string;
    city?: string;
    lastSearchCity?: string;
    role?: 'renter' | 'owner';
    smsOptIn?: boolean;
  }
) {
  try {
    const [updated] = await db
      .update(users)
      .set({
        ...(data.fullName ? { fullName: data.fullName, avatarInitials: makeInitials(data.fullName) } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.city ? { city: data.city } : {}),
        ...(data.lastSearchCity !== undefined ? { lastSearchCity: data.lastSearchCity } : {}),
        ...(data.role ? { role: data.role } : {}),
        ...(data.smsOptIn !== undefined ? { smsOptIn: data.smsOptIn } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    handleDbError('updateUserProfile', error);
  }
}

/** Display name every read path (conversations, orders, owners) shows after deletion. */
export const DELETED_USER_NAME = 'کاربر حذف‌شده';
export const ACCOUNT_DELETED_BLACKLIST_REASON = 'حذف حساب توسط کاربر';

/**
 * Rental-request statuses that block account deletion (the app stores these
 * Persian labels in rental_requests.status): pending owner approval,
 * approved, and currently rented out.
 */
export const ACTIVE_RENTAL_REQUEST_STATUSES = [
  'در انتظار تایید',
  'تایید شده',
  'در حال اجاره',
] as const;

/** Listing statuses taken offline when the owner deletes their account. */
const LISTING_STATUSES_TO_PAUSE_ON_DELETE = ['active', 'pending_payment', 'pending_review'] as const;

export type AccountDeletionBlocker = 'ACTIVE_RENTAL_REQUEST' | 'UNPAID_ORDER';

/** Pure blocker precedence: an active rental is reported before unpaid orders. */
export function getAccountDeletionBlocker(input: {
  hasActiveRentalRequest: boolean;
  hasUnpaidOrder: boolean;
}): AccountDeletionBlocker | null {
  if (input.hasActiveRentalRequest) return 'ACTIVE_RENTAL_REQUEST';
  if (input.hasUnpaidOrder) return 'UNPAID_ORDER';
  return null;
}

/**
 * Anonymization patch applied to the users row on self-deletion.
 *
 * - phone becomes the unique placeholder `deleted-<id>`, freeing the real
 *   number (unique index users_phone_idx) for re-registration.
 * - OTP accounts derive uid from the phone (`phone:<number>`), so the uid
 *   is replaced too — otherwise getOrCreateUser would resurrect the deleted
 *   row on the next OTP login instead of registering a fresh account.
 *   Firebase uids are kept as-is (stable external identity).
 * - email column is NOT NULL, so it is set to '' — the same "no email"
 *   value OTP accounts already use — rather than NULL.
 */
export function buildDeletedUserAnonymization(
  user: { id: number; uid: string },
  now = new Date(),
): Partial<typeof users.$inferInsert> {
  return {
    uid: user.uid.startsWith('phone:') ? `deleted-${user.id}` : user.uid,
    phone: `deleted-${user.id}`,
    fullName: DELETED_USER_NAME,
    avatarInitials: makeInitials(DELETED_USER_NAME),
    email: '',
    nationalCode: null,
    bankCardLast4: null,
    kycStatus: 'unverified',
    verified: false,
    verificationNote: null,
    isBlacklisted: true,
    blacklistReason: ACCOUNT_DELETED_BLACKLIST_REASON,
    deletedAt: now,
    updatedAt: now,
  };
}

export type DeleteMyAccountResult =
  | { ok: true }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'ALREADY_INACTIVE' | 'ACTIVE_RENTAL_REQUEST' | 'UNPAID_ORDER';
      status: number;
      message: string;
    };

/**
 * Self-service account deletion (soft delete), shared by both route stacks.
 *
 * The user row and financial history (payment_orders) are kept; standing is
 * closed via is_blacklisted + deleted_at, PII (phone, name, KYC, email) is
 * anonymized, every session is revoked, favorites/notifications and pending
 * OTP codes are removed, public listings are paused, and the payer snapshot
 * on retained orders is anonymized. Conversations/reviews stay and read the
 * anonymized users row, so counterparts see «کاربر حذف‌شده» automatically.
 *
 * Blocked (409, no writes) while the user is party to an active rental
 * request or has an unpaid order (status pending/rejected with amount > 0 —
 * the same definition the unpaid-payment reminder sweep uses).
 */
export async function deleteMyAccountRecord(userId: number): Promise<DeleteMyAccountResult> {
  try {
    const now = new Date();
    return await db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!user) {
        return {
          ok: false,
          code: 'NOT_FOUND',
          status: 404,
          message: 'حساب کاربری یافت نشد.',
        } as const;
      }

      const inactiveMessage = getBlacklistRejectionMessage(user);
      if (user.deletedAt || inactiveMessage) {
        return {
          ok: false,
          code: 'ALREADY_INACTIVE',
          status: 403,
          message:
            inactiveMessage ??
            'حساب کاربری شما غیرفعال شده است. برای بررسی و فعال‌سازی مجدد با مدیریت/پشتیبانی تماس بگیرید.',
        } as const;
      }

      const [activeRental] = await tx
        .select({ id: rentalRequests.id })
        .from(rentalRequests)
        .where(
          and(
            or(eq(rentalRequests.renterId, userId), eq(rentalRequests.ownerId, userId)),
            inArray(rentalRequests.status, [...ACTIVE_RENTAL_REQUEST_STATUSES]),
          ),
        )
        .limit(1);
      const [unpaidOrder] = await tx
        .select({ id: paymentOrders.id })
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userId, userId),
            inArray(paymentOrders.status, ['pending', 'rejected']),
            gt(paymentOrders.amount, 0),
          ),
        )
        .limit(1);

      const blocker = getAccountDeletionBlocker({
        hasActiveRentalRequest: Boolean(activeRental),
        hasUnpaidOrder: Boolean(unpaidOrder),
      });
      if (blocker === 'ACTIVE_RENTAL_REQUEST') {
        return {
          ok: false,
          code: blocker,
          status: 409,
          message:
            'ابتدا درخواست‌های فعال خود را تعیین تکلیف کنید؛ تا زمانی که درخواست اجاره فعال دارید امکان حذف حساب وجود ندارد.',
        } as const;
      }
      if (blocker === 'UNPAID_ORDER') {
        return {
          ok: false,
          code: blocker,
          status: 409,
          message:
            'سفارش پرداخت‌نشده دارید؛ ابتدا آن را پرداخت کنید یا از پشتیبانی تعیین تکلیف آن را بخواهید.',
        } as const;
      }

      const anonymization = buildDeletedUserAnonymization(user, now);

      // Financial rows stay, but their payer snapshot is anonymized.
      await tx
        .update(paymentOrders)
        .set({ payerName: DELETED_USER_NAME, payerCardLast4: null })
        .where(eq(paymentOrders.userId, userId));

      await tx.delete(favorites).where(eq(favorites.userId, userId));
      await tx.delete(notifications).where(eq(notifications.userId, userId));

      // Pending OTP codes are keyed by the real phone being freed.
      if (user.phone) {
        await tx
          .delete(otpCodes)
          .where(and(eq(otpCodes.phone, user.phone), eq(otpCodes.consumed, false)));
      }

      // Kill every session (web cookie + mobile bearer) immediately.
      await tx
        .update(userSessions)
        .set({ revokedAt: now })
        .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));

      // Take listings off the public market without deleting them.
      await tx
        .update(listings)
        .set({ status: 'paused', updatedAt: now })
        .where(
          and(
            eq(listings.ownerId, userId),
            inArray(listings.status, [...LISTING_STATUSES_TO_PAUSE_ON_DELETE]),
          ),
        );

      await tx.update(users).set(anonymization).where(eq(users.id, userId));
      return { ok: true } as const;
    });
  } catch (error) {
    handleDbError('deleteMyAccountRecord', error);
  }
}

export interface MarketplaceQueryParams {
  q?: string;
  category?: string;
  city?: string;
  /** With a city: also include listings from neighbouring cities (see NEARBY_CITY_RADIUS_KM). */
  nearby?: boolean;
  maxPrice?: number;
  maxDeposit?: number;
  verifiedOnly?: boolean;
  condition?: string;
  rentalUnit?: string;
  availableDate?: string;
  sort?: import('../types/marketplace').SearchSortKey;
  page?: number;
  limit?: number;
  ids?: number[];
  ownerId?: number;
  excludeId?: number;
  /** Signed-in viewer's own listings are hidden from public browse/search. */
  excludeOwnerId?: number;
  /**
   * Light list payloads for web clients: only the first image per listing
   * (cards never show more) plus `light: true` so the detail view knows to
   * fetch the full record. Opt-in only — the mobile app opens details
   * straight from list payloads and must keep receiving every image.
   */
  light?: boolean;
  includeShowcase?: boolean;
}

type ListingRow = typeof listings.$inferSelect;
type UserRow = typeof users.$inferSelect;

type MappedReview = {
  id: string;
  authorName: string;
  authorInitials: string;
  rating: number;
  date: string;
  comment: string;
  verifiedRental: boolean;
};

async function fetchSpecsAndReviewsByListing(listingIds: number[], includeReviews = true) {
  const specsByListing = new Map<number, { label: string; value: string }[]>();
  const reviewsByListing = new Map<number, MappedReview[]>();
  if (listingIds.length === 0) return { specsByListing, reviewsByListing };

  const [specRows, reviewRows] = await Promise.all([
    db
      .select()
      .from(listingSpecs)
      .where(inArray(listingSpecs.listingId, listingIds))
      .orderBy(asc(listingSpecs.sortOrder)),
    includeReviews
      ? db
          .select()
          .from(reviews)
          .where(inArray(reviews.listingId, listingIds))
          .orderBy(desc(reviews.createdAt))
      : Promise.resolve([] as (typeof reviews.$inferSelect)[]),
  ]);

  for (const s of specRows) {
    const list = specsByListing.get(s.listingId) ?? [];
    list.push({ label: s.label, value: s.value });
    specsByListing.set(s.listingId, list);
  }

  for (const r of reviewRows) {
    const list = reviewsByListing.get(r.listingId) ?? [];
    list.push({
      id: `rv-${r.id}`,
      authorName: r.authorName,
      authorInitials: r.authorInitials,
      rating: r.rating,
      date: r.dateLabel,
      comment: r.comment,
      verifiedRental: r.verifiedRental,
    });
    reviewsByListing.set(r.listingId, list);
  }

  return { specsByListing, reviewsByListing };
}

function mapListingRow(
  l: ListingRow,
  specsByListing: Map<number, { label: string; value: string }[]>,
  reviewsByListing: Map<number, MappedReview[]>,
  options?: { light?: boolean; trimReviews?: boolean }
) {
  return {
    id: String(l.id),
    title: l.title,
    categoryId: l.categoryId,
    city: l.city,
    neighborhood: l.neighborhood,
    latitude: typeof l.latitude === 'number' ? l.latitude : undefined,
    longitude: typeof l.longitude === 'number' ? l.longitude : undefined,
    priceDaily: Number(l.priceDaily),
    priceWeekly: l.priceWeekly ? Number(l.priceWeekly) : undefined,
    priceMonthly: l.priceMonthly ? Number(l.priceMonthly) : undefined,
    deposit: Number(l.deposit),
    minDays: l.minDays,
    maxDays: l.maxDays,
    condition: l.condition,
    brand: l.brand ?? undefined,
    model: l.model ?? undefined,
    description: l.description,
    specs: specsByListing.get(l.id) ?? [],
    rules: Array.isArray(l.rules) ? l.rules : [],
    deliveryAvailable: l.deliveryAvailable,
    pickupAvailable: l.pickupAvailable,
    images: Array.isArray(l.images)
      ? options?.light
        ? l.images.slice(0, 1)
        : l.images
      : [],
    hasVideo: l.hasVideo,
    artType: l.artType,
    ownerId: String(l.ownerId),
    rating: l.rating,
    reviewCount: l.reviewCount,
    postedAgo: formatRelativeFa(l.createdAt),
    featured: l.featured,
    recommended: l.recommended,
    isNew: l.isNew,
    unavailableDays: Array.isArray(l.unavailableDays) ? l.unavailableDays : [],
    // List payloads never embed review bodies (cards only show the rating
    // scalars; detail screens fetch the detail record). This keeps the
    // heaviest field out of every browse/search/home response.
    reviews: options?.light || options?.trimReviews ? [] : reviewsByListing.get(l.id) ?? [],
    photoCount: Math.max(1, Array.isArray(l.images) ? l.images.length : 1),
    light: options?.light ? true : undefined,
    cancellationPolicy: l.cancellationPolicy,
    requiredDocs: l.requiredDocs,
    guaranteeType: l.guaranteeType,
    lateFeeMultiplier: l.lateFeeMultiplier,
    itemDeclaredValue: Number(l.itemDeclaredValue),
    status: l.status,
    isUrgent: l.isUrgent && (!l.urgentUntil || l.urgentUntil > new Date()),
    isPelle: Boolean(l.pelleUntil && l.pelleUntil > new Date()),
    pelleUntil: l.pelleUntil && l.pelleUntil > new Date() ? l.pelleUntil.toISOString() : undefined,
    ladderCount: l.ladderCount ?? 0,
    ladderedAt: l.ladderedAt ? l.ladderedAt.toISOString() : undefined,
    expiresAt: l.expiresAt ? l.expiresAt.toISOString() : undefined,
    listingFeeAmount: Number(l.listingFeeAmount),
    paymentStatus: l.paymentStatus,
  };
}

function buildMarketplaceOwnersMap(
  ownerRows: UserRow[],
  listingRows: ListingRow[],
  reviewsByListing: Map<number, MappedReview[]>,
  activeCountsByOwner: Map<number, number>
) {
  const listingsByOwner = new Map<number, ListingRow[]>();
  for (const l of listingRows) {
    const owned = listingsByOwner.get(l.ownerId) ?? [];
    owned.push(l);
    listingsByOwner.set(l.ownerId, owned);
  }

  const ownersMap: Record<
    string,
    {
      id: string;
      name: string;
      avatarInitials: string;
      avatarBg: string;
      city: string;
      memberSince: string;
      rating: number;
      reviewCount: number;
      responseTime: string;
      verified: boolean;
      // NOTE: kycStatus / isBlacklisted are intentionally NOT part of the
      // public marketplace payload (admin-only, via /api/admin/overview).
      renterRating?: number;
      renterReviewCount?: number;
      identityVerifiedAt?: string;
      activeListingsCount: number;
      completedRentals: number;
      online: boolean;
    }
  > = {};

  for (const u of ownerRows) {
    const ownerListings = listingsByOwner.get(u.id) ?? [];
    const activeCount = activeCountsByOwner.get(u.id) ?? ownerListings.length;
    const ownerReviews = ownerListings.flatMap((l) => reviewsByListing.get(l.id) ?? []);
    const avgOwnerRating =
      ownerReviews.length > 0
        ? Number(
            (ownerReviews.reduce((sum, rv) => sum + rv.rating, 0) / ownerReviews.length).toFixed(1)
          )
        : ownerListings.length > 0
        ? Number(
            (ownerListings.reduce((sum, l) => sum + l.rating, 0) / ownerListings.length).toFixed(1)
          )
        : 5;
    ownersMap[String(u.id)] = {
      id: String(u.id),
      name: u.fullName,
      avatarInitials: u.avatarInitials,
      avatarBg: u.avatarBg,
      city: u.city,
      memberSince: u.memberSince,
      rating: avgOwnerRating,
      reviewCount: ownerReviews.length,
      responseTime: u.responseTime,
      verified: u.verified,
      renterRating: u.renterRating,
      renterReviewCount: u.renterReviewCount,
      identityVerifiedAt: u.verificationNote ?? undefined,
      activeListingsCount: activeCount,
      completedRentals: u.completedRentals,
      online: true,
    };
  }

  return ownersMap;
}

// Categories and their active counts change rarely but are read on every
// public request; a short in-process TTL keeps browse/search snappy.
const CATEGORIES_CACHE_TTL_MS = 60_000;
let categoriesCache: {
  expiresAt: number;
  rows: (typeof categories.$inferSelect)[];
  countsByCat: Map<string, number>;
} | null = null;

// Per-category active counts, scoped to the selected cities (exact names, no
// neighbours) so each category tile shows what the search will return.
// Key '' = no city filter (all cities).
const categoryCountsCache = new Map<string, { expiresAt: number; counts: Map<string, number> }>();

async function getCategoriesWithCounts(cityNames: string[] = []): Promise<{
  rows: (typeof categories.$inferSelect)[];
  countsByCat: Map<string, number>;
}> {
  const now = Date.now();
  if (!categoriesCache || categoriesCache.expiresAt <= now) {
    const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder));
    categoriesCache = { expiresAt: now + CATEGORIES_CACHE_TTL_MS, rows, countsByCat: new Map() };
  }
  const rows = categoriesCache.rows;
  const key = [...new Set(cityNames)].sort().join('\u0001');
  const hit = categoryCountsCache.get(key);
  if (hit && hit.expiresAt > now) return { rows, countsByCat: hit.counts };
  const counts = await fetchActiveCountsByCategory(cityNames);
  if (categoryCountsCache.size > 200) categoryCountsCache.clear();
  categoryCountsCache.set(key, { expiresAt: now + CATEGORIES_CACHE_TTL_MS, counts });
  return { rows, countsByCat: counts };
}

async function fetchActiveCountsByCategory(cityNames: string[] = []): Promise<Map<string, number>> {
  const rows = await db
    .select({ categoryId: listings.categoryId, value: count() })
    .from(listings)
    .where(
      and(
        eq(listings.status, 'active'),
        sql`(${listings.expiresAt} IS NULL OR ${listings.expiresAt} > NOW())`,
        cityNames.length > 0 ? inArray(listings.city, cityNames) : undefined
      )
    )
    .groupBy(listings.categoryId);
  return new Map(rows.map((r) => [r.categoryId, Number(r.value)]));
}

async function fetchActiveCountsByOwner(ownerIds: number[]): Promise<Map<number, number>> {
  if (ownerIds.length === 0) return new Map<number, number>();
  const rows = await db
    .select({ ownerId: listings.ownerId, value: count() })
    .from(listings)
    .where(and(eq(listings.status, 'active'), inArray(listings.ownerId, ownerIds)))
    .groupBy(listings.ownerId);
  return new Map(rows.map((r) => [r.ownerId, Number(r.value)]));
}

const ACTIVE_URGENT_SQL = sql`(${listings.isUrgent} = true AND (${listings.urgentUntil} IS NULL OR ${listings.urgentUntil} > NOW()))`;
const ACTIVE_PELLE_SQL = sql`(${listings.pelleUntil} IS NOT NULL AND ${listings.pelleUntil} > NOW())`;

function buildMarketplaceConditions(params: MarketplaceQueryParams) {
  const conditions = [eq(listings.status, 'active')];

  // Hide expired listings from public feeds/search while keeping them visible
  // when an owner explicitly fetches their own listings (ownerId set).
  if (params.ownerId === undefined) {
    conditions.push(sql`(${listings.expiresAt} IS NULL OR ${listings.expiresAt} > NOW())`);
  }

  if (params.ids && params.ids.length > 0) {
    conditions.push(inArray(listings.id, params.ids));
  }
  if (params.ownerId !== undefined) {
    conditions.push(eq(listings.ownerId, params.ownerId));
  }
  // Signed-in owners browse the public marketplace without their own ads
  // (like Divar). Explicit id fetches (favorites/own merges, detail) and
  // owner-profile fetches (ownerId set) are unaffected.
  if (
    params.excludeOwnerId !== undefined &&
    params.ownerId === undefined &&
    !(params.ids && params.ids.length > 0)
  ) {
    conditions.push(ne(listings.ownerId, params.excludeOwnerId));
  }
  if (params.excludeId !== undefined) {
    conditions.push(ne(listings.id, params.excludeId));
  }
  const q = params.q?.trim();
  if (q) {
    // Escape LIKE wildcards so user input cannot widen the match.
    const pattern = `%${q.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')}%`;
    const qCondition = or(
      ilike(listings.title, pattern),
      ilike(listings.description, pattern),
      ilike(listings.city, pattern),
      ilike(listings.neighborhood, pattern),
      ilike(listings.brand, pattern)
    );
    if (qCondition) conditions.push(qCondition);
  }
  if (params.category && params.category !== 'all') {
    conditions.push(eq(listings.categoryId, params.category));
  }
  // `city` may hold several names ("مشهد,دهدشت"); "همه شهرها" means no filter.
  const cities = splitCityList(params.city);
  if (cities.length > 0) {
    const names = params.nearby
      ? [...new Set(cities.flatMap((c) => getCityNamesWithin(c)))]
      : cities;
    conditions.push(inArray(listings.city, names));
  }
  if (params.maxPrice !== undefined) {
    conditions.push(lte(listings.priceDaily, params.maxPrice));
  }
  if (params.maxDeposit !== undefined) {
    conditions.push(lte(listings.deposit, params.maxDeposit));
  }
  if (params.condition && params.condition !== 'all') {
    conditions.push(eq(listings.condition, params.condition));
  }
  if (params.rentalUnit === 'weekly') {
    conditions.push(isNotNull(listings.priceWeekly));
  } else if (params.rentalUnit === 'monthly') {
    conditions.push(isNotNull(listings.priceMonthly));
  }
  if (params.availableDate && /^\d{4}-\d{2}-\d{2}$/.test(params.availableDate)) {
    const [y, m, d] = params.availableDate.split('-').map(Number);
    if (Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d)) {
      const now = new Date();
      const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const targetUtc = Date.UTC(y, m - 1, d);
      const dayIndex = Math.round((targetUtc - todayUtc) / 86_400_000);
      if (dayIndex >= 0 && dayIndex <= 30) {
        conditions.push(
          sql`NOT (${listings.unavailableDays} @> ${JSON.stringify([dayIndex])}::jsonb)`
        );
      }
    }
  }
  if (params.verifiedOnly) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM ${users} WHERE ${users.id} = ${listings.ownerId} AND ${users.verified} = true)`
    );
  }
  if (params.sort === 'urgent') {
    conditions.push(ACTIVE_URGENT_SQL);
  } else if (params.sort === 'pelle') {
    conditions.push(ACTIVE_PELLE_SQL);
  } else if (params.sort === 'ladder') {
    conditions.push(isNotNull(listings.ladderedAt));
  }

  return conditions;
}

function buildMarketplaceOrder(sort?: MarketplaceQueryParams['sort'], rentalUnit?: string) {
  const urgentFirstAsc = sql`CASE WHEN ${ACTIVE_URGENT_SQL} THEN 0 ELSE 1 END ASC`;
  const pelleFirstAsc = sql`CASE WHEN ${ACTIVE_PELLE_SQL} THEN 0 ELSE 1 END ASC`;
  // Home & default marketplace priority:
  // 0: urgent + pelle, 1: urgent, 2: pelle, 3: normal (laddered/newest)
  const promotionRankAsc = sql`CASE
    WHEN ${ACTIVE_URGENT_SQL} AND ${ACTIVE_PELLE_SQL} THEN 0
    WHEN ${ACTIVE_URGENT_SQL} THEN 1
    WHEN ${ACTIVE_PELLE_SQL} THEN 2
    ELSE 3
  END ASC`;
  const ladderDesc = sql`COALESCE(${listings.ladderedAt}, ${listings.createdAt}) DESC`;
  const priceAsc =
    rentalUnit === 'weekly'
      ? asc(sql`COALESCE(${listings.priceWeekly}, ${listings.priceDaily} * 7)`)
      : rentalUnit === 'monthly'
      ? asc(sql`COALESCE(${listings.priceMonthly}, ${listings.priceDaily} * 30)`)
      : asc(listings.priceDaily);
  const hasReviewsFirstAsc = sql`CASE WHEN ${listings.reviewCount} > 0 THEN 0 ELSE 1 END ASC`;

  switch (sort) {
    case 'urgent':
      return [pelleFirstAsc, ladderDesc, desc(listings.id)];
    case 'pelle':
      return [urgentFirstAsc, ladderDesc, desc(listings.id)];
    case 'ladder':
      return [desc(listings.ladderedAt), desc(listings.id)];
    case 'newest':
      return [desc(listings.createdAt), desc(listings.id)];
    case 'cheapest':
      return [priceAsc, desc(listings.createdAt), desc(listings.id)];
    case 'popular':
      return [
        desc(listings.reviewCount),
        desc(listings.rating),
        desc(listings.createdAt),
        desc(listings.id),
      ];
    case 'highest-rated':
      return [
        hasReviewsFirstAsc,
        desc(listings.rating),
        desc(listings.reviewCount),
        desc(listings.createdAt),
        desc(listings.id),
      ];
    case 'priority':
    default:
      return [
        promotionRankAsc,
        ladderDesc,
        desc(listings.featured),
        desc(listings.recommended),
        desc(listings.id),
      ];
  }
}

/**
 * Marketplace payload with optional server-side search/filter/sort/pagination.
 *
 * Backward compatibility: when neither `page` nor `limit` is provided the
 * full (filtered) result set is returned, exactly as before this refactor —
 * existing clients (mobile app, smoke test) keep working. Pass `page` and/or
 * `limit` to get a single page plus `pagination` metadata.
 */
export async function getMarketplaceData(params: MarketplaceQueryParams = {}) {
  try {
    const whereClause = and(...buildMarketplaceConditions(params));
    const orderBy = buildMarketplaceOrder(params.sort, params.rentalUnit);

    const paginated = params.page !== undefined || params.limit !== undefined;
    const limit = paginated ? Math.min(100, Math.max(1, params.limit ?? 24)) : undefined;
    const page = Math.max(1, params.page ?? 1);

    const [categoriesData, countRows] = await Promise.all([
      getCategoriesWithCounts(splitCityList(params.city)),
      db.select({ value: count() }).from(listings).where(whereClause),
    ]);
    const { rows: catRows, countsByCat: countByCat } = categoriesData;
    const total = Number(countRows[0]?.value ?? 0);

    const listingRows =
      limit !== undefined
        ? await db
            .select()
            .from(listings)
            .where(whereClause)
            .orderBy(...orderBy)
            .limit(limit)
            .offset((page - 1) * limit)
        : await db.select().from(listings).where(whereClause).orderBy(...orderBy);

    // Scope the remaining queries to the listings actually returned:
    // specs/reviews only for those listings, and user rows only for their
    // owners (plus the demo showcase user). Previously every user, spec and
    // review row in the database was loaded on each public request.
    const listingIds = listingRows.map((l) => l.id);
    const ownerIds = Array.from(new Set(listingRows.map((l) => l.ownerId)));
    const [ownerRows, specsAndReviews, activeCountsByOwner] = await Promise.all([
      db
        .select()
        .from(users)
        .where(
          ownerIds.length > 0
            ? or(inArray(users.id, ownerIds), eq(users.uid, 'seed-demo-user'))
            : eq(users.uid, 'seed-demo-user')
        ),
      fetchSpecsAndReviewsByListing(listingIds, false),
      fetchActiveCountsByOwner(ownerIds),
    ]);
    const { specsByListing, reviewsByListing } = specsAndReviews;

    const ownersMap = buildMarketplaceOwnersMap(
      ownerRows,
      listingRows,
      reviewsByListing,
      activeCountsByOwner
    );

    const mappedListings = listingRows.map((l) =>
      mapListingRow(l, specsByListing, reviewsByListing, {
        light: params.light === true,
        trimReviews: true,
      })
    );

    const mappedCategories = catRows.map((c) => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      iconName: c.iconName,
      count: countByCat.get(c.id) ?? 0,
    }));

    const demoUser = ownerRows.find((u) => u.uid === 'seed-demo-user');
    let showcase = {
      favorites: [] as string[],
      requests: [] as Awaited<ReturnType<typeof getUserRequestsAndNotifications>>['requests'],
      notifications: [] as Awaited<ReturnType<typeof getUserRequestsAndNotifications>>['notifications'],
      conversations: [] as Awaited<ReturnType<typeof getUserConversations>>,
    };

    if (demoUser && params.includeShowcase) {
      const [demoFavs, demoDash, demoConvs] = await Promise.all([
        getFavoriteListingIds(demoUser.id),
        getUserRequestsAndNotifications(demoUser.id),
        getUserConversations(demoUser.id),
      ]);
      showcase = {
        favorites: demoFavs,
        requests: demoDash.requests,
        notifications: demoDash.notifications,
        conversations: demoConvs,
      };
    }

    return {
      categories: mappedCategories,
      owners: ownersMap,
      listings: mappedListings,
      showcase,
      pagination: {
        page,
        limit: limit ?? total,
        total,
        totalPages: limit ? Math.max(1, Math.ceil(total / limit)) : 1,
      },
    };
  } catch (error) {
    handleDbError('getMarketplaceData', error);
  }
}

/**
 * Lightweight ID-only refs for sitemap generation. Deliberately avoids
 * loading full listing rows (including base64 images) the way the bare
 * getMarketplaceData() call used to: sitemap.xml only needs URLs.
 */
export async function getSitemapRefs(): Promise<{
  categoryIds: string[];
  listings: { id: string; updatedAt: Date }[];
  /** Category×city landing-page combos with real inventory (≥3 listings). */
  combos: { categoryId: string; city: string }[];
}> {
  try {
    const [catRows, listingRows, comboRows] = await Promise.all([
      db.select({ id: categories.id }).from(categories).orderBy(asc(categories.sortOrder)),
      db
        .select({ id: listings.id, updatedAt: listings.updatedAt })
        .from(listings)
        .where(
          and(
            eq(listings.status, 'active'),
            sql`(${listings.expiresAt} IS NULL OR ${listings.expiresAt} > NOW())`,
          ),
        )
        .orderBy(asc(listings.id)),
      db
        .select({ categoryId: listings.categoryId, city: listings.city })
        .from(listings)
        .where(
          and(
            eq(listings.status, 'active'),
            sql`(${listings.expiresAt} IS NULL OR ${listings.expiresAt} > NOW())`,
          ),
        )
        .groupBy(listings.categoryId, listings.city)
        .having(sql`count(*) >= 3`)
        .orderBy(desc(count()))
        .limit(2000),
    ]);
    return {
      categoryIds: catRows.map((c) => c.id),
      listings: listingRows.map((l) => ({ id: String(l.id), updatedAt: l.updatedAt })),
      combos: comboRows.map((r) => ({ categoryId: r.categoryId, city: r.city })),
    };
  } catch (error) {
    handleDbError('getSitemapRefs', error);
  }
}

/** Count publicly visible listings (same filters as the marketplace feed). */
export async function countActivePublicListings(params: {
  categoryId?: string;
  city?: string;
}): Promise<number> {
  try {
    const whereClause = and(
      ...buildMarketplaceConditions({ category: params.categoryId, city: params.city })
    );
    const [row] = await db.select({ value: count() }).from(listings).where(whereClause);
    return Number(row?.value ?? 0);
  } catch (error) {
    handleDbError('countActivePublicListings', error);
  }
}

const activePublicListingsWhere = () =>
  and(
    eq(listings.status, 'active'),
    sql`(${listings.expiresAt} IS NULL OR ${listings.expiresAt} > NOW())`
  );

/** Cities with the most active listings in a category (SEO cross-links). */
export async function getTopCitiesForCategory(
  categoryId: string,
  limit = 12
): Promise<{ city: string; count: number }[]> {
  try {
    const rows = await db
      .select({ city: listings.city, value: count() })
      .from(listings)
      .where(and(activePublicListingsWhere(), eq(listings.categoryId, categoryId)))
      .groupBy(listings.city)
      .orderBy(desc(count()))
      .limit(limit);
    return rows.map((r) => ({ city: r.city, count: Number(r.value) }));
  } catch (error) {
    handleDbError('getTopCitiesForCategory', error);
  }
}

/** Categories with the most active listings in a city (SEO cross-links). */
export async function getTopCategoriesForCity(
  city: string,
  limit = 12
): Promise<{ categoryId: string; count: number }[]> {
  try {
    const rows = await db
      .select({ categoryId: listings.categoryId, value: count() })
      .from(listings)
      .where(and(activePublicListingsWhere(), eq(listings.city, city)))
      .groupBy(listings.categoryId)
      .orderBy(desc(count()))
      .limit(limit);
    return rows.map((r) => ({ categoryId: r.categoryId, count: Number(r.value) }));
  } catch (error) {
    handleDbError('getTopCategoriesForCity', error);
  }
}

/** Min/max daily price across publicly visible listings (FAQ price ranges). */
export async function getPriceRangeActiveListings(params: {
  categoryId?: string;
  city?: string;
}): Promise<{ min: number; max: number } | null> {
  try {
    const whereClause = and(
      ...buildMarketplaceConditions({ category: params.categoryId, city: params.city })
    );
    const [row] = await db
      .select({
        min: sql<number | null>`MIN(${listings.priceDaily})`,
        max: sql<number | null>`MAX(${listings.priceDaily})`,
      })
      .from(listings)
      .where(whereClause);
    if (!row || row.min === null || row.max === null) return null;
    return { min: Number(row.min), max: Number(row.max) };
  } catch (error) {
    handleDbError('getPriceRangeActiveListings', error);
  }
}

/** Single active listing with its owner and similar listings (detail view / deep links). */
export async function getListingDetailData(listingId: number) {
  try {
    const [row] = await db
      .select()
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.status, 'active')))
      .limit(1);
    if (!row) return null;

    const orderBy = buildMarketplaceOrder(undefined);
    let similarRows = await db
      .select()
      .from(listings)
      .where(
        and(
          eq(listings.status, 'active'),
          eq(listings.categoryId, row.categoryId),
          ne(listings.id, row.id)
        )
      )
      .orderBy(...orderBy)
      .limit(8);
    if (similarRows.length === 0) {
      similarRows = await db
        .select()
        .from(listings)
        .where(and(eq(listings.status, 'active'), ne(listings.id, row.id)))
        .orderBy(...orderBy)
        .limit(8);
    }

    const allRows = [row, ...similarRows];
    const listingIds = allRows.map((l) => l.id);
    const ownerIds = Array.from(new Set(allRows.map((l) => l.ownerId)));
    const [specsAndReviews, ownerRows, activeCountsByOwner] = await Promise.all([
      fetchSpecsAndReviewsByListing(listingIds),
      db.select().from(users).where(inArray(users.id, ownerIds)),
      fetchActiveCountsByOwner(ownerIds),
    ]);
    const { specsByListing, reviewsByListing } = specsAndReviews;

    return {
      listing: mapListingRow(row, specsByListing, reviewsByListing),
      similarListings: similarRows.map((l) =>
        mapListingRow(l, specsByListing, reviewsByListing, { trimReviews: true })
      ),
      owners: buildMarketplaceOwnersMap(ownerRows, allRows, reviewsByListing, activeCountsByOwner),
    };
  } catch (error) {
    handleDbError('getListingDetailData', error);
  }
}

export async function createListingRecord(
  ownerId: number,
  input: {
    title: string;
    categoryId: string;
    city: string;
    neighborhood: string;
    latitude?: number;
    longitude?: number;
    description: string;
    brand?: string;
    model?: string;
    condition: string;
    priceDaily: number;
    priceWeekly?: number;
    priceMonthly?: number;
    deposit: number;
    minDays: number;
    maxDays: number;
    deliveryAvailable: boolean;
    pickupAvailable: boolean;
    images: string[];
    hasVideo: boolean;
    artType: string;
    rules: string[];
    requiredDocs: string;
    cancellationPolicy: string;
    specs: { label: string; value: string }[];
    guaranteeType?: string;
    lateFeeMultiplier?: number;
    itemDeclaredValue?: number;
  }
) {
  try {
    const [ownerRow] = await db.select().from(users).where(eq(users.id, ownerId)).limit(1);
    if (!ownerRow) throw new Error('USER_NOT_FOUND');
    const blacklisted =
      ownerRow.isBlacklisted || (await isIdentityBlacklisted(ownerRow.phone, ownerRow.nationalCode));
    if (blacklisted) throw new Error('BLACKLISTED');

    const settings = await getMonetizationSettingsRow();
    const isLongTerm = input.specs.some(
      (s) => s.label === 'مدل قیمت‌گذاری' && s.value.includes('ماهانه')
    );
    const feeAmount = isLongTerm
      ? Number(settings.longTermListingFee)
      : input.categoryId === 'real-estate'
      ? Number(settings.shortStayListingFee)
      : Number(settings.itemListingFee);

    const safeImages = input.images.filter(isSafeImageUrl).slice(0, 8);
    const moderation = evaluateListingModeration(
      {
        title: input.title,
        description: input.description,
        priceDaily: input.priceDaily,
        deposit: input.deposit,
        imagesCount: safeImages.length,
        rules: input.rules,
      },
      settings.bannedKeywords
    );

    const usedFreeListingRows = await db
      .select({ total: count() })
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.userId, ownerId),
          eq(paymentOrders.orderType, 'listing_fee'),
          eq(paymentOrders.paymentMethod, 'free_quota'),
          isNull(paymentOrders.couponCode),
          inArray(paymentOrders.status, ['paid', 'waived'])
        )
      );
    const usedFreeListingCount = Number(usedFreeListingRows[0]?.total ?? 0);
    const listingQuota = getRemainingListingFreeCount({
      userCreatedAt: ownerRow.createdAt,
      freeListingDays: settings.freeListingDays,
      freeListingMaxCount: settings.freeListingMaxCount,
      usedFreeListingCount,
    });
    // `let` on purpose: eligibility and credit are re-checked under a row
    // lock inside the transaction below, because parallel creations must
    // not be able to claim the free first listing (or spend one ad credit)
    // more than once based on these pre-transaction reads.
    let eligibleFirstMonthFree = listingQuota.eligible;
    let hasCredit = ownerRow.adCreditBalance > 0;
    let needsPayment = settings.requirePaymentBeforePublish && !eligibleFirstMonthFree && !hasCredit;
    const canAutoPublishTrusted =
      Boolean(settings.autoApproveVerifiedUsers) &&
      Boolean(ownerRow.verified) &&
      moderation.eligibleForAutoApprove;
    const needsAdminReview =
      moderation.blockedByKeywords || (Boolean(settings.requireAdminApproval) && !canAutoPublishTrusted);

    let initialStatus = needsPayment
      ? 'pending_payment'
      : needsAdminReview
      ? 'pending_review'
      : 'active';
    let paymentStatus = eligibleFirstMonthFree || hasCredit ? 'waived' : needsPayment ? 'pending_payment' : 'paid';
    const now = new Date();
    const validityDays = Math.max(7, settings.listingValidityDays || 30);
    let expiresAt =
      needsPayment || needsAdminReview
        ? null
        : new Date(now.getTime() + validityDays * 86_400_000);

    const slug = `lst-${Date.now()}-${randomBytes(4).toString('hex')}`;
    // Listing + specs + credit debit + ledger order + notifications are one
    // atomic unit: a failure midway must not leave a listing without its
    // invoice/credit bookkeeping (or charge credit for a failed insert).
    let created!: ListingRow;
    let createdOrder!: typeof paymentOrders.$inferSelect;
    await db.transaction(async (tx) => {
      // Re-check free-quota eligibility and ad-credit balance under the
      // owner row lock, then derive status/payment fields from the locked
      // values: concurrent creations by the same user are serialized here,
      // so the free listing and each credit can only be spent once.
      const [lockedOwner] = await tx
        .select({ adCreditBalance: users.adCreditBalance })
        .from(users)
        .where(eq(users.id, ownerId))
        .for('update');
      const [lockedUsedRows] = await tx
        .select({ total: count() })
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userId, ownerId),
            eq(paymentOrders.orderType, 'listing_fee'),
            eq(paymentOrders.paymentMethod, 'free_quota'),
            isNull(paymentOrders.couponCode),
            inArray(paymentOrders.status, ['paid', 'waived'])
          )
        );
      eligibleFirstMonthFree = getRemainingListingFreeCount({
        userCreatedAt: ownerRow.createdAt,
        freeListingDays: settings.freeListingDays,
        freeListingMaxCount: settings.freeListingMaxCount,
        usedFreeListingCount: Number(lockedUsedRows?.total ?? 0),
      }).eligible;
      hasCredit = Number(lockedOwner?.adCreditBalance ?? 0) > 0;
      needsPayment = settings.requirePaymentBeforePublish && !eligibleFirstMonthFree && !hasCredit;
      initialStatus = needsPayment
        ? 'pending_payment'
        : needsAdminReview
        ? 'pending_review'
        : 'active';
      paymentStatus = eligibleFirstMonthFree || hasCredit ? 'waived' : needsPayment ? 'pending_payment' : 'paid';
      expiresAt =
        needsPayment || needsAdminReview
          ? null
          : new Date(now.getTime() + validityDays * 86_400_000);

      const [row] = await tx
        .insert(listings)
        .values({
          slug,
          ownerId,
          categoryId: input.categoryId,
          title: input.title,
          description: input.description,
          city: input.city,
          neighborhood: input.neighborhood,
          latitude: typeof input.latitude === 'number' && Number.isFinite(input.latitude) ? input.latitude : null,
          longitude: typeof input.longitude === 'number' && Number.isFinite(input.longitude) ? input.longitude : null,
          brand: input.brand ?? null,
          model: input.model ?? null,
          condition: input.condition,
          priceDaily: input.priceDaily,
          priceWeekly: input.priceWeekly ?? null,
          priceMonthly: input.priceMonthly ?? null,
          deposit: input.deposit,
          minDays: input.minDays,
          maxDays: input.maxDays,
          deliveryAvailable: input.deliveryAvailable,
          pickupAvailable: input.pickupAvailable,
          images: safeImages,
          hasVideo: input.hasVideo,
          artType: input.artType,
          rules: input.rules,
          requiredDocs: input.requiredDocs,
          cancellationPolicy: input.cancellationPolicy,
          guaranteeType: input.guaranteeType?.trim() || 'ودیعه نقدی',
          lateFeeMultiplier: Math.max(1, Math.min(3, Number(input.lateFeeMultiplier) || 1.5)),
          itemDeclaredValue: Math.max(0, Number(input.itemDeclaredValue) || 0),
          isNew: true,
          status: initialStatus,
          paymentStatus,
          listingFeeAmount: eligibleFirstMonthFree ? 0 : feeAmount,
          expiresAt,
        })
        .returning();
      created = row;

      if (input.specs.length > 0) {
        await tx.insert(listingSpecs).values(
          input.specs
            .filter((s) => s.label.trim() && s.value.trim())
            .map((s, idx) => ({
              listingId: created.id,
              label: s.label.trim(),
              value: s.value.trim(),
              sortOrder: idx + 1,
            }))
        );
      }

      if (hasCredit && !eligibleFirstMonthFree) {
        await tx
          .update(users)
          .set({ adCreditBalance: sql`GREATEST(0, ${users.adCreditBalance} - 1)` })
          .where(eq(users.id, ownerId));
      }

      // Create revenue ledger invoice record
      const orderCode = makeOrderCode();
      const [orderRow] = await tx
        .insert(paymentOrders)
        .values({
          orderCode,
          userId: ownerId,
          listingId: created.id,
          orderType: 'listing_fee',
          amount: eligibleFirstMonthFree || hasCredit ? 0 : feeAmount,
          status: eligibleFirstMonthFree || hasCredit ? 'waived' : needsPayment ? 'pending' : 'waived',
          paymentMethod: eligibleFirstMonthFree || hasCredit ? 'free_quota' : needsPayment ? 'manual_card' : 'admin_waived',
          paidAt: needsPayment ? null : now,
        })
        .returning();
      createdOrder = orderRow;

      await tx.insert(notifications).values({
        userId: ownerId,
        title: needsPayment
          ? `آگهی «${created.title}» در انتظار پرداخت هزینه ثبت`
          : needsAdminReview
          ? `آگهی «${created.title}» در صف بررسی ۱ تا ۲۴ ساعته`
          : `آگهی «${created.title}» منتشر شد`,
        description: needsPayment
          ? `برای ارسال آگهی به مرحله بررسی، هزینه ثبت (${feeAmount.toLocaleString('fa-IR')} تومان) را در بخش «مالی و ارتقا» به صورت پرداخت آنلاین یا کارت‌به‌کارت تسویه کنید. پس از تأیید پرداخت، آگهی بین ۱ تا ۲۴ ساعت از نظر تطابق با قوانین و ضوابط پلتفرم بررسی و منتشر می‌شود. کد سفارش: ${orderCode}`
          : needsAdminReview
          ? eligibleFirstMonthFree
            ? 'آگهی شما با استفاده از امتیاز ثبت رایگان ماه اول ثبت شد و بین ۱ تا ۲۴ ساعت آینده از نظر تطابق با قوانین و ضوابط سایت اجاره بررسی و در صورت تأیید منتشر خواهد شد.'
            : 'آگهی شما با موفقیت ثبت شد و بین ۱ تا ۲۴ ساعت آینده از نظر تطابق با قوانین و ضوابط سایت اجاره بررسی و در صورت تأیید منتشر خواهد شد.'
          : eligibleFirstMonthFree
          ? `آگهی شما با استفاده از امتیاز ثبت رایگان ماه اول منتشر شد و تا ${validityDays.toLocaleString('fa-IR')} روز فعال است. (تمدید و ارتقاها شامل هزینه هستند.)`
          : `آگهی شما در ${created.city} (${created.neighborhood}) در نتایج جستجو نمایش داده می‌شود.`,
        type: needsPayment ? 'payment' : 'system',
      });

      if (initialStatus === 'pending_review') {
        const admins = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.isAdmin, true));
        for (const admin of admins) {
          if (admin.id === ownerId) continue;
          await tx.insert(notifications).values({
            userId: admin.id,
            title: 'آگهی جدید در انتظار بررسی (۱ تا ۲۴ ساعت)',
            description: `آگهی «${created.title}» توسط ${ownerRow.fullName} ثبت شد و منتظر بررسی ضوابط و قوانین در پنل مدیریت است.`,
            type: 'safety',
          });
        }
      }
    });

    void dispatchSmsNotification({
      userId: ownerId,
      listingId: created.id,
      eventType: 'listing_created',
      message: needsPayment
        ? `اجاره: آگهی «${created.title.slice(0, 45)}» ثبت شد و منتظر پرداخت هزینه ثبت (${feeAmount.toLocaleString('fa-IR')} تومان) است.`
        : needsAdminReview
        ? `اجاره: آگهی «${created.title.slice(0, 45)}» ثبت شد و در صف بررسی مدیر قرار گرفت.`
        : `اجاره: آگهی «${created.title.slice(0, 45)}» با موفقیت منتشر شد.`,
      patternArgs: [
        created.title.slice(0, 45),
        needsPayment ? 'در انتظار پرداخت' : needsAdminReview ? 'در صف بررسی' : 'منتشر شد',
      ],
    });

    return {
      ...created,
      order: createdOrder
        ? {
            id: String(createdOrder.id),
            orderCode: createdOrder.orderCode,
            amount: Number(createdOrder.amount),
            status: createdOrder.status,
          }
        : null,
    };
  } catch (error) {
    if (error instanceof Error && (error.message === 'BLACKLISTED' || error.message === 'USER_NOT_FOUND')) {
      throw error;
    }
    handleDbError('createListingRecord', error);
  }
}

export async function updateListingForOwner(
  listingId: number,
  ownerId: number,
  patch: {
    title?: string;
    description?: string;
    priceDaily?: number;
    deposit?: number;
    city?: string;
    neighborhood?: string;
    status?: 'active' | 'paused';
  }
) {
  try {
    const [existing] = await db
      .select()
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.ownerId, ownerId)))
      .limit(1);
    if (!existing) return null;

    const hasContentEdit =
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.priceDaily !== undefined ||
      patch.deposit !== undefined ||
      patch.city !== undefined ||
      patch.neighborhood !== undefined;

    // The next status is decided inside the transaction from the locked
    // row below (never from this pre-read): a deleted listing must stay
    // deleted (owners must not resurrect their own — or an admin's —
    // removed listings, let alone ones with no expiry), pending_payment /
    // pending_review / rejected / expired listings can never be
    // force-activated by their owner, and 'active' may only be restored
    // by resuming a paused, already-settled, unexpired listing.

    const updated = await db.transaction(async (tx) => {
      // Lock the row so concurrent edits cannot slip past the per-listing
      // edit cap. The cap (max MAX_LISTING_OWNER_EDITS content edits per
      // listing) applies only after publication: while the listing is still
      // in its registration stages (draft / pending_payment / pending_review
      // / rejected) edits are unlimited and not counted. Status-only toggles
      // (pause/resume) never consume an edit.
      const [current] = await tx
        .select()
        .from(listings)
        .where(and(eq(listings.id, listingId), eq(listings.ownerId, ownerId)))
        .for('update');
      if (!current) return null;

      let nextStatus = current.status;
      let shouldClearRejection = false;
      let resubmittedForReview = false;
      if (current.status === 'deleted') {
        nextStatus = 'deleted';
      } else if (current.status === 'rejected' && hasContentEdit) {
        nextStatus = 'pending_review';
        shouldClearRejection = true;
        resubmittedForReview = true;
      } else if (patch.status !== undefined) {
        if (patch.status === 'paused' && (current.status === 'active' || current.status === 'paused')) {
          nextStatus = 'paused';
        } else if (patch.status === 'active' && current.status === 'paused') {
          const settled = current.paymentStatus === 'paid' || current.paymentStatus === 'waived';
          const notExpired = !current.expiresAt || current.expiresAt > new Date();
          nextStatus = settled && notExpired ? 'active' : current.status;
        }
        // Every other owner-requested status change is ignored: the
        // current status is preserved.
      }

      const countsTowardCap = hasContentEdit && !isPrePublishListingStatus(current.status);
      if (countsTowardCap && current.ownerEditCount >= MAX_LISTING_OWNER_EDITS) {
        throw new ListingEditLimitError(listingId, current.ownerEditCount);
      }

      const [row] = await tx
        .update(listings)
        .set({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.priceDaily !== undefined ? { priceDaily: patch.priceDaily } : {}),
          ...(patch.deposit !== undefined ? { deposit: patch.deposit } : {}),
          ...(patch.city !== undefined ? { city: patch.city } : {}),
          ...(patch.neighborhood !== undefined ? { neighborhood: patch.neighborhood } : {}),
          ...(countsTowardCap ? { ownerEditCount: current.ownerEditCount + 1 } : {}),
          status: nextStatus,
          ...(shouldClearRejection ? { rejectionReason: null, reviewedAt: null } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(listings.id, listingId), eq(listings.ownerId, ownerId)))
        .returning();

      if (resubmittedForReview && row) {
        await tx.insert(notifications).values({
          userId: ownerId,
          title: `آگهی «${row.title}» مجدداً ارسال شد`,
          description: 'ویرایش‌های شما ذخیره شد و آگهی دوباره در صف بررسی مدیر قرار گرفت.',
          type: 'system',
        });
        const admins = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.isAdmin, true));
        for (const admin of admins) {
          if (admin.id === ownerId) continue;
          await tx.insert(notifications).values({
            userId: admin.id,
            title: 'ارسال مجدد آگهی برای تأیید',
            description: `آگهی «${row.title}» پس از اصلاح توسط مالک مجدداً منتظر بررسی است.`,
            type: 'safety',
          });
        }
      }

      return row;
    });

    return updated ?? null;
  } catch (error) {
    if (error instanceof ListingEditLimitError) throw error;
    handleDbError('updateListingForOwner', error);
  }
}

export async function deleteListingForOwner(listingId: number, ownerId: number) {
  try {
    // Soft delete ('deleted' status): preserves rental requests,
    // conversations/messages and reviews as dispute evidence instead of
    // cascading hard deletes. Marketplace/admin/owner queries exclude it.
    const deleted = await db
      .update(listings)
      .set({ status: 'deleted', updatedAt: new Date() })
      .where(
        and(
          eq(listings.id, listingId),
          eq(listings.ownerId, ownerId),
          ne(listings.status, 'deleted')
        )
      )
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    handleDbError('deleteListingForOwner', error);
  }
}

export async function createReviewRecord(
  listingId: number,
  author: { id: number; fullName: string; avatarInitials: string },
  input: { rating: number; comment: string }
) {
  try {
    const [item] = await db.select().from(listings).where(eq(listings.id, listingId));
    if (!item || item.status === 'deleted') return null;

    const priorRental = await db
      .select({ id: rentalRequests.id })
      .from(rentalRequests)
      .where(
        and(
          eq(rentalRequests.listingId, listingId),
          eq(rentalRequests.renterId, author.id),
          inArray(rentalRequests.status, ['تایید شده', 'در حال اجاره', 'پایان‌یافته'])
        )
      )
      .limit(1);

    const dateLabel = new Date().toLocaleDateString('fa-IR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const { created, avgRating, reviewCount } = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(reviews)
        .values({
          listingId,
          authorId: author.id,
          authorName: author.fullName,
          authorInitials: author.avatarInitials,
          rating: input.rating,
          comment: input.comment.trim(),
          verifiedRental: priorRental.length > 0,
          dateLabel,
        })
        .returning();

      // Recompute listing average rating and review count from the
      // transaction's own view (includes the just-inserted review).
      const allReviews = await tx
        .select({ rating: reviews.rating })
        .from(reviews)
        .where(eq(reviews.listingId, listingId));
      const count = allReviews.length;
      const avg =
        count > 0
          ? Number((allReviews.reduce((sum, r) => sum + Number(r.rating), 0) / count).toFixed(1))
          : 5;

      await tx
        .update(listings)
        .set({ rating: avg, reviewCount: count, updatedAt: new Date() })
        .where(eq(listings.id, listingId));

      if (item.ownerId !== author.id) {
        await tx.insert(notifications).values({
          userId: item.ownerId,
          title: `نظر جدید روی «${item.title}»`,
          description: `${author.fullName} امتیاز ${input.rating.toLocaleString('fa-IR')} ثبت کرد: ${input.comment.trim().slice(0, 90)}`,
          type: 'system',
        });
      }

      return { created: row, avgRating: avg, reviewCount: count };
    });

    return {
      review: {
        id: `rv-${created.id}`,
        authorName: created.authorName,
        authorInitials: created.authorInitials,
        rating: created.rating,
        date: created.dateLabel,
        comment: created.comment,
        verifiedRental: created.verifiedRental,
      },
      rating: avgRating,
      reviewCount,
    };
  } catch (error) {
    handleDbError('createReviewRecord', error);
  }
}

export async function getFavoriteListingIds(userId: number): Promise<string[]> {
  try {
    const rows = await db
      .select({ listingId: favorites.listingId })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return rows.map((r) => String(r.listingId));
  } catch (error) {
    handleDbError('getFavoriteListingIds', error);
  }
}

export async function toggleFavoriteRecord(userId: number, listingId: number) {
  try {
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)));

    if (existing.length > 0) {
      await db
        .delete(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)));
      return { favorited: false };
    }

    await db.insert(favorites).values({ userId, listingId });
    return { favorited: true };
  } catch (error) {
    handleDbError('toggleFavoriteRecord', error);
  }
}

export async function createRentalRequestRecord(
  renterId: number,
  input: {
    listingId: number;
    startDateLabel: string;
    endDateLabel: string;
    days: number;
    notes?: string;
  }
) {
  try {
    const [item] = await db.select().from(listings).where(eq(listings.id, input.listingId));
    if (!item || item.status === 'deleted') return null;

    // Prevent blacklisted users from creating rental requests
    const [renterRow] = await db.select().from(users).where(eq(users.id, renterId)).limit(1);
    if (
      renterRow &&
      (renterRow.isBlacklisted ||
        (await isIdentityBlacklisted(renterRow.phone, renterRow.nationalCode)))
    ) {
      throw new Error('BLACKLISTED');
    }

    // Prevent owners from sending a rental request for their own listing
    if (item.ownerId === renterId) {
      throw new Error('SELF_REQUEST');
    }

    // Prevent the same user from submitting duplicate/overlapping requests for the same item on overlapping dates.
    const existingActiveRequests = await db
      .select({
        id: rentalRequests.id,
        startDateLabel: rentalRequests.startDateLabel,
        endDateLabel: rentalRequests.endDateLabel,
        status: rentalRequests.status,
      })
      .from(rentalRequests)
      .where(
        and(
          eq(rentalRequests.listingId, item.id),
          eq(rentalRequests.renterId, renterId),
          inArray(rentalRequests.status, ['در انتظار تایید', 'تایید شده', 'در حال اجاره'])
        )
      );

    for (const existing of existingActiveRequests) {
      if (
        doRentalDateRangesOverlap(
          input.startDateLabel,
          input.endDateLabel,
          existing.startDateLabel,
          existing.endDateLabel
        )
      ) {
        throw new Error('DUPLICATE_DATE_REQUEST');
      }
    }

    // Server-authoritative cost calculation (Divar-style: 0% commission from renters; revenue comes from listing fees)
    const safeDays = Math.max(item.minDays, Math.min(1825, input.days));
    const itemSpecs = await db
      .select({ label: listingSpecs.label, value: listingSpecs.value })
      .from(listingSpecs)
      .where(eq(listingSpecs.listingId, item.id));
    const pricingModeSpec = itemSpecs.find((s) => s.label === 'مدل قیمت‌گذاری');
    const hay = `${item.title} ${item.description}`;
    const shortStayKeywords = ['سوئیت', 'سوییت', 'اتاق', 'ویلا', 'اقامتگاه', 'بوم‌گردی', 'کلبه', 'پانسیون', 'هتل'];
    const longTermKeywords = ['خانه', 'خونه', 'آپارتمان', 'زمین', 'مغازه', 'دفتر', 'اداری', 'انبار', 'سوله', 'تجاری', 'باغ', 'واحد مسکونی'];
    const isLongTerm = pricingModeSpec
      ? pricingModeSpec.value.includes('ماهانه')
      : item.categoryId === 'real-estate' &&
        !shortStayKeywords.some((kw) => hay.includes(kw)) &&
        longTermKeywords.some((kw) => hay.includes(kw));
    const effectiveMonthly =
      item.priceMonthly && Number(item.priceMonthly) > 0
        ? Number(item.priceMonthly)
        : Number(item.priceDaily) * 30;
    let rentalFee = safeDays * Number(item.priceDaily);
    if (safeDays > 365 && (isLongTerm || item.priceMonthly)) {
      const years = Math.floor(safeDays / 365);
      const remDays = safeDays % 365;
      const remMonths = Math.floor(remDays / 30);
      const remExtraDays = remDays % 30;
      const perDayRem = isLongTerm ? Math.round(effectiveMonthly / 30) : Number(item.priceDaily);
      rentalFee =
        years * (effectiveMonthly * 12) + remMonths * effectiveMonthly + remExtraDays * perDayRem;
    } else if (isLongTerm) {
      const months = Math.floor(safeDays / 30);
      const remDays = safeDays % 30;
      rentalFee = months * effectiveMonthly + Math.round((remDays / 30) * effectiveMonthly);
    } else if (safeDays >= 30 && item.priceMonthly) {
      rentalFee =
        Math.floor(safeDays / 30) * Number(item.priceMonthly) +
        (safeDays % 30) * Number(item.priceDaily);
    } else if (safeDays >= 7 && item.priceWeekly) {
      rentalFee =
        Math.floor(safeDays / 7) * Number(item.priceWeekly) +
        (safeDays % 7) * Number(item.priceDaily);
    }
    const serviceFee = 0;
    const deposit = Number(item.deposit);
    const totalEstimated = rentalFee + deposit;

    const contractCode = `EJ-${Date.now().toString().slice(-6)}-${randomBytes(2).toString('hex').toUpperCase()}`;
    const lateFeePerDay = Math.round(
      (isLongTerm ? Math.round(effectiveMonthly / 30) : Number(item.priceDaily)) *
        (Number(item.lateFeeMultiplier) || 1.5)
    );
    const guaranteeNote = item.guaranteeType || 'ودیعه نقدی قابل بازگشت';

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(rentalRequests)
        .values({
          listingId: item.id,
          renterId,
          ownerId: item.ownerId,
          startDateLabel: input.startDateLabel,
          endDateLabel: input.endDateLabel,
          days: safeDays,
          rentalFee,
          serviceFee,
          deposit,
          totalEstimated,
          status: 'در انتظار تایید',
          notes: input.notes ?? null,
          contractCode,
          guaranteeNote,
          lateFeePerDay,
        })
        .returning();

      // Notify both parties cleanly
      await tx.insert(notifications).values([
        {
          userId: item.ownerId,
          title: `درخواست اجاره جدید برای «${item.title}»`,
          description: `بازه ${input.startDateLabel} تا ${input.endDateLabel} (${safeDays.toLocaleString('fa-IR')} روز) · کد قرارداد ${contractCode} منتظر بررسی شماست.`,
          type: 'request',
        },
        {
          userId: renterId,
          title: 'درخواست اجاره و رسید دیجیتال ثبت شد',
          description: `درخواست شما برای «${item.title}» با کد قرارداد ${contractCode} در انتظار تایید مالک است.`,
          type: 'request',
        },
      ]);

      return row;
    });

    return {
      ...created,
      listingTitle: item.title,
      listingImage: Array.isArray(item.images) ? item.images[0] ?? '' : '',
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'SELF_REQUEST' ||
        error.message === 'BLACKLISTED' ||
        error.message === 'DUPLICATE_DATE_REQUEST')
    ) {
      throw error;
    }
    handleDbError('createRentalRequestRecord', error);
  }
}

export async function getUserRequestsAndNotifications(userId: number) {
  try {
    const [reqRows, notifRows] = await Promise.all([
      db
        .select()
        .from(rentalRequests)
        .where(or(eq(rentalRequests.renterId, userId), eq(rentalRequests.ownerId, userId)))
        .orderBy(desc(rentalRequests.createdAt)),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt)),
    ]);

    // Scope counterparty/listing lookups to this user's requests instead of
    // loading every user and listing row in the database.
    const listingIds = Array.from(new Set(reqRows.map((r) => r.listingId)));
    const counterpartyIds = Array.from(
      new Set(reqRows.map((r) => (r.ownerId === userId ? r.renterId : r.ownerId)))
    );
    const currentPeriodKey = getJalaliYearMonthKey(new Date());
    const commissionOrderIds = Array.from(
      new Set(
        reqRows
          .map((r) => r.commissionOrderId)
          .filter((v): v is number => typeof v === 'number' && v > 0)
      )
    );
    const [userRows, listingRows, renterRevRows, monthlyStatRows, commissionOrderRows, settings] =
      await Promise.all([
        counterpartyIds.length > 0
          ? db
              .select({
                id: users.id,
                fullName: users.fullName,
                verified: users.verified,
                renterRating: users.renterRating,
                renterReviewCount: users.renterReviewCount,
              })
              .from(users)
              .where(inArray(users.id, counterpartyIds))
          : [],
        listingIds.length > 0
          ? db
              .select({
                id: listings.id,
                title: listings.title,
                images: listings.images,
                guaranteeType: listings.guaranteeType,
                ownerId: listings.ownerId,
              })
              .from(listings)
              .where(inArray(listings.id, listingIds))
          : [],
        reqRows.length > 0
          ? db
              .select({ requestId: renterReviews.requestId })
              .from(renterReviews)
              .where(
                inArray(
                  renterReviews.requestId,
                  reqRows.map((r) => r.id)
                )
              )
          : [],
        listingIds.length > 0
          ? db
              .select({
                listingId: listingMonthlyRentalStats.listingId,
                approvedCount: listingMonthlyRentalStats.approvedCount,
              })
              .from(listingMonthlyRentalStats)
              .where(
                and(
                  inArray(listingMonthlyRentalStats.listingId, listingIds),
                  eq(listingMonthlyRentalStats.periodKey, currentPeriodKey)
                )
              )
          : [],
        commissionOrderIds.length > 0
          ? db
              .select({ id: paymentOrders.id, orderCode: paymentOrders.orderCode })
              .from(paymentOrders)
              .where(inArray(paymentOrders.id, commissionOrderIds))
          : [],
        getMonetizationSettingsRow(),
      ]);

    const userMap = new Map<number, (typeof userRows)[number]>(
      userRows.map((u) => [u.id, u] as [number, (typeof userRows)[number]])
    );
    const listingMap = new Map<number, (typeof listingRows)[number]>(
      listingRows.map((l) => [l.id, l] as [number, (typeof listingRows)[number]])
    );
    const reviewedRequestIds = new Set(renterRevRows.map((r) => r.requestId));
    const monthlyApprovedMap = new Map<number, number>(
      monthlyStatRows.map((s) => [s.listingId, Number(s.approvedCount ?? 0)] as [number, number])
    );
    const commissionOrderCodeMap = new Map<number, string>(
      commissionOrderRows.map((o) => [o.id, o.orderCode] as [number, string])
    );
    const freeMonthlyApprovedLimit =
      settings.freeApprovedRentalsPerMonth ?? DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH;
    const commissionPercent =
      settings.rentalCommissionPercent ?? DEFAULT_RENTAL_COMMISSION_PERCENT;
    // Free approved-rental quota is per OWNER across all their listings.
    const ownerMonthlyApprovedTotal = listingRows
      .filter((l) => l.ownerId === userId)
      .reduce((sum, l) => sum + (monthlyApprovedMap.get(l.id) ?? 0), 0);

    const mappedRequests = reqRows.map((r) => {
      const l = listingMap.get(r.listingId);
      const isOwner = r.ownerId === userId;
      const other = userMap.get(isOwner ? r.renterId : r.ownerId);
      return {
        id: String(r.id),
        listingId: String(r.listingId),
        listingTitle: l?.title ?? 'کالا',
        listingImage: l && Array.isArray(l.images) ? l.images[0] ?? '' : '',
        startDateLabel: r.startDateLabel,
        endDateLabel: r.endDateLabel,
        days: r.days,
        rentalFee: Number(r.rentalFee),
        deposit: Number(r.deposit),
        totalEstimated: Number(r.totalEstimated),
        status: r.status,
        roleView: isOwner ? 'owner' : 'renter',
        counterpartyName: other?.fullName ?? 'کاربر',
        counterpartyVerified: Boolean(other?.verified),
        counterpartyRenterRating: other?.renterRating ?? 5,
        counterpartyRenterReviewCount: other?.renterReviewCount ?? 0,
        createdAt: formatRelativeFa(r.createdAt),
        contractCode: r.contractCode ?? `EJ-${r.id}`,
        guaranteeNote: r.guaranteeNote ?? l?.guaranteeType ?? 'ودیعه نقدی',
        lateFeePerDay: Number(r.lateFeePerDay ?? 0),
        handoverPhotos: Array.isArray(r.handoverPhotos) ? r.handoverPhotos : [],
        handoverNote: r.handoverNote ?? undefined,
        handoverConfirmedByOwner: Boolean(r.handoverConfirmedByOwner),
        handoverConfirmedByRenter: Boolean(r.handoverConfirmedByRenter),
        handoverConfirmedAt: r.handoverConfirmedAt ? formatRelativeFa(r.handoverConfirmedAt) : undefined,
        returnPhotos: Array.isArray(r.returnPhotos) ? r.returnPhotos : [],
        returnNote: r.returnNote ?? undefined,
        returnConfirmedByOwner: Boolean(r.returnConfirmedByOwner),
        returnConfirmedByRenter: Boolean(r.returnConfirmedByRenter),
        returnConfirmedAt: r.returnConfirmedAt ? formatRelativeFa(r.returnConfirmedAt) : undefined,
        extensionRequestedDays: r.extensionRequestedDays ?? undefined,
        extensionStatus: r.extensionStatus as 'none' | 'pending' | 'approved' | 'rejected',
        reminderSent: Boolean(r.reminderSent),
        renterReviewed: reviewedRequestIds.has(r.id),
        approvedAt: r.approvedAt ? r.approvedAt.toLocaleDateString('fa-IR') : undefined,
        commissionAmount: Number(r.commissionAmount ?? 0),
        commissionStatus: (r.commissionStatus ?? 'none') as 'none' | 'pending_payment' | 'paid' | 'waived',
        commissionOrderCode: r.commissionOrderId
          ? commissionOrderCodeMap.get(r.commissionOrderId) ?? undefined
          : undefined,
        // Transparent invoice breakdown (rental amount is `rentalFee` above).
        appliedCommissionPercent: Number(r.commissionPercent ?? 0),
        renterCommissionAmount: Number(r.renterCommissionAmount ?? 0),
        renterCommissionPercent: Number(r.renterCommissionPercent ?? 0),
        ...(isOwner
          ? {
              monthlyApprovedCount: ownerMonthlyApprovedTotal,
              freeMonthlyApprovedLimit,
              commissionPercent,
            }
          : {}),
      };
    });

    const mappedNotifications = notifRows.map((n) => ({
      id: String(n.id),
      title: n.title,
      description: n.description,
      timeAgo: formatRelativeFa(n.createdAt),
      read: n.read,
      type: n.type,
    }));

    return { requests: mappedRequests, notifications: mappedNotifications };
  } catch (error) {
    handleDbError('getUserRequestsAndNotifications', error);
  }
}

export async function updateRequestStatusAuthorized(
  requestId: number,
  userId: number,
  nextStatus: string
) {
  try {
    const [existing] = await db
      .select()
      .from(rentalRequests)
      .where(eq(rentalRequests.id, requestId));
    if (!existing) return null;

    const isOwner = existing.ownerId === userId;
    const isRenter = existing.renterId === userId;
    if (!isOwner && !isRenter) {
      throw new Error('FORBIDDEN');
    }

    const allowedByOwner: Record<string, string[]> = {
      'در انتظار تایید': ['تایید شده', 'لغو شده'],
      'تایید شده': ['در حال اجاره', 'لغو شده'],
      'در حال اجاره': ['پایان‌یافته'],
    };
    const allowedByRenter: Record<string, string[]> = {
      'در انتظار تایید': ['لغو شده'],
    };

    const allowedNext = isOwner
      ? allowedByOwner[existing.status] ?? []
      : allowedByRenter[existing.status] ?? [];

    if (!allowedNext.includes(nextStatus)) {
      throw new Error('INVALID_TRANSITION');
    }

    const isOwnerApproving =
      isOwner && existing.status === 'در انتظار تایید' && nextStatus === 'تایید شده';
    const settings = isOwnerApproving ? await getMonetizationSettingsRow() : null;
    const now = new Date();
    const periodKey = getJalaliYearMonthKey(now);

    const txResult = await db.transaction(async (tx) => {
      let appliedCommissionPercent: number | null = null;
      if (isOwnerApproving && settings) {
        // Monthly free quota is per OWNER (across all their listings):
        // lock the owner's own listing stat rows for this Jalali month.
        let currentApprovedCount = 0;
        const ownerListingRows = await tx
          .select({ id: listings.id })
          .from(listings)
          .where(eq(listings.ownerId, existing.ownerId));
        const ownerListingIds = ownerListingRows.map((l) => l.id);
        if (ownerListingIds.length > 0) {
          await tx
            .insert(listingMonthlyRentalStats)
            .values(
              ownerListingIds.map((listingId) => ({
                listingId,
                periodKey,
                approvedCount: 0,
                updatedAt: now,
              }))
            )
            .onConflictDoNothing();
          await tx
            .select({ id: listingMonthlyRentalStats.id })
            .from(listingMonthlyRentalStats)
            .where(
              and(
                inArray(listingMonthlyRentalStats.listingId, ownerListingIds),
                eq(listingMonthlyRentalStats.periodKey, periodKey)
              )
            )
            .for('update');
          const [currentStatRow] = await tx
            .select({
              approvedCount: sql<number>`COALESCE(SUM(${listingMonthlyRentalStats.approvedCount}), 0)`,
            })
            .from(listingMonthlyRentalStats)
            .where(
              and(
                inArray(listingMonthlyRentalStats.listingId, ownerListingIds),
                eq(listingMonthlyRentalStats.periodKey, periodKey)
              )
            );
          currentApprovedCount = Number(currentStatRow?.approvedCount ?? 0);
        }
        const alreadySettled =
          existing.commissionStatus === 'paid' || existing.commissionStatus === 'waived';

        if (!alreadySettled) {
          // Effective percent: discounted plan percent for active
          // Pro/Agency owners when configured, otherwise the standard one.
          const [ownerRow] = await tx
            .select({
              monetizationPlan: users.monetizationPlan,
              planExpiresAt: users.planExpiresAt,
            })
            .from(users)
            .where(eq(users.id, existing.ownerId));
          const effectiveCommissionPercent = resolveRentalCommissionPercent({
            plan: ownerRow?.monetizationPlan,
            planExpiresAt: ownerRow?.planExpiresAt ?? null,
            standardPercent:
              settings.rentalCommissionPercent ?? DEFAULT_RENTAL_COMMISSION_PERCENT,
            proPercent: settings.proCommissionPercent ?? null,
            agencyPercent: settings.agencyCommissionPercent ?? null,
            now,
          });
          appliedCommissionPercent = effectiveCommissionPercent;
          const evalResult = evaluateRentalApprovalCommission({
            currentMonthlyApprovedCount: currentApprovedCount,
            freeApprovedRentalsPerMonth:
              settings.freeApprovedRentalsPerMonth ?? DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
            commissionPercent: effectiveCommissionPercent,
            rentalFee: Number(existing.rentalFee),
          });

          if (evalResult.requiresCommission) {
            const [item] = await tx
              .select({ title: listings.title })
              .from(listings)
              .where(eq(listings.id, existing.listingId));
            const listingTitle = item?.title ?? 'کالا';

            const [existingOrder] = await tx
              .select()
              .from(paymentOrders)
              .where(
                and(
                  eq(paymentOrders.rentalRequestId, existing.id),
                  eq(paymentOrders.orderType, 'rental_commission'),
                  inArray(paymentOrders.status, ['pending', 'awaiting_review'])
                )
              )
              .orderBy(desc(paymentOrders.createdAt))
              .limit(1);

            const order =
              existingOrder &&
              existingOrder.userId === existing.ownerId &&
              Number(existingOrder.amount) === evalResult.commissionAmount
                ? existingOrder
                : (
                    await tx
                      .insert(paymentOrders)
                      .values({
                        orderCode: makeOrderCode(),
                        userId: existing.ownerId,
                        listingId: existing.listingId,
                        rentalRequestId: existing.id,
                        orderType: 'rental_commission',
                        amount: evalResult.commissionAmount,
                        discountAmount: 0,
                        status: 'pending',
                        paymentMethod: 'manual_card',
                      })
                      .returning()
                  )[0];

            await tx
              .update(rentalRequests)
              .set({
                commissionAmount: Number(order.amount),
                commissionPercent: evalResult.commissionPercent,
                commissionStatus: 'pending_payment',
                commissionOrderId: order.id,
                updatedAt: now,
              })
              .where(eq(rentalRequests.id, requestId));

            if (order !== existingOrder) {
              await tx.insert(notifications).values({
                userId: existing.ownerId,
                title: `پرداخت کارمزد تأیید اجاره «${listingTitle}» لازم است`,
                description:
                  `سهمیه رایگان تأیید اجاره این ماه شما (${evalResult.freeMonthlyLimit.toLocaleString('fa-IR')} مورد) تکمیل شده است. ` +
                  `برای تأیید درخواست ${existing.startDateLabel} تا ${existing.endDateLabel}، کارمزد ${evalResult.commissionPercent.toLocaleString('fa-IR')}٪ مبلغ اجاره (${Number(order.amount).toLocaleString('fa-IR')} تومان) را پرداخت کنید. کد سفارش: ${order.orderCode}`,
                type: 'payment',
              });
            }

            return {
              kind: 'commission_required' as const,
              orderId: String(order.id),
              orderCode: order.orderCode,
              commissionAmount: Number(order.amount),
              commissionPercent: evalResult.commissionPercent,
              monthlyApprovedCount: currentApprovedCount,
              freeMonthlyLimit: evalResult.freeMonthlyLimit,
              periodKey,
            };
          }
        }
      }

      // Conditional transition: the update only applies from the status we
      // validated above, so concurrent transitions cannot both succeed
      // (and the completed-rentals / monthly-approved counters cannot double-increment).
      const [row] = await tx
        .update(rentalRequests)
        .set({
          status: nextStatus,
          ...(isOwnerApproving ? { approvedAt: now } : {}),
          updatedAt: now,
        })
        .where(
          and(eq(rentalRequests.id, requestId), eq(rentalRequests.status, existing.status))
        )
        .returning();
      if (!row) throw new Error('INVALID_TRANSITION');

      if (isOwnerApproving) {
        await tx
          .update(listingMonthlyRentalStats)
          .set({
            approvedCount: sql`${listingMonthlyRentalStats.approvedCount} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(listingMonthlyRentalStats.listingId, existing.listingId),
              eq(listingMonthlyRentalStats.periodKey, periodKey)
            )
          );

        // Transparent invoice snapshot: record the owner percent actually
        // applied (also for free-quota approvals where the amount is 0).
        if (appliedCommissionPercent !== null) {
          await tx
            .update(rentalRequests)
            .set({ commissionPercent: appliedCommissionPercent, updatedAt: now })
            .where(eq(rentalRequests.id, requestId));
        }

        // Optional renter-side share (default 0%): invoiced transparently
        // in the renter's billing without gating the approval above.
        await ensureRenterCommissionInvoice(
          tx,
          {
            id: existing.id,
            listingId: existing.listingId,
            renterId: existing.renterId,
            rentalFee: Number(existing.rentalFee),
            startDateLabel: existing.startDateLabel,
            endDateLabel: existing.endDateLabel,
            renterCommissionOrderId: existing.renterCommissionOrderId ?? null,
          },
          settings?.renterCommissionPercent ?? 0,
          now
        );
      }

      if (nextStatus === 'پایان‌یافته') {
        await tx
          .update(users)
          .set({
            completedRentals: sql`${users.completedRentals} + 1`,
            updatedAt: now,
          })
          .where(inArray(users.id, [existing.ownerId, existing.renterId]));
      }

      const [item] = await tx
        .select({ title: listings.title })
        .from(listings)
        .where(eq(listings.id, existing.listingId));
      const counterpartyId = isOwner ? existing.renterId : existing.ownerId;
      const listingTitle = item?.title ?? 'کالا';

      await tx.insert(notifications).values({
        userId: counterpartyId,
        title: `وضعیت درخواست «${listingTitle}» تغییر کرد`,
        description: `وضعیت جدید: ${nextStatus} (${existing.startDateLabel} تا ${existing.endDateLabel}).`,
        type: 'request',
      });

      return { kind: 'updated' as const, row };
    });

    if (txResult.kind === 'commission_required') {
      throw new RentalCommissionRequiredError({
        message:
          `سهمیه رایگان تأیید اجاره این ماه شما (${txResult.freeMonthlyLimit.toLocaleString('fa-IR')} مورد) تکمیل شده است. ` +
          `برای اجازه تأیید اجاره، ابتدا کارمزد ${txResult.commissionPercent.toLocaleString('fa-IR')}٪ مبلغ اجاره (${txResult.commissionAmount.toLocaleString('fa-IR')} تومان) را پرداخت کنید.`,
        orderId: txResult.orderId,
        orderCode: txResult.orderCode,
        commissionAmount: txResult.commissionAmount,
        commissionPercent: txResult.commissionPercent,
        monthlyApprovedCount: txResult.monthlyApprovedCount,
        freeMonthlyLimit: txResult.freeMonthlyLimit,
        periodKey: txResult.periodKey,
      });
    }

    return txResult.row;
  } catch (error) {
    if (
      error instanceof RentalCommissionRequiredError ||
      (error instanceof Error && (error.message === 'FORBIDDEN' || error.message === 'INVALID_TRANSITION'))
    ) {
      throw error;
    }
    handleDbError('updateRequestStatusAuthorized', error);
  }
}

export async function getUserNotifications(userId: number) {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      // Unread first (newest on top), read notifications below them
      // (also newest first) — mirrors sortNotificationsForDisplay on the client.
      .orderBy(asc(notifications.read), desc(notifications.createdAt), desc(notifications.id));

    const items = rows.map((n) => ({
      id: String(n.id),
      title: n.title,
      description: n.description,
      timeAgo: formatRelativeFa(n.createdAt),
      createdAt: n.createdAt.toISOString(),
      read: n.read,
      type: n.type,
    }));

    return {
      notifications: items,
      unreadCount: items.filter((n) => !n.read).length,
    };
  } catch (error) {
    handleDbError('getUserNotifications', error);
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, userId));
  } catch (error) {
    handleDbError('markAllNotificationsRead', error);
  }
}

export async function markNotificationReadAuthorized(notificationId: number, userId: number) {
  try {
    const [updated] = await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
      .returning();
    return updated ?? null;
  } catch (error) {
    handleDbError('markNotificationReadAuthorized', error);
  }
}

export async function getOrCreateConversationRecord(userId: number, listingId: number) {
  try {
    const [item] = await db.select().from(listings).where(eq(listings.id, listingId));
    if (!item) return null;

    const existing = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.listingId, listingId),
          eq(conversations.renterId, userId),
          eq(conversations.ownerId, item.ownerId)
        )
      );

    if (existing.length > 0) return existing[0];
    if (item.status === 'deleted') return null;

    // Race-safe insert: conversations_unique_idx (listingId, renterId,
    // ownerId) arbitrates concurrent creates; on conflict we re-read the
    // winner's row instead of failing with a unique-violation 500.
    const [created] = await db
      .insert(conversations)
      .values({
        listingId,
        renterId: userId,
        ownerId: item.ownerId,
      })
      .onConflictDoNothing({
        target: [conversations.listingId, conversations.renterId, conversations.ownerId],
      })
      .returning();

    if (created) return created;

    const [winner] = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.listingId, listingId),
          eq(conversations.renterId, userId),
          eq(conversations.ownerId, item.ownerId)
        )
      )
      .limit(1);
    return winner ?? null;
  } catch (error) {
    handleDbError('getOrCreateConversationRecord', error);
  }
}

export async function getUserConversations(userId: number) {
  try {
    const convRows = await db
      .select()
      .from(conversations)
      .where(or(eq(conversations.renterId, userId), eq(conversations.ownerId, userId)))
      .orderBy(desc(conversations.lastMessageAt));

    if (convRows.length === 0) return [];

    const convIds = convRows.map((c) => c.id);
    const listingIds = Array.from(new Set(convRows.map((c) => c.listingId)));
    const otherIds = Array.from(
      new Set(convRows.map((c) => (c.renterId === userId ? c.ownerId : c.renterId)))
    );
    const [msgRows, userRows, listingRows] = await Promise.all([
      db
        .select()
        .from(messages)
        .where(inArray(messages.conversationId, convIds))
        .orderBy(asc(messages.createdAt)),
      db
        .select({
          id: users.id,
          fullName: users.fullName,
          avatarInitials: users.avatarInitials,
          verified: users.verified,
        })
        .from(users)
        .where(inArray(users.id, otherIds)),
      db
        .select({
          id: listings.id,
          title: listings.title,
          priceDaily: listings.priceDaily,
          images: listings.images,
          artType: listings.artType,
        })
        .from(listings)
        .where(inArray(listings.id, listingIds)),
    ]);

    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const listingMap = new Map(listingRows.map((l) => [l.id, l]));

    const messagesByConversation = new Map<number, typeof msgRows>();
    const unreadByConversation = new Map<number, number>();
    for (const m of msgRows) {
      const bucket = messagesByConversation.get(m.conversationId) ?? [];
      bucket.push(m);
      messagesByConversation.set(m.conversationId, bucket);
      // Real unread count: messages from the other party not yet read.
      if (m.senderId !== userId && !m.readAt) {
        unreadByConversation.set(
          m.conversationId,
          (unreadByConversation.get(m.conversationId) ?? 0) + 1
        );
      }
    }

    return convRows.map((c) => {
      const l = listingMap.get(c.listingId);
      const otherId = c.renterId === userId ? c.ownerId : c.renterId;
      const other = userMap.get(otherId);
      const cMsgs = (messagesByConversation.get(c.id) ?? []).map((m) => ({
          id: String(m.id),
          sender: m.senderId === userId ? 'me' : 'other',
          text: m.text ?? undefined,
          imageUrl: m.imageUrl ?? undefined,
          isRentalShortcut: m.isRentalShortcut,
          isRead: Boolean(m.readAt),
          timestamp: m.createdAt.toLocaleTimeString('fa-IR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }));

      return {
        id: String(c.id),
        listingId: String(c.listingId),
        listingTitle: l?.title ?? 'کالا',
        listingPriceDaily: l ? Number(l.priceDaily) : 0,
        listingImage: l && Array.isArray(l.images) ? l.images[0] ?? '' : '',
        listingArtType: l?.artType ?? 'camera',
        otherOwnerId: String(otherId),
        otherName: other?.fullName ?? 'کاربر',
        otherInitials: other?.avatarInitials ?? 'کا',
        otherVerified: other?.verified ?? false,
        otherOnline: true,
        unreadCount: unreadByConversation.get(c.id) ?? 0,
        lastMessageAt: formatRelativeFa(c.lastMessageAt),
        messages: cMsgs,
      };
    });
  } catch (error) {
    handleDbError('getUserConversations', error);
  }
}

export async function addMessageRecord(
  conversationId: number,
  senderId: number,
  payload: { text?: string; imageUrl?: string; isRentalShortcut?: boolean }
) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    if (!conv) return null;
    if (conv.renterId !== senderId && conv.ownerId !== senderId) {
      throw new Error('FORBIDDEN');
    }

    const safeImage =
      payload.imageUrl && isSafeImageUrl(payload.imageUrl) ? payload.imageUrl.trim() : null;
    const safeText = payload.text?.trim() || null;
    if (!safeText && !safeImage) {
      throw new Error('EMPTY_MESSAGE');
    }

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(messages)
        .values({
          conversationId,
          senderId,
          text: safeText,
          imageUrl: safeImage,
          isRentalShortcut: Boolean(payload.isRentalShortcut),
        })
        .returning();

      await tx
        .update(conversations)
        .set({ lastMessageAt: new Date() })
        .where(eq(conversations.id, conversationId));

      const recipientId = conv.renterId === senderId ? conv.ownerId : conv.renterId;
      const [senderRow, listingRow] = await Promise.all([
        tx.select({ fullName: users.fullName }).from(users).where(eq(users.id, senderId)).limit(1),
        tx.select({ title: listings.title }).from(listings).where(eq(listings.id, conv.listingId)).limit(1),
      ]);
      await tx.insert(notifications).values({
        userId: recipientId,
        title: `پیام جدید از ${senderRow[0]?.fullName ?? 'کاربر'}`,
        description: safeText
          ? `${listingRow[0]?.title ? `«${listingRow[0].title}»: ` : ''}${safeText.slice(0, 100)}`
          : `یک تصویر درباره «${listingRow[0]?.title ?? 'آگهی'}» ارسال شد.`,
        type: 'message',
      });

      return row;
    });

    return created;
  } catch (error) {
    if (error instanceof Error && (error.message === 'FORBIDDEN' || error.message === 'EMPTY_MESSAGE')) {
      throw error;
    }
    handleDbError('addMessageRecord', error);
  }
}


/**
 * Marks all messages sent by the other participant as read for this user.
 * Returns the number of messages updated, or null when the conversation
 * does not exist. Throws FORBIDDEN for non-participants.
 */
export async function markConversationReadForUser(conversationId: number, userId: number) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!conv) return null;
    if (conv.renterId !== userId && conv.ownerId !== userId) {
      throw new Error('FORBIDDEN');
    }

    const updated = await db
      .update(messages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(messages.conversationId, conversationId),
          ne(messages.senderId, userId),
          isNull(messages.readAt)
        )
      )
      .returning({ id: messages.id });
    return updated.length;
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') throw error;
    handleDbError('markConversationReadForUser', error);
  }
}

export async function createSafetyReportRecord(
  reporterId: number | null,
  input: { reportType: 'listing' | 'user' | 'dispute'; targetRef?: string; description: string }
) {
  try {
    const [created] = await db
      .insert(safetyReports)
      .values({
        reporterId,
        reportType: input.reportType,
        targetRef: input.targetRef ?? null,
        description: input.description,
      })
      .returning();

    if (reporterId) {
      await db.insert(notifications).values({
        userId: reporterId,
        title: 'گزارش امنیتی شما ثبت شد',
        description: input.targetRef
          ? `گزارش مربوط به «${input.targetRef}» در صف بررسی پشتیبانی قرار گرفت.`
          : 'گزارش شما در صف بررسی پشتیبانی قرار گرفت.',
        type: 'safety',
      });
    }

    // Auto-pause listing if open/reviewing safety reports hit configured threshold
    if (input.reportType === 'listing' && input.targetRef?.trim()) {
      const settings = await getMonetizationSettingsRow();
      const threshold = Math.max(0, Number(settings.autoPauseReportThreshold ?? 3));
      if (threshold > 0) {
        const ref = input.targetRef.trim();
        const idMatch = ref.match(/(?:listing\/|#)?(\d+)/);
        const candidateId = idMatch ? Number(idMatch[1]) : NaN;
        const [targetListing] = Number.isInteger(candidateId) && candidateId > 0
          ? await db.select().from(listings).where(eq(listings.id, candidateId)).limit(1)
          : await db.select().from(listings).where(eq(listings.title, ref)).limit(1);

        if (targetListing && targetListing.status === 'active') {
          const allListingReports = await db
            .select({ id: safetyReports.id, targetRef: safetyReports.targetRef, status: safetyReports.status })
            .from(safetyReports)
            .where(eq(safetyReports.reportType, 'listing'));

          const matchingCount = allListingReports.filter((r) => {
            if (r.status === 'resolved' || !r.targetRef) return false;
            const m = r.targetRef.match(/(?:listing\/|#)?(\d+)/);
            if (m && Number(m[1]) === targetListing.id) return true;
            return r.targetRef.trim() === targetListing.title.trim();
          }).length;

          if (matchingCount >= threshold) {
            await db
              .update(listings)
              .set({ status: 'paused', updatedAt: new Date() })
              .where(eq(listings.id, targetListing.id));

            await db.insert(notifications).values({
              userId: targetListing.ownerId,
              title: `توقف موقت آگهی «${targetListing.title}» جهت بررسی`,
              description: `به دلیل دریافت ${matchingCount.toLocaleString('fa-IR')} گزارش کاربری، آگهی شما به‌صورت موقت متوقف شد تا توسط مدیر سایت بررسی شود.`,
              type: 'safety',
            });

            const admins = await db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true));
            for (const admin of admins) {
              await db.insert(notifications).values({
                userId: admin.id,
                title: `توقف خودکار آگهی پرگزارش: ${targetListing.title}`,
                description: `آگهی #${targetListing.id} با رسیدن به ${matchingCount.toLocaleString('fa-IR')} گزارش تخلف به‌صورت خودکار متوقف شد و نیازمند بررسی شماست.`,
                type: 'safety',
              });
            }
          }
        }
      }
    }

    return created;
  } catch (error) {
    handleDbError('createSafetyReportRecord', error);
  }
}

export async function getUserSafetyReports(userId: number) {
  try {
    const rows = await db
      .select()
      .from(safetyReports)
      .where(eq(safetyReports.reporterId, userId))
      .orderBy(desc(safetyReports.createdAt));

    return rows.map((r) => ({
      id: String(r.id),
      reportType: r.reportType as 'listing' | 'user' | 'dispute',
      targetRef: r.targetRef ?? undefined,
      description: r.description,
      status: r.status as 'open' | 'reviewing' | 'resolved',
      createdAt: formatRelativeFa(r.createdAt),
    }));
  } catch (error) {
    handleDbError('getUserSafetyReports', error);
  }
}

export async function createOtpChallenge(phone: string, codeHash: string, expiresAt: Date) {
  try {
    const [created] = await db
      .insert(otpCodes)
      .values({
        phone,
        codeHash,
        expiresAt,
        createdAt: new Date(),
      })
      .returning();
    return created;
  } catch (error) {
    handleDbError('createOtpChallenge', error);
  }
}

export async function getLatestOtpForPhone(phone: string) {
  try {
    const [latest] = await db
      .select()
      .from(otpCodes)
      .where(eq(otpCodes.phone, phone))
      .orderBy(desc(otpCodes.id))
      .limit(1);
    return latest ?? null;
  } catch (error) {
    handleDbError('getLatestOtpForPhone', error);
  }
}

export async function deleteOtpChallenge(id: number) {
  try {
    await db.delete(otpCodes).where(eq(otpCodes.id, id));
  } catch (error) {
    handleDbError('deleteOtpChallenge', error);
  }
}

export type OtpVerifyResult = 'OK' | 'NOT_FOUND' | 'EXPIRED' | 'MAX_ATTEMPTS' | 'INVALID';

export async function consumeValidOtpChallenge(
  phone: string,
  verifyFn: (storedHash: string) => boolean
): Promise<OtpVerifyResult> {
  try {
    const [latest] = await db
      .select()
      .from(otpCodes)
      .where(and(eq(otpCodes.phone, phone), eq(otpCodes.consumed, false)))
      .orderBy(desc(otpCodes.id))
      .limit(1);

    if (!latest) return 'NOT_FOUND';
    if (latest.expiresAt.getTime() < Date.now()) return 'EXPIRED';
    if (latest.attempts >= 5) return 'MAX_ATTEMPTS';

    if (!verifyFn(latest.codeHash)) {
      // Atomic increment guarded by the attempt cap: concurrent wrong-code
      // guesses each advance the counter exactly once, instead of all
      // writing back the same stale `attempts + 1` (lost update), which
      // previously allowed far more than 5 guesses per code.
      const [bumped] = await db
        .update(otpCodes)
        .set({ attempts: sql`${otpCodes.attempts} + 1` })
        .where(
          and(
            eq(otpCodes.id, latest.id),
            eq(otpCodes.consumed, false),
            lt(otpCodes.attempts, 5),
          ),
        )
        .returning({ attempts: otpCodes.attempts });
      if (!bumped) return 'MAX_ATTEMPTS';
      return bumped.attempts >= 5 ? 'MAX_ATTEMPTS' : 'INVALID';
    }

    const updated = await db
      .update(otpCodes)
      .set({ consumed: true })
      .where(
        and(
          eq(otpCodes.id, latest.id),
          eq(otpCodes.consumed, false),
          lt(otpCodes.attempts, 5),
        ),
      )
      .returning();

    if (updated.length > 0) return 'OK';
    // Lost a race with concurrent attempts: report the accurate state.
    const [current] = await db
      .select({ attempts: otpCodes.attempts })
      .from(otpCodes)
      .where(eq(otpCodes.id, latest.id))
      .limit(1);
    return current && current.attempts >= 5 ? 'MAX_ATTEMPTS' : 'INVALID';
  } catch (error) {
    handleDbError('consumeValidOtpChallenge', error);
  }
}

/** Deletes OTP challenges that expired more than 7 days ago (retention). */
export async function purgeExpiredOtpCodes(): Promise<number> {
  try {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60_000);
    const deleted = await db
      .delete(otpCodes)
      .where(lt(otpCodes.expiresAt, cutoff))
      .returning({ id: otpCodes.id });
    return deleted.length;
  } catch (error) {
    handleDbError('purgeExpiredOtpCodes', error);
  }
}

export async function createUserSession(
  userId: number,
  tokenHash: string,
  expiresAt: Date,
  userAgent?: string,
  ipAddress?: string | null
) {
  try {
    const now = new Date();
    // Prune expired sessions for this user to keep the table compact
    await db
      .delete(userSessions)
      .where(and(eq(userSessions.userId, userId), lt(userSessions.expiresAt, now)));

    const safeUa = userAgent ? userAgent.slice(0, 240) : null;
    const safeIp = ipAddress ? ipAddress.trim().slice(0, 64) || null : null;

    // Fingerprints of recent sessions, captured before insert so the new
    // login can be compared against them for the new-device alert.
    const knownSessions = await db
      .select({ ipAddress: userSessions.ipAddress, userAgent: userSessions.userAgent })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          gte(userSessions.createdAt, new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000))
        )
      )
      .orderBy(desc(userSessions.createdAt))
      .limit(50);

    const [created] = await db
      .insert(userSessions)
      .values({
        userId,
        tokenHash,
        userAgent: safeUa,
        ipAddress: safeIp,
        expiresAt,
      })
      .returning();

    // Best-effort new-device security alert: notify (in-app) when this login
    // looks like a new device/browser, throttled to one alert per 24h. IP-only
    // changes (e.g. toggling a VPN on the same device) do not alert.
    if (
      created &&
      shouldAlertNewLogin({ ipAddress: safeIp, userAgent: safeUa, known: knownSessions })
    ) {
      try {
        const [recentAlert] = await db
          .select({ id: notifications.id })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, userId),
              eq(notifications.type, 'security'),
              gte(notifications.createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000))
            )
          )
          .limit(1);
        if (!recentAlert) {
          await db.insert(notifications).values({
            userId,
            title: 'ورود جدید به حساب شما',
            description: `یک ورود جدید به حساب شما ثبت شد — دستگاه: ${describeUserAgent(safeUa)}${
              safeIp ? ` — آی‌پی: ${safeIp}` : ''
            }. اگر این ورود از طرف شما نبوده است، از بخش «پروفایل و تنظیمات» نشست‌های فعال را بررسی و لغو کنید.`,
            type: 'security',
          });
        }
      } catch {
        // Security alert is best-effort; never fail the login because of it.
      }
    }

    return created;
  } catch (error) {
    handleDbError('createUserSession', error);
  }
}

/** Numeric user id for a uid without creating a row (optional-auth paths). */
export async function findUserIdByUid(uid: string): Promise<number | null> {
  try {
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    return row?.id ?? null;
  } catch (error) {
    handleDbError('findUserIdByUid', error);
  }
}

/** Resolve a numeric user id from a raw session cookie token (SSR viewer). */
export async function resolveSessionUserId(
  rawToken: string | undefined | null
): Promise<number | null> {
  if (!rawToken) return null;
  try {
    const session = await findValidUserSession(hashSessionToken(rawToken));
    if (!session || session.user.isBlacklisted) return null;
    return session.user.id;
  } catch {
    return null;
  }
}

export interface RecordListingViewInput {
  listingId: number;
  userId?: number | null;
  /** Required for guests: buildAnonViewerKey(ip, userAgent). */
  anonKey?: string;
}

/**
 * Record a listing view with per-viewer-per-day dedup (unique index on
 * listing/views/viewer/day). Owner views and deleted listings never count.
 */
export async function recordListingView(input: RecordListingViewInput) {
  try {
    const [listing] = await db
      .select({ ownerId: listings.ownerId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, input.listingId))
      .limit(1);
    if (!listing || listing.status === 'deleted') {
      return { counted: false, reason: 'not_found' as const };
    }
    if (input.userId && listing.ownerId === input.userId) {
      return { counted: false, reason: 'owner' as const };
    }
    const viewerKey = input.userId ? buildUserViewerKey(input.userId) : input.anonKey ?? 'a:unknown';
    const inserted = await db
      .insert(listingViews)
      .values({ listingId: input.listingId, viewerKey, viewDate: getUtcDayKey() })
      .onConflictDoNothing({
        target: [listingViews.listingId, listingViews.viewerKey, listingViews.viewDate],
      })
      .returning({ id: listingViews.id });
    return inserted.length > 0
      ? { counted: true, reason: 'counted' as const }
      : { counted: false, reason: 'duplicate' as const };
  } catch (error) {
    handleDbError('recordListingView', error);
  }
}

/** Per-listing statistics for the owner's dashboard stats tab. */
export async function getMyListingStats(userId: number) {
  try {
    const myListings = await db
      .select({
        id: listings.id,
        title: listings.title,
        status: listings.status,
        images: listings.images,
        expiresAt: listings.expiresAt,
        createdAt: listings.createdAt,
      })
      .from(listings)
      .where(and(eq(listings.ownerId, userId), ne(listings.status, 'deleted')))
      .orderBy(desc(listings.createdAt));
    if (myListings.length === 0) {
      return { listings: [] as ReturnType<typeof buildStats>[], income: buildIncomeTrend([]) };
    }

    const listingIds = myListings.map((l) => l.id);
    const sinceKey = getLastNDayKeys(LISTING_STATS_TREND_DAYS)[0];
    const [viewsTotalRows, viewsDailyRows, requestsRows, favoritesRows, reviewsRows, incomeRows] =
      await Promise.all([
        db
          .select({ listingId: listingViews.listingId, value: count() })
          .from(listingViews)
          .where(inArray(listingViews.listingId, listingIds))
          .groupBy(listingViews.listingId),
        db
          .select({
            listingId: listingViews.listingId,
            viewDate: listingViews.viewDate,
            value: count(),
          })
          .from(listingViews)
          .where(
            and(inArray(listingViews.listingId, listingIds), gte(listingViews.viewDate, sinceKey))
          )
          .groupBy(listingViews.listingId, listingViews.viewDate),
        db
          .select({ listingId: rentalRequests.listingId, value: count() })
          .from(rentalRequests)
          .where(
            and(eq(rentalRequests.ownerId, userId), inArray(rentalRequests.listingId, listingIds))
          )
          .groupBy(rentalRequests.listingId),
        db
          .select({ listingId: favorites.listingId, value: count() })
          .from(favorites)
          .where(inArray(favorites.listingId, listingIds))
          .groupBy(favorites.listingId),
        db
          .select({
            listingId: reviews.listingId,
            avgRating: sql<number>`COALESCE(AVG(${reviews.rating}), 0)`,
            value: count(),
          })
          .from(reviews)
          .where(inArray(reviews.listingId, listingIds))
          .groupBy(reviews.listingId),
        // Owner rental income: rent amount (rentalFee, without refundable
        // deposit) of approved rentals, bucketed later by approval month.
        db
          .select({
            rentalFee: rentalRequests.rentalFee,
            approvedAt: rentalRequests.approvedAt,
            createdAt: rentalRequests.createdAt,
          })
          .from(rentalRequests)
          .where(
            and(
              eq(rentalRequests.ownerId, userId),
              inArray(rentalRequests.status, ['تایید شده', 'در حال اجاره', 'پایان‌یافته']),
              isNotNull(rentalRequests.approvedAt)
            )
          ),
      ]);

    const viewsTotalMap = new Map(viewsTotalRows.map((r) => [r.listingId, Number(r.value)]));
    const dailyMap = new Map<number, Map<string, number>>();
    for (const r of viewsDailyRows) {
      const perDay = dailyMap.get(r.listingId) ?? new Map<string, number>();
      perDay.set(r.viewDate, Number(r.value));
      dailyMap.set(r.listingId, perDay);
    }
    const requestsMap = new Map(requestsRows.map((r) => [r.listingId, Number(r.value)]));
    const favoritesMap = new Map(favoritesRows.map((r) => [r.listingId, Number(r.value)]));
    const reviewsMap = new Map(
      reviewsRows.map((r) => [
        r.listingId,
        { avgRating: Number(r.avgRating ?? 0), value: Number(r.value) },
      ])
    );

    function buildStats(l: (typeof myListings)[number]) {
      const viewsTotal = viewsTotalMap.get(l.id) ?? 0;
      const requestsCount = requestsMap.get(l.id) ?? 0;
      const dailySeries = buildDailySeries(dailyMap.get(l.id) ?? new Map<string, number>());
      const reviewStats = reviewsMap.get(l.id);
      return {
        id: String(l.id),
        title: l.title,
        status: l.status,
        image: Array.isArray(l.images) ? l.images[0] ?? '' : '',
        viewsTotal,
        viewsLast7Days: dailySeries.reduce((sum, d) => sum + d.count, 0),
        dailySeries,
        requestsCount,
        favoritesCount: favoritesMap.get(l.id) ?? 0,
        avgRating: reviewStats ? Math.round(reviewStats.avgRating * 10) / 10 : 0,
        reviewCount: reviewStats?.value ?? 0,
        conversionRate: computeConversionRate(requestsCount, viewsTotal),
        expiresAt: l.expiresAt ? l.expiresAt.toISOString() : undefined,
      };
    }

    const income = buildIncomeTrend(
      incomeRows.map((r) => ({
        at: r.approvedAt ?? r.createdAt,
        amount: Number(r.rentalFee ?? 0),
      }))
    );

    return { listings: myListings.map(buildStats), income };
  } catch (error) {
    handleDbError('getMyListingStats', error);
  }
}

export async function findValidUserSession(tokenHash: string) {
  try {
    const now = new Date();
    const rows = await db
      .select({
        sessionId: userSessions.id,
        expiresAt: userSessions.expiresAt,
        lastSeenAt: userSessions.lastSeenAt,
        user: users,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now)
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    // Throttle lastSeenAt updates to once per hour to avoid excess DB writes
    if (now.getTime() - row.lastSeenAt.getTime() > 60 * 60 * 1000) {
      await db
        .update(userSessions)
        .set({ lastSeenAt: now })
        .where(eq(userSessions.id, row.sessionId));
    }

    return row;
  } catch (error) {
    handleDbError('findValidUserSession', error);
  }
}

export async function revokeUserSessionByHash(tokenHash: string) {
  try {
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.tokenHash, tokenHash), isNull(userSessions.revokedAt)));
  } catch (error) {
    handleDbError('revokeUserSessionByHash', error);
  }
}

export async function revokeAllUserSessionsForUser(userId: number) {
  try {
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
  } catch (error) {
    handleDbError('revokeAllUserSessionsForUser', error);
  }
}

/** Resolve the active session id for a raw session token (or null). */
export async function findActiveSessionIdByToken(
  rawToken: string | null | undefined
): Promise<number | null> {
  if (!rawToken) return null;
  try {
    const [row] = await db
      .select({ id: userSessions.id })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.tokenHash, hashSessionToken(rawToken)),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date())
        )
      )
      .limit(1);
    return row?.id ?? null;
  } catch (error) {
    handleDbError('findActiveSessionIdByToken', error);
  }
}

/** Active (non-revoked, unexpired) sessions of a user, newest login first. */
export async function listUserSessions(userId: number, currentSessionId: number | null) {
  try {
    const rows = await db
      .select({
        id: userSessions.id,
        ipAddress: userSessions.ipAddress,
        userAgent: userSessions.userAgent,
        createdAt: userSessions.createdAt,
        lastSeenAt: userSessions.lastSeenAt,
      })
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, new Date())
        )
      )
      .orderBy(desc(userSessions.createdAt));
    return rows.map((r) => ({
      id: String(r.id),
      ipAddress: r.ipAddress ?? null,
      userAgent: r.userAgent ?? null,
      deviceLabel: describeUserAgent(r.userAgent),
      createdAt: r.createdAt.toISOString(),
      lastSeenAt: r.lastSeenAt.toISOString(),
      isCurrent: currentSessionId !== null && r.id === currentSessionId,
    }));
  } catch (error) {
    handleDbError('listUserSessions', error);
  }
}

/**
 * Revoke one of the user's sessions. The current session cannot be revoked
 * this way (use logout / logout-all instead).
 */
export async function revokeUserSession(
  userId: number,
  sessionId: number,
  currentSessionId: number | null
): Promise<'revoked' | 'not_found' | 'current'> {
  try {
    if (currentSessionId !== null && sessionId === currentSessionId) return 'current';
    const updated = await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(userSessions.id, sessionId),
          eq(userSessions.userId, userId),
          isNull(userSessions.revokedAt)
        )
      )
      .returning({ id: userSessions.id });
    return updated.length > 0 ? 'revoked' : 'not_found';
  } catch (error) {
    handleDbError('revokeUserSession', error);
  }
}

/** Revoke every active session except the current one. Returns how many were revoked. */
export async function revokeOtherUserSessions(
  userId: number,
  currentSessionId: number | null
): Promise<number> {
  try {
    const conditions = [eq(userSessions.userId, userId), isNull(userSessions.revokedAt)];
    if (currentSessionId !== null) conditions.push(ne(userSessions.id, currentSessionId));
    const updated = await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(...conditions))
      .returning({ id: userSessions.id });
    return updated.length;
  } catch (error) {
    handleDbError('revokeOtherUserSessions', error);
  }
}
