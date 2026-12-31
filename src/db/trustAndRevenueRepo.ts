import { createHash, randomInt } from 'crypto';
import { PROFILE_INCOMPLETE_ERROR, isHandoverProfileComplete } from '../lib/profileCompleteness.ts';
import { and, asc, count, desc, eq, inArray, isNull, like, lt, max, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  dispatchSmsNotification,
  recordDiscountRedemptionWith,
  validateAndComputeDiscount,
} from './promoAndSmsRepo.ts';
import { addDays, formatJalaliFull, parseJalaliLabel } from '../utils/jalali.ts';
import { evaluateListingModeration } from '../lib/autoModeration.ts';
import {
  DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
  DEFAULT_PELLE_DAYS,
  DEFAULT_RENTAL_COMMISSION_PERCENT,
  MAX_PELLE_DAYS,
  computeCappedPromotionEnd,
  computeRenewalExpiry,
  getCappedRenewalDays,
  getJalaliYearMonthKey,
  getQuotaEndsAt,
  getListingEditsRemaining,
  getRemainingListingFreeCount,
  getRemainingPromotionFreeCount,
  getRemainingUserFreeRenewCount,
  isListingEligibleForActivePromotion,
  isWithinQuotaDays,
  clampCommissionPercent,
  WALLET_TOPUP_MAX,
  WALLET_TOPUP_MIN,
} from '../lib/billingPolicy.ts';
import {
  PAYMENT_NOTIFICATION_TYPE,
  PAYMENT_REMINDER_MARKER_PREFIX,
  buildOrderPaymentReminder,
  shouldSendPaymentReminder,
} from '../lib/paymentReminderPolicy.ts';
import {
  MAX_CARD_TRACKING_ATTEMPTS,
  normalizeTrackingCode,
  validateCardTransferSubmission,
} from '../lib/paymentVerification.ts';
import {
  blacklistEntries,
  discountCodes,
  favorites,
  listingMonthlyRentalStats,
  listings,
  listingSpecs,
  monetizationSettings,
  notifications,
  paymentOrders,
  rentalRequests,
  renterReviews,
  reviews,
  safetyReports,
  smsLogs,
  users,
  userSessions,
} from './schema.ts';

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type PendingSms = Parameters<typeof dispatchSmsNotification>[0];

/**
 * Idempotently create the optional renter-side commission invoice for an
 * approved rental. The renter percent defaults to 0 (free), in which case
 * this is a no-op. The invoice never blocks the approval — it simply
 * appears in the renter's billing for a transparent breakdown.
 */
export async function ensureRenterCommissionInvoice(
  tx: DbTransaction,
  request: {
    id: number;
    listingId: number;
    renterId: number;
    rentalFee: number;
    startDateLabel: string;
    endDateLabel: string;
    renterCommissionOrderId?: number | null;
  },
  renterPercent: number,
  now: Date
): Promise<void> {
  const percent = clampCommissionPercent(renterPercent);
  if (percent <= 0 || request.renterCommissionOrderId) return;
  const rentalFee = Math.max(0, Math.round(Number(request.rentalFee) || 0));
  const amount = Math.round((rentalFee * percent) / 100);
  if (amount <= 0) return;

  const [existing] = await tx
    .select({ id: paymentOrders.id })
    .from(paymentOrders)
    .where(
      and(
        eq(paymentOrders.rentalRequestId, request.id),
        eq(paymentOrders.userId, request.renterId),
        eq(paymentOrders.orderType, 'rental_commission'),
        inArray(paymentOrders.status, ['pending', 'awaiting_review', 'paid', 'waived'])
      )
    )
    .limit(1);
  if (existing) {
    await tx
      .update(rentalRequests)
      .set({
        renterCommissionAmount: amount,
        renterCommissionPercent: percent,
        renterCommissionOrderId: existing.id,
        updatedAt: now,
      })
      .where(eq(rentalRequests.id, request.id));
    return;
  }

  const [order] = await tx
    .insert(paymentOrders)
    .values({
      orderCode: makeOrderCode(),
      userId: request.renterId,
      listingId: request.listingId,
      rentalRequestId: request.id,
      orderType: 'rental_commission',
      amount,
      discountAmount: 0,
      status: 'pending',
      paymentMethod: 'manual_card',
    })
    .returning();

  await tx
    .update(rentalRequests)
    .set({
      renterCommissionAmount: amount,
      renterCommissionPercent: percent,
      renterCommissionOrderId: order.id,
      updatedAt: now,
    })
    .where(eq(rentalRequests.id, request.id));

  const [listingRow] = await tx
    .select({ title: listings.title })
    .from(listings)
    .where(eq(listings.id, request.listingId))
    .limit(1);
  await tx.insert(notifications).values({
    userId: request.renterId,
    title: `سهم کارمزد اجاره «${listingRow?.title ?? 'کالا'}»`,
    description: `درخواست اجاره «${listingRow?.title ?? 'کالا'}» (${request.startDateLabel} تا ${request.endDateLabel}) تأیید شد. سهم کارمزد اجاره‌گیرنده (${percent.toLocaleString('fa-IR')}٪ مبلغ اجاره) به مبلغ ${amount.toLocaleString('fa-IR')} تومان برای شما ثبت شده است. کد سفارش: ${order.orderCode}`,
    type: 'payment',
  });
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

/** SHA-256 of a receipt image data URL (server-side only; node:crypto). */
function receiptImageSha256(raw?: string | null): string | null {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return null;
  return createHash('sha256').update(value).digest('hex');
}

// An order that reached one of these states has "consumed" its card
// evidence: the same tracking code / receipt image must never be accepted
// for another order again (by any user), because a single bank transfer
// can only pay for one order.
const CARD_EVIDENCE_BLOCKING_STATUSES = ['paid', 'waived', 'awaiting_review', 'rejected'] as const;

/**
 * Scans other orders for card evidence (normalized tracking code or receipt
 * image hash) already consumed in a blocking state. Returns 'tracking',
 * 'receipt', or null. MUST be called inside a transaction after taking
 * pg_advisory_xact_lock on the evidence keys, otherwise two concurrent
 * submissions could both pass the scan.
 */
async function findConflictingCardEvidenceTx(
  tx: DbTransaction,
  excludeOrderId: number,
  trackingRef: string,
  receiptHash: string | null
): Promise<'tracking' | 'receipt' | null> {
  const others = await tx
    .select({
      status: paymentOrders.status,
      trackingRef: paymentOrders.trackingRef,
      receiptImageUrl: paymentOrders.receiptImageUrl,
      receiptImageHash: paymentOrders.receiptImageHash,
    })
    .from(paymentOrders)
    .where(
      and(
        ne(paymentOrders.id, excludeOrderId),
        or(sql`${paymentOrders.trackingRef} IS NOT NULL`, sql`${paymentOrders.receiptImageUrl} IS NOT NULL`)
      )
    );
  for (const other of others) {
    if (!(CARD_EVIDENCE_BLOCKING_STATUSES as readonly string[]).includes(other.status)) continue;
    // Gateway authorities/ref-ids live in their own columns now, so any
    // trackingRef found here is card-to-card evidence.
    if (other.trackingRef && normalizeTrackingCode(other.trackingRef) === trackingRef) {
      return 'tracking';
    }
    if (receiptHash) {
      const otherHash = other.receiptImageHash ?? receiptImageSha256(other.receiptImageUrl);
      if (otherHash && otherHash === receiptHash) return 'receipt';
    }
  }
  return null;
}

export function makeOrderCode(): string {
  // Digits-only numeric code (always 10 digits, above the 6-digit minimum)
  // so it is easy to read aloud and type. The unique constraint on
  // order_code guards against collisions.
  return `INV-${randomInt(1_000_000_000, 10_000_000_000)}`;
}

export async function getMonetizationSettingsRow() {
  const [existing] = await db
    .select()
    .from(monetizationSettings)
    .where(eq(monetizationSettings.id, 1));
  if (existing) return existing;
  const [created] = await db
    .insert(monetizationSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [refetched] = await db
    .select()
    .from(monetizationSettings)
    .where(eq(monetizationSettings.id, 1));
  return refetched;
}

export async function updateMonetizationSettingsRow(patch: {
  itemListingFee?: number;
  shortStayListingFee?: number;
  longTermListingFee?: number;
  ladderFee?: number;
  pelleFee?: number;
  pelleDays?: number;
  urgentFee?: number;
  renewFee?: number;
  proPackagePrice?: number;
  agencyPackagePrice?: number;
  proPackageListings?: number;
  agencyPackageListings?: number;
  listingValidityDays?: number;
  reminderDaysBeforeExpiry?: number;
  smsNotificationsEnabled?: boolean;
  welcomeCreditAmount?: number;
  firstListingFree?: boolean;
  freeListingDays?: number;
  freeListingMaxCount?: number;
  freePelleDays?: number;
  freePellePerListingCount?: number;
  freeLadderDays?: number;
  freeLadderCount?: number;
  freeUrgentDays?: number;
  freeUrgentCount?: number;
  freeRenewDays?: number;
  freeRenewCount?: number;
  freeApprovedRentalsPerMonth?: number;
  rentalCommissionPercent?: number;
  renterCommissionPercent?: number;
  proCommissionPercent?: number | null;
  agencyCommissionPercent?: number | null;
  requirePaymentBeforePublish?: boolean;
  requireAdminApproval?: boolean;
  autoApproveVerifiedUsers?: boolean;
  autoPauseReportThreshold?: number;
  bannedKeywords?: string;
  gatewayMode?: 'manual' | 'zarinpal' | 'zibal';
  manualCardNumber?: string;
  manualAccountOwner?: string;
}) {
  await getMonetizationSettingsRow();
  const [updated] = await db
    .update(monetizationSettings)
    .set({
      ...(patch.itemListingFee !== undefined ? { itemListingFee: patch.itemListingFee } : {}),
      ...(patch.shortStayListingFee !== undefined
        ? { shortStayListingFee: patch.shortStayListingFee }
        : {}),
      ...(patch.longTermListingFee !== undefined
        ? { longTermListingFee: patch.longTermListingFee }
        : {}),
      ...(patch.ladderFee !== undefined ? { ladderFee: patch.ladderFee } : {}),
      ...(patch.pelleFee !== undefined ? { pelleFee: patch.pelleFee } : {}),
      ...(patch.pelleDays !== undefined
        ? { pelleDays: Math.max(1, Math.min(MAX_PELLE_DAYS, Math.round(patch.pelleDays))) }
        : {}),
      ...(patch.urgentFee !== undefined ? { urgentFee: patch.urgentFee } : {}),
      ...(patch.renewFee !== undefined ? { renewFee: patch.renewFee } : {}),
      ...(patch.proPackagePrice !== undefined ? { proPackagePrice: patch.proPackagePrice } : {}),
      ...(patch.agencyPackagePrice !== undefined
        ? { agencyPackagePrice: patch.agencyPackagePrice }
        : {}),
      ...(patch.proPackageListings !== undefined
        ? { proPackageListings: Math.max(0, Math.min(1000, Math.round(patch.proPackageListings))) }
        : {}),
      ...(patch.agencyPackageListings !== undefined
        ? {
            agencyPackageListings: Math.max(
              0,
              Math.min(1000, Math.round(patch.agencyPackageListings))
            ),
          }
        : {}),
      ...(patch.listingValidityDays !== undefined
        ? { listingValidityDays: patch.listingValidityDays }
        : {}),
      ...(patch.reminderDaysBeforeExpiry !== undefined
        ? {
            reminderDaysBeforeExpiry: Math.max(
              1,
              Math.min(14, Math.round(patch.reminderDaysBeforeExpiry))
            ),
          }
        : {}),
      ...(patch.smsNotificationsEnabled !== undefined
        ? { smsNotificationsEnabled: patch.smsNotificationsEnabled }
        : {}),
      ...(patch.welcomeCreditAmount !== undefined
        ? { welcomeCreditAmount: Math.max(0, Math.min(20, Math.round(patch.welcomeCreditAmount))) }
        : {}),
      ...(patch.firstListingFree !== undefined ? { firstListingFree: patch.firstListingFree } : {}),
      ...(patch.freeListingDays !== undefined
        ? { freeListingDays: Math.max(0, Math.min(3650, Math.round(patch.freeListingDays))) }
        : {}),
      ...(patch.freeListingMaxCount !== undefined
        ? { freeListingMaxCount: Math.max(0, Math.min(1000, Math.round(patch.freeListingMaxCount))) }
        : {}),
      ...(patch.freePelleDays !== undefined
        ? { freePelleDays: Math.max(0, Math.min(3650, Math.round(patch.freePelleDays))) }
        : {}),
      ...(patch.freePellePerListingCount !== undefined
        ? { freePellePerListingCount: Math.max(0, Math.min(100, Math.round(patch.freePellePerListingCount))) }
        : {}),
      ...(patch.freeLadderDays !== undefined
        ? { freeLadderDays: Math.max(0, Math.min(3650, Math.round(patch.freeLadderDays))) }
        : {}),
      ...(patch.freeLadderCount !== undefined
        ? { freeLadderCount: Math.max(0, Math.min(100, Math.round(patch.freeLadderCount))) }
        : {}),
      ...(patch.freeUrgentDays !== undefined
        ? { freeUrgentDays: Math.max(0, Math.min(3650, Math.round(patch.freeUrgentDays))) }
        : {}),
      ...(patch.freeUrgentCount !== undefined
        ? { freeUrgentCount: Math.max(0, Math.min(100, Math.round(patch.freeUrgentCount))) }
        : {}),
      ...(patch.freeRenewDays !== undefined
        ? { freeRenewDays: Math.max(0, Math.min(3650, Math.round(patch.freeRenewDays))) }
        : {}),
      ...(patch.freeRenewCount !== undefined
        ? { freeRenewCount: Math.max(0, Math.min(100, Math.round(patch.freeRenewCount))) }
        : {}),
      ...(patch.freeApprovedRentalsPerMonth !== undefined
        ? {
            freeApprovedRentalsPerMonth: Math.max(
              0,
              Math.min(1000, Math.round(patch.freeApprovedRentalsPerMonth))
            ),
          }
        : {}),
      ...(patch.rentalCommissionPercent !== undefined
        ? { rentalCommissionPercent: clampCommissionPercent(patch.rentalCommissionPercent) }
        : {}),
      ...(patch.renterCommissionPercent !== undefined
        ? { renterCommissionPercent: clampCommissionPercent(patch.renterCommissionPercent) }
        : {}),
      // Plan percents are nullable: explicit null clears the discount
      // (plan owners fall back to the standard percent).
      ...(patch.proCommissionPercent !== undefined
        ? {
            proCommissionPercent:
              patch.proCommissionPercent === null
                ? null
                : clampCommissionPercent(patch.proCommissionPercent),
          }
        : {}),
      ...(patch.agencyCommissionPercent !== undefined
        ? {
            agencyCommissionPercent:
              patch.agencyCommissionPercent === null
                ? null
                : clampCommissionPercent(patch.agencyCommissionPercent),
          }
        : {}),
      ...(patch.requirePaymentBeforePublish !== undefined
        ? { requirePaymentBeforePublish: patch.requirePaymentBeforePublish }
        : {}),
      ...(patch.requireAdminApproval !== undefined
        ? { requireAdminApproval: patch.requireAdminApproval }
        : {}),
      ...(patch.autoApproveVerifiedUsers !== undefined
        ? { autoApproveVerifiedUsers: patch.autoApproveVerifiedUsers }
        : {}),
      ...(patch.autoPauseReportThreshold !== undefined
        ? { autoPauseReportThreshold: Math.max(0, Math.min(50, Math.round(patch.autoPauseReportThreshold))) }
        : {}),
      ...(patch.bannedKeywords !== undefined
        ? { bannedKeywords: patch.bannedKeywords.slice(0, 4000) }
        : {}),
      ...(patch.gatewayMode !== undefined ? { gatewayMode: patch.gatewayMode } : {}),
      ...(patch.manualCardNumber !== undefined ? { manualCardNumber: patch.manualCardNumber } : {}),
      ...(patch.manualAccountOwner !== undefined
        ? { manualAccountOwner: patch.manualAccountOwner }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(monetizationSettings.id, 1))
    .returning();
  return updated;
}

export async function isIdentityBlacklisted(phone?: string | null, nationalCode?: string | null) {
  const conditions = [];
  if (phone && phone.trim()) conditions.push(eq(blacklistEntries.phone, phone.trim()));
  if (nationalCode && nationalCode.trim()) {
    conditions.push(eq(blacklistEntries.nationalCode, nationalCode.trim()));
  }
  if (conditions.length === 0) return null;
  const [entry] = await db
    .select()
    .from(blacklistEntries)
    .where(conditions.length === 1 ? conditions[0] : or(...conditions))
    .limit(1);
  return entry ?? null;
}

export async function submitUserKyc(
  userId: number,
  input: { fullName: string; nationalCode: string; bankCardLast4: string }
) {
  const blocked = await isIdentityBlacklisted(null, input.nationalCode);
  if (blocked) {
    throw new Error('BLACKLISTED');
  }
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(users)
      .set({
        fullName: input.fullName.trim(),
        nationalCode: input.nationalCode,
        bankCardLast4: input.bankCardLast4,
        kycStatus: 'pending',
        verificationNote: 'درخواست احراز هویت ثبت شد و در انتظار بررسی مدیر است.',
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();

    await tx.insert(notifications).values({
      userId,
      title: 'درخواست احراز هویت ثبت شد',
      description: 'کد ملی و اطلاعات حساب شما برای تأیید هویت ارسال شد و پس از بررسی مدیر فعال می‌گردد.',
      type: 'safety',
    });
    return row;
  });
  return updated;
}

export async function saveRequestHandover(
  requestId: number,
  userId: number,
  phase: 'handover' | 'return',
  input: { photos: string[]; note: string; confirm: boolean }
) {
  const [reqRow] = await db
    .select()
    .from(rentalRequests)
    .where(eq(rentalRequests.id, requestId));
  if (!reqRow) return null;

  const isOwner = reqRow.ownerId === userId;
  const isRenter = reqRow.renterId === userId;
  if (!isOwner && !isRenter) {
    throw new Error('FORBIDDEN');
  }

  // Handover/return requires a completed profile (name, mobile, national code, card digits).
  const [profile] = await db
    .select({
      fullName: users.fullName,
      phone: users.phone,
      nationalCode: users.nationalCode,
      bankCardLast4: users.bankCardLast4,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!profile || !isHandoverProfileComplete(profile)) {
    throw new Error(PROFILE_INCOMPLETE_ERROR);
  }

  const safePhotos = input.photos.filter(isSafeImageUrl).slice(0, 6);
  const safeNote = input.note.trim().slice(0, 1200);
  const now = new Date();

  if (phase === 'handover') {
    const mergedPhotos = safePhotos.length > 0 ? safePhotos : (reqRow.handoverPhotos ?? []);
    const ownerOk = isOwner && input.confirm ? true : reqRow.handoverConfirmedByOwner;
    const renterOk = isRenter && input.confirm ? true : reqRow.handoverConfirmedByRenter;
    const bothConfirmed = ownerOk && renterOk;

    const targetUserId = isOwner ? reqRow.renterId : reqRow.ownerId;
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rentalRequests)
        .set({
          handoverPhotos: mergedPhotos,
          handoverNote: safeNote || reqRow.handoverNote,
          handoverConfirmedByOwner: ownerOk,
          handoverConfirmedByRenter: renterOk,
          handoverConfirmedAt: bothConfirmed ? reqRow.handoverConfirmedAt ?? now : reqRow.handoverConfirmedAt,
          status:
            bothConfirmed && (reqRow.status === 'تایید شده' || reqRow.status === 'در انتظار تایید')
              ? 'در حال اجاره'
              : reqRow.status,
          updatedAt: now,
        })
        .where(eq(rentalRequests.id, requestId))
        .returning();

      await tx.insert(notifications).values({
        userId: targetUserId,
        title: bothConfirmed ? 'صورت‌جلسه تحویل نهایی شد' : 'بروزرسانی صورت‌جلسه تحویل کالا',
        description: bothConfirmed
          ? `هر دو طرف تحویل سالم (${reqRow.contractCode ?? `#${reqRow.id}`}) را تأیید کردند و اجاره فعال شد.`
          : `طرف مقابل مستندات تحویل (${reqRow.contractCode ?? `#${reqRow.id}`}) را ثبت کرد؛ لطفاً بررسی و تأیید کنید.`,
        type: 'safety',
      });

      return updated;
    });
  }

  // Return phase
  const mergedPhotos = safePhotos.length > 0 ? safePhotos : (reqRow.returnPhotos ?? []);
  const ownerOk = isOwner && input.confirm ? true : reqRow.returnConfirmedByOwner;
  const renterOk = isRenter && input.confirm ? true : reqRow.returnConfirmedByRenter;
  const bothConfirmed = ownerOk && renterOk;

  const targetUserId = isOwner ? reqRow.renterId : reqRow.ownerId;
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(rentalRequests)
      .set({
        returnPhotos: mergedPhotos,
        returnNote: safeNote || reqRow.returnNote,
        returnConfirmedByOwner: ownerOk,
        returnConfirmedByRenter: renterOk,
        returnConfirmedAt: bothConfirmed ? reqRow.returnConfirmedAt ?? now : reqRow.returnConfirmedAt,
        status: bothConfirmed ? 'پایان‌یافته' : reqRow.status,
        updatedAt: now,
      })
      .where(eq(rentalRequests.id, requestId))
      .returning();

    if (bothConfirmed && reqRow.status !== 'پایان‌یافته') {
      await tx
        .update(users)
        .set({ completedRentals: sql`${users.completedRentals} + 1` })
        .where(eq(users.id, reqRow.ownerId));
    }

    await tx.insert(notifications).values({
      userId: targetUserId,
      title: bothConfirmed ? 'تحویل بازگشت کالا تأیید شد' : 'بروزرسانی صورت‌جلسه بازگشت کالا',
      description: bothConfirmed
        ? `بازگشت سالم کالا (${reqRow.contractCode ?? `#${reqRow.id}`}) توسط هر دو طرف تأیید و قرارداد بسته شد.`
        : `طرف مقابل مستندات بازگشت (${reqRow.contractCode ?? `#${reqRow.id}`}) را ثبت کرد.`,
      type: 'safety',
    });

    return updated;
  });
}

export async function handleRequestExtension(
  requestId: number,
  userId: number,
  action: 'request' | 'approve' | 'reject',
  extraDays?: number
) {
  const [reqRow] = await db
    .select()
    .from(rentalRequests)
    .where(eq(rentalRequests.id, requestId));
  if (!reqRow) return null;

  if (action === 'request') {
    if (reqRow.renterId !== userId) throw new Error('FORBIDDEN');
    if (
      reqRow.status !== 'در انتظار تایید' &&
      reqRow.status !== 'تایید شده' &&
      reqRow.status !== 'در حال اجاره'
    ) {
      throw new Error('EXTENSION_NOT_ALLOWED');
    }
    const safeDays = Math.max(1, Math.min(365, Math.round(extraDays || 1)));
    const parsedEnd = parseJalaliLabel(reqRow.endDateLabel);
    const nextEndLabel = parsedEnd
      ? formatJalaliFull(addDays(parsedEnd, safeDays))
      : `${reqRow.endDateLabel} (+${safeDays.toLocaleString('fa-IR')} روز)`;

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rentalRequests)
        .set({
          extensionRequestedDays: safeDays,
          extensionStatus: 'pending',
          updatedAt: new Date(),
        })
        .where(eq(rentalRequests.id, requestId))
        .returning();

      await tx.insert(notifications).values({
        userId: reqRow.ownerId,
        title: `درخواست تمدید اجاره (${safeDays.toLocaleString('fa-IR')} روز)`,
        description: `اجاره‌گیرنده برای قرارداد ${reqRow.contractCode ?? `#${reqRow.id}`} درخواست تمدید تا ${nextEndLabel} ثبت کرده است.`,
        type: 'request',
      });
      return updated;
    });
  }

  if (reqRow.ownerId !== userId) throw new Error('FORBIDDEN');
  if (reqRow.extensionStatus !== 'pending' || !reqRow.extensionRequestedDays) {
    throw new Error('NO_PENDING_EXTENSION');
  }
  const extensionDays = reqRow.extensionRequestedDays;

  if (action === 'approve') {
    const newDays = reqRow.days + reqRow.extensionRequestedDays;
    const avgDaily = reqRow.days > 0 ? Math.round(Number(reqRow.rentalFee) / reqRow.days) : 0;
    const extraFee = avgDaily * reqRow.extensionRequestedDays;
    const newRentalFee = Number(reqRow.rentalFee) + extraFee;
    const parsedEnd = parseJalaliLabel(reqRow.endDateLabel);
    const newEndDateLabel = parsedEnd
      ? formatJalaliFull(addDays(parsedEnd, reqRow.extensionRequestedDays))
      : reqRow.endDateLabel;
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(rentalRequests)
        .set({
          days: newDays,
          endDateLabel: newEndDateLabel,
          rentalFee: newRentalFee,
          totalEstimated: newRentalFee + Number(reqRow.deposit),
          extensionStatus: 'approved',
          updatedAt: new Date(),
        })
        .where(eq(rentalRequests.id, requestId))
        .returning();

      await tx.insert(notifications).values({
        userId: reqRow.renterId,
        title: 'تمدید اجاره تأیید شد',
        description: `مالک درخواست تمدید ${extensionDays.toLocaleString('fa-IR')} روزه (${reqRow.contractCode ?? `#${reqRow.id}`}) را تأیید کرد. تاریخ پایان جدید: ${newEndDateLabel}.`,
        type: 'request',
      });
      return updated;
    });
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(rentalRequests)
      .set({ extensionStatus: 'rejected', updatedAt: new Date() })
      .where(eq(rentalRequests.id, requestId))
      .returning();

    await tx.insert(notifications).values({
      userId: reqRow.renterId,
      title: 'درخواست تمدید رد شد',
      description: `لطفاً کالا را طبق موعد اولیه قرارداد ${reqRow.contractCode ?? `#${reqRow.id}`} تحویل دهید.`,
      type: 'request',
    });
    return updated;
  });
}

export async function sendReturnReminder(requestId: number, ownerId: number) {
  const [reqRow] = await db
    .select()
    .from(rentalRequests)
    .where(eq(rentalRequests.id, requestId));
  if (!reqRow) return null;
  if (reqRow.ownerId !== ownerId) throw new Error('FORBIDDEN');

  await db.transaction(async (tx) => {
    await tx
      .update(rentalRequests)
      .set({ reminderSent: true, updatedAt: new Date() })
      .where(eq(rentalRequests.id, requestId));

    await tx.insert(notifications).values({
      userId: reqRow.renterId,
      title: 'یادآوری موعد بازگشت کالا',
      description: `یادآور از طرف مالک: لطفاً قرارداد ${reqRow.contractCode ?? `#${reqRow.id}`} را در موعد مقرر (${reqRow.endDateLabel}) تحویل دهید تا مشمول جریمه دیرکرد نشوید.`,
      type: 'safety',
    });
  });

  return { ok: true };
}

export async function createRenterReviewRecord(
  requestId: number,
  ownerId: number,
  input: { rating: number; onTimeReturn: boolean; itemConditionOk: boolean; comment: string }
) {
  const [reqRow] = await db
    .select()
    .from(rentalRequests)
    .where(eq(rentalRequests.id, requestId));
  if (!reqRow) return null;
  if (reqRow.ownerId !== ownerId) throw new Error('FORBIDDEN');
  if (reqRow.status !== 'پایان‌یافته') throw new Error('NOT_COMPLETED');

  const safeRating = Math.max(1, Math.min(5, Number(input.rating) || 5));

  const created = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(renterReviews)
      .values({
        requestId,
        renterId: reqRow.renterId,
        ownerId,
        rating: safeRating,
        onTimeReturn: input.onTimeReturn,
        itemConditionOk: input.itemConditionOk,
        comment: input.comment.trim().slice(0, 800),
      })
      .returning();

    const all = await tx
      .select({ rating: renterReviews.rating })
      .from(renterReviews)
      .where(eq(renterReviews.renterId, reqRow.renterId));
    const avg = Number((all.reduce((s, r) => s + r.rating, 0) / all.length).toFixed(1));

    await tx
      .update(users)
      .set({
        renterRating: avg,
        renterReviewCount: all.length,
        updatedAt: new Date(),
      })
      .where(eq(users.id, reqRow.renterId));

    await tx.insert(notifications).values({
      userId: reqRow.renterId,
      title: 'امتیاز خوش‌قولی جدید ثبت شد',
      description: `مالک برای قرارداد ${reqRow.contractCode ?? `#${reqRow.id}`} امتیاز ${safeRating.toLocaleString('fa-IR')} از ۵ ثبت کرد.`,
      type: 'safety',
    });

    return row;
  });

  return created;
}

export async function createPromotionOrPackageOrder(
  userId: number,
  input: {
    orderType: 'listing_fee' | 'ladder' | 'pelle' | 'urgent' | 'renew' | 'package_pro' | 'package_agency';
    listingId?: number;
    trackingRef?: string;
    couponCode?: string;
  }
) {
  const settings = await getMonetizationSettingsRow();
  const [ownerRow] = await db
    .select({ id: users.id, createdAt: users.createdAt, isBlacklisted: users.isBlacklisted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!ownerRow) throw new Error('USER_NOT_FOUND');
  if (ownerRow.isBlacklisted) throw new Error('BLACKLISTED');

  let listingRow: typeof listings.$inferSelect | null = null;
  if (input.listingId) {
    const [found] = await db
      .select()
      .from(listings)
      .where(and(eq(listings.id, input.listingId), eq(listings.ownerId, userId)));
    if (!found) throw new Error('LISTING_NOT_FOUND');
    listingRow = found;

    // Enforce active-cycle rule: pelle, urgent, and ladder are only allowed
    // while the listing is active and before its current month/renewal expires.
    if (
      (input.orderType === 'pelle' ||
        input.orderType === 'urgent' ||
        input.orderType === 'ladder') &&
      !isListingEligibleForActivePromotion(found.status, found.expiresAt, new Date())
    ) {
      throw new Error('PROMOTION_REQUIRES_ACTIVE_LISTING');
    }

    // Renewal must never substitute for the listing fee: only a listing
    // whose publication was already settled (paid/waived) and that sits in
    // a renewable state can be renewed. Otherwise anyone could skip the
    // listing fee (or the admin review queue) by buying a renewal instead.
    if (input.orderType === 'renew') {
      const renewableStatus =
        found.status === 'active' || found.status === 'expired' || found.status === 'paused';
      const settled = found.paymentStatus === 'paid' || found.paymentStatus === 'waived';
      if (!renewableStatus || !settled) {
        throw new Error('RENEW_REQUIRES_SETTLED_LISTING');
      }
    }

    // Avoid creating duplicate unpaid listing_fee invoices for the same
    // listing. With a coupon, only an invoice carrying the same coupon is
    // reused (coupon orders are distinct offers), which also stops anyone
    // from burning a code's global usage with repeated unpaid invoices.
    if (input.orderType === 'listing_fee') {
      const couponFilter = input.couponCode?.trim()
        ? eq(paymentOrders.couponCode, input.couponCode.trim().toUpperCase())
        : isNull(paymentOrders.couponCode);
      const [existingPending] = await db
        .select()
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userId, userId),
            eq(paymentOrders.listingId, found.id),
            eq(paymentOrders.orderType, 'listing_fee'),
            inArray(paymentOrders.status, ['pending', 'awaiting_review']),
            couponFilter
          )
        )
        .orderBy(desc(paymentOrders.createdAt))
        .limit(1);
      if (existingPending) {
        return existingPending;
      }
    }
  }

  let baseAmount = 0;
  if (input.orderType === 'ladder') baseAmount = Number(settings.ladderFee);
  else if (input.orderType === 'pelle') baseAmount = Number(settings.pelleFee);
  else if (input.orderType === 'urgent') baseAmount = Number(settings.urgentFee);
  else if (input.orderType === 'renew') baseAmount = Number(settings.renewFee);
  else if (input.orderType === 'package_pro') baseAmount = Number(settings.proPackagePrice);
  else if (input.orderType === 'package_agency') baseAmount = Number(settings.agencyPackagePrice);
  else if (input.orderType === 'listing_fee') {
    baseAmount = listingRow
      ? Number(listingRow.listingFeeAmount) || Number(settings.itemListingFee)
      : Number(settings.itemListingFee);
  }

  const pendingSms: PendingSms[] = [];
  const order = await db.transaction(async (tx) => {
    const now = new Date();
    let freeQuotaApplied = false;

    // Enforce admin-configurable free-quota policies atomically inside the transaction:
    //   1) listing_fee: free up to `freeListingMaxCount` listings per user (default 1:
    //      only the first listing is free; count 0 = legacy unlimited within freeListingDays).
    //   2) pelle: free up to configured count per USER within configured days.
    //   3) renew: free up to configured count per USER in total (default 1, on one
    //      listing), extension capped at 30 days when the order settles.
    //   4) ladder / urgent: free per listing up to configured count within configured days.
    //      (Rows are locked with FOR UPDATE to prevent concurrent double-claims.)
    if (input.orderType === 'listing_fee') {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
      const [usedRows] = await tx
        .select({ total: count() })
        .from(paymentOrders)
        .where(
          and(
            eq(paymentOrders.userId, userId),
            eq(paymentOrders.orderType, 'listing_fee'),
            eq(paymentOrders.paymentMethod, 'free_quota'),
            isNull(paymentOrders.couponCode),
            inArray(paymentOrders.status, ['paid', 'waived'])
          )
        );
      const q = getRemainingListingFreeCount({
        userCreatedAt: ownerRow.createdAt,
        freeListingDays: settings.freeListingDays,
        freeListingMaxCount: settings.freeListingMaxCount,
        usedFreeListingCount: Number(usedRows?.total ?? 0),
        now,
      });
      if (q.eligible) {
        freeQuotaApplied = true;
      }
    } else if (input.orderType === 'pelle' && listingRow) {
      // Free pelle is USER-wide (not per listing): if a user has multiple
      // listings, their first-time free pelle can only be used on ONE listing
      // (or up to freePellePerListingCount total across their entire account).
      const quotaConfig = {
        days: settings.freePelleDays,
        maxCount: settings.freePellePerListingCount,
      };
      if (quotaConfig.maxCount > 0 && quotaConfig.days > 0) {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
        const [usedRows] = await tx
          .select({ total: count() })
          .from(paymentOrders)
          .where(
            and(
              eq(paymentOrders.userId, userId),
              eq(paymentOrders.orderType, 'pelle'),
              eq(paymentOrders.paymentMethod, 'free_quota'),
              isNull(paymentOrders.couponCode),
              inArray(paymentOrders.status, ['paid', 'waived'])
            )
          );

        const q = getRemainingPromotionFreeCount({
          userCreatedAt: ownerRow.createdAt,
          days: quotaConfig.days,
          maxCountPerListing: quotaConfig.maxCount,
          usedCountForListing: Number(usedRows?.total ?? 0),
          now,
        });
        if (q.eligible) {
          freeQuotaApplied = true;
        }
      }
    } else if (input.orderType === 'renew' && listingRow) {
      // Free renewal is USER-wide (not per listing): the user gets
      // `freeRenewCount` free renewals in total (default: exactly one, on a
      // single listing of their choice). Every further renewal is paid.
      // The extension itself is capped at 30 days when the order settles.
      const maxCount = Math.max(0, Math.floor(Number(settings.freeRenewCount) || 0));
      if (maxCount > 0) {
        await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
        const [usedRows] = await tx
          .select({ total: count() })
          .from(paymentOrders)
          .where(
            and(
              eq(paymentOrders.userId, userId),
              eq(paymentOrders.orderType, 'renew'),
              eq(paymentOrders.paymentMethod, 'free_quota'),
              isNull(paymentOrders.couponCode),
              inArray(paymentOrders.status, ['paid', 'waived']),
            ),
          );

        const q = getRemainingUserFreeRenewCount({
          maxCountPerUser: maxCount,
          usedCountForUser: Number(usedRows?.total ?? 0),
        });
        if (q.eligible) {
          freeQuotaApplied = true;
        }
      }
    } else if (
      listingRow &&
      (input.orderType === 'ladder' || input.orderType === 'urgent')
    ) {
      const quotaConfig =
        input.orderType === 'ladder'
          ? { days: settings.freeLadderDays, maxCount: settings.freeLadderCount }
          : { days: settings.freeUrgentDays, maxCount: settings.freeUrgentCount };

      if (quotaConfig.maxCount > 0 && quotaConfig.days > 0) {
        const [lockedListing] = await tx
          .select({ id: listings.id })
          .from(listings)
          .where(and(eq(listings.id, listingRow.id), eq(listings.ownerId, userId)))
          .for('update');
        if (!lockedListing) throw new Error('LISTING_NOT_FOUND');

        const [usedRows] = await tx
          .select({ total: count() })
          .from(paymentOrders)
          .where(
            and(
              eq(paymentOrders.userId, userId),
              eq(paymentOrders.listingId, lockedListing.id),
              eq(paymentOrders.orderType, input.orderType),
              eq(paymentOrders.paymentMethod, 'free_quota'),
              isNull(paymentOrders.couponCode),
              inArray(paymentOrders.status, ['paid', 'waived'])
            )
          );

        const q = getRemainingPromotionFreeCount({
          userCreatedAt: ownerRow.createdAt,
          days: quotaConfig.days,
          maxCountPerListing: quotaConfig.maxCount,
          usedCountForListing: Number(usedRows?.total ?? 0),
          now,
        });
        if (q.eligible) {
          freeQuotaApplied = true;
        }
      }
    }

    let appliedCoupon: {
      discountCodeId: number;
      code: string;
      discountAmount: number;
      finalAmount: number;
    } | null = null;
    if (!freeQuotaApplied && input.couponCode && input.couponCode.trim()) {
      const check = await validateAndComputeDiscount(
        userId,
        input.couponCode,
        input.orderType,
        baseAmount
      );
      if (!check.valid) {
        throw new Error(`COUPON:${'error' in check ? check.error : 'کد تخفیف نامعتبر است.'}`);
      }
      appliedCoupon = {
        discountCodeId: check.discountCodeId,
        code: check.code,
        discountAmount: check.discountAmount,
        finalAmount: check.finalAmount,
      };
    }

    const finalAmount = freeQuotaApplied ? 0 : appliedCoupon ? appliedCoupon.finalAmount : baseAmount;
    const discountAmount = freeQuotaApplied ? 0 : appliedCoupon ? appliedCoupon.discountAmount : 0;

    // NOTE: a trackingRef supplied at creation time is deliberately NOT
    // accepted here. Card-to-card evidence (tracking code + payer data +
    // receipt image) must go through submitOrderTrackingRef, which fully
    // validates the submission and records it atomically. Accepting a bare
    // code here would let anyone park an order in awaiting_review with a
    // fabricated reference and no receipt image.
    const couponWaived = Boolean(appliedCoupon) && finalAmount === 0;
    const autoApply = freeQuotaApplied || couponWaived;
    const orderStatus = autoApply ? 'waived' : 'pending';
    const method = freeQuotaApplied || couponWaived ? 'free_quota' : 'manual_card';

    const [createdOrder] = await tx
      .insert(paymentOrders)
      .values({
        orderCode: makeOrderCode(),
        userId,
        listingId: listingRow?.id ?? null,
        orderType: input.orderType,
        amount: finalAmount,
        discountAmount,
        couponCode: appliedCoupon?.code ?? null,
        status: orderStatus,
        paymentMethod: method,
        trackingRef: null,
        paidAt: autoApply ? now : null,
      })
      .returning();

    if (appliedCoupon) {
      const recorded = await recordDiscountRedemptionWith(tx, {
        discountCodeId: appliedCoupon.discountCodeId,
        userId,
        orderId: createdOrder.id,
        discountAmount,
      });
      if (!recorded) {
        // Usage limit was reached between validation and redemption:
        // abort the whole transaction so no order is created with an
        // unearned discount.
        throw new Error('COUPON:محدودیت استفاده از کد تخفیف تکمیل شده است.');
      }
    }

    if (autoApply) {
      await applyPaidOrderEffectsTx(tx, createdOrder, pendingSms);
    } else {
      await tx.insert(notifications).values({
        userId,
        title: `سفارش مالی ${createdOrder.orderCode} ثبت شد`,
        description: appliedCoupon
          ? `کد تخفیف ${appliedCoupon.code} (${discountAmount.toLocaleString('fa-IR')} تومان) اعمال شد. مبلغ قابل پرداخت: ${finalAmount.toLocaleString('fa-IR')} تومان. می‌توانید به‌صورت آنلاین یا کارت‌به‌کارت پرداخت کنید. کد سفارش: ${createdOrder.orderCode}`
          : `سفارش شما صادر شد. می‌توانید به انتخاب خود از طریق درگاه آنلاین یا کارت‌به‌کارت پرداخت کنید. کد سفارش: ${createdOrder.orderCode}`,
        type: 'payment',
      });
    }

    return createdOrder;
  });

  for (const sms of pendingSms) {
    void dispatchSmsNotification(sms);
  }

  return order;
}

export async function submitOrderTrackingRef(
  orderId: number,
  userId: number,
  payload: {
    trackingRef: string;
    payerCardLast4: string;
    payerName: string;
    receiptImageUrl?: string | null;
  }
) {
  const [ownerRow] = await db
    .select({ id: users.id, isBlacklisted: users.isBlacklisted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (ownerRow?.isBlacklisted) {
    throw new Error('BLACKLISTED');
  }

  const check = validateCardTransferSubmission(payload);
  if (!check.valid) {
    throw new Error(`VALIDATION:${'error' in check ? check.error : 'اطلاعات پرداخت نامعتبر است.'}`);
  }
  const receiptHash = receiptImageSha256(check.receiptImageUrl);

  const updated = await db.transaction(async (tx) => {
    // Lock the order row first: the settled/attempt checks and the status
    // transition below must be atomic w.r.t. admin approval, wallet
    // payment and concurrent submissions on the same order. (Previously
    // these checks ran outside the transaction and the UPDATE was
    // unguarded, so a submission racing an admin approval could flip a
    // paid order back to awaiting_review, and parallel submissions could
    // exceed the attempt cap or reuse one tracking code on two orders.)
    const [order] = await tx
      .select()
      .from(paymentOrders)
      .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, userId)))
      .for('update');
    if (!order) return null;
    if (order.status === 'paid' || order.status === 'waived') {
      throw new Error('ALREADY_SETTLED');
    }
    if ((order.trackingAttempts ?? 0) >= MAX_CARD_TRACKING_ATTEMPTS) {
      throw new Error('MAX_ATTEMPTS_EXCEEDED');
    }

    // Serialize submissions carrying the same evidence across the whole
    // database, then re-scan for an already-consumed tracking code or
    // receipt image: one bank transfer can only pay for one order, and a
    // receipt already judged (paid/waived/awaiting/rejected, any user)
    // can never be presented again.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${'card-tracking:' + check.trackingRef}))`
    );
    if (receiptHash) {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${'card-receipt:' + receiptHash}))`
      );
    }
    const conflict = await findConflictingCardEvidenceTx(tx, orderId, check.trackingRef, receiptHash);
    if (conflict === 'tracking') {
      throw new Error('DUPLICATE_TRACKING_REF');
    }
    if (conflict === 'receipt') {
      throw new Error('DUPLICATE_RECEIPT_IMAGE');
    }

    const [row] = await tx
      .update(paymentOrders)
      .set({
        trackingRef: check.trackingRef,
        payerCardLast4: check.payerCardLast4,
        payerName: check.payerName,
        receiptImageUrl: check.receiptImageUrl,
        receiptImageHash: receiptHash,
        trackingAttempts: sql`${paymentOrders.trackingAttempts} + 1`,
        status: 'awaiting_review',
        paymentMethod: 'manual_card',
      })
      .where(
        and(
          eq(paymentOrders.id, orderId),
          inArray(paymentOrders.status, ['pending', 'awaiting_review', 'rejected'])
        )
      )
      .returning();
    if (!row) {
      throw new Error('ALREADY_SETTLED');
    }

    await tx.insert(notifications).values({
      userId,
      title: `رسید کارت‌به‌کارت ${order.orderCode} ثبت شد`,
      description: `کد پیگیری ${check.trackingRef} (کارت ****${check.payerCardLast4}) ثبت شد. پس از تطبیق با گردش حساب بانکی توسط مدیر، سفارش شما فعال می‌شود.`,
      type: 'system',
    });

    const admins = await tx.select({ id: users.id }).from(users).where(eq(users.isAdmin, true));
    for (const admin of admins) {
      if (admin.id === userId) continue;
      await tx.insert(notifications).values({
        userId: admin.id,
        title: `واریز کارت‌به‌کارت جدید در انتظار تطبیق (${order.orderCode})`,
        description: `مبلغ ${Number(order.amount).toLocaleString('fa-IR')} تومان · کد پیگیری ${check.trackingRef} · کارت ****${check.payerCardLast4} (${check.payerName})`,
        type: 'safety',
      });
    }

    return row;
  });

  return updated;
}

export async function getOrderByIdForUser(orderId: number, userId: number) {
  const [order] = await db
    .select()
    .from(paymentOrders)
    .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, userId)))
    .limit(1);
  return order ?? null;
}

export async function getOrderForGatewayCallback(orderCode?: string, trackingId?: string) {
  if (orderCode && orderCode.trim()) {
    const [byCode] = await db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.orderCode, orderCode.trim()))
      .limit(1);
    if (byCode) {
      // Bind the callback to the gateway attempt initiated for this order:
      // the authority/trackId returned by the gateway must be the one that
      // attachGatewayAuthority stored at initiation time. Without this, a
      // paid authority from a cheap order could be replayed against an
      // expensive orderCode. The authority lives in gatewayAuthority since
      // migration 0005; the trackingRef fallback covers orders initiated
      // before it (their authority was stored in trackingRef and their
      // paymentMethod is gateway_pending). Already-settled orders keep the
      // idempotent success path.
      const track = trackingId?.trim();
      if (track && byCode.status !== 'paid' && byCode.status !== 'waived') {
        const expectedAuthority =
          byCode.gatewayAuthority ??
          (byCode.paymentMethod === 'gateway_pending' ? byCode.trackingRef : null);
        if (!expectedAuthority || expectedAuthority !== track) {
          return null;
        }
      }
      return byCode;
    }
  }
  if (trackingId && trackingId.trim()) {
    const track = trackingId.trim();
    const [byTrack] = await db
      .select()
      .from(paymentOrders)
      .where(
        or(
          eq(paymentOrders.gatewayAuthority, track),
          and(
            eq(paymentOrders.paymentMethod, 'gateway_pending'),
            eq(paymentOrders.trackingRef, track)
          ),
          eq(paymentOrders.gatewayRefId, track)
        )
      )
      .limit(1);
    if (byTrack) return byTrack;
  }
  return null;
}

export async function attachGatewayAuthority(orderId: number, authorityOrTrackId: string) {
  const [updated] = await db
    .update(paymentOrders)
    .set({
      paymentMethod: 'gateway_pending',
      // Stored in its own column: overwriting trackingRef would destroy a
      // previously submitted card-to-card tracking code, letting the same
      // bank transfer be presented again for a different order.
      gatewayAuthority: authorityOrTrackId.slice(0, 80),
    })
    // Guarded by status so a initiation racing a settlement cannot move a
    // paid/waived order back to gateway_pending or overwrite its reference.
    .where(
      and(
        eq(paymentOrders.id, orderId),
        inArray(paymentOrders.status, ['pending', 'awaiting_review', 'rejected']),
      ),
    )
    .returning();
  return updated ?? null;
}

export async function settleGatewayOrderAtomically(orderId: number, refId: string) {
  const now = new Date();
  const pendingSms: PendingSms[] = [];
  const updated = await db.transaction(async (tx) => {
    const [claimed] = await tx
      .update(paymentOrders)
      .set({
        status: 'paid',
        // Kept out of trackingRef so any card-to-card code submitted for
        // this order earlier remains on record (and un-reusable).
        gatewayRefId: refId.slice(0, 80),
        adminNote: 'پرداخت آنلاین با تأیید خودکار درگاه بانکی',
        paidAt: now,
      })
      .where(
        and(
          eq(paymentOrders.id, orderId),
          inArray(paymentOrders.status, ['pending', 'awaiting_review', 'rejected'])
        )
      )
      .returning();

    if (!claimed) return null; // Already settled idempotently

    await applyPaidOrderEffectsTx(tx, claimed, pendingSms);
    await tx.insert(notifications).values({
      userId: claimed.userId,
      title: `پرداخت آنلاین سفارش ${claimed.orderCode} موفق بود`,
      description: `کد رهگیری بانکی: ${refId}. آگهی یا بسته شما بلافاصله فعال شد.`,
      type: 'system',
    });
    return claimed;
  });

  // SMS is an external side effect: dispatch only after a successful commit.
  for (const sms of pendingSms) {
    void dispatchSmsNotification(sms);
  }
  return updated;
}

export async function markGatewayOrderFailed(orderId: number, reason: string) {
  await db
    .update(paymentOrders)
    .set({
      adminNote: reason.slice(0, 300),
    })
    .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.status, 'pending')));
}

/** Thrown when the wallet balance cannot cover an order payment. */
export class WalletInsufficientBalanceError extends Error {
  readonly requiredAmount: number;
  readonly currentBalance: number;
  constructor(requiredAmount: number, currentBalance: number) {
    super('موجودی کیف پول برای پرداخت این سفارش کافی نیست.');
    this.name = 'WalletInsufficientBalanceError';
    this.requiredAmount = requiredAmount;
    this.currentBalance = currentBalance;
  }
}

/** Thrown when an order cannot be paid from the wallet (wrong status/type). */
export class WalletOrderNotPayableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WalletOrderNotPayableError';
  }
}

/**
 * Creates a pending wallet top-up order. The wallet is credited only when
 * the order settles (online gateway callback or admin card-transfer
 * approval), via the 'wallet_topup' branch in applyPaidOrderEffectsTx.
 */
export async function createWalletTopupOrder(userId: number, amountToman: number) {
  const [ownerRow] = await db
    .select({ id: users.id, isBlacklisted: users.isBlacklisted })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!ownerRow) throw new Error('USER_NOT_FOUND');
  if (ownerRow.isBlacklisted) throw new Error('BLACKLISTED');

  const amount = Math.trunc(amountToman);
  // Bounds enforced at the repository layer too (routes validate with zod,
  // but the money-creating invariant must not depend on a single caller).
  if (!Number.isFinite(amount) || amount < WALLET_TOPUP_MIN || amount > WALLET_TOPUP_MAX) {
    throw new Error('INVALID_AMOUNT');
  }
  const [order] = await db
    .insert(paymentOrders)
    .values({
      orderCode: makeOrderCode(),
      userId,
      listingId: null,
      orderType: 'wallet_topup',
      amount,
      discountAmount: 0,
      status: 'pending',
      paymentMethod: 'manual_card',
    })
    .returning();

  await db.insert(notifications).values({
    userId,
    title: `سفارش شارژ کیف پول ${order?.orderCode} ثبت شد`,
    description: `مبلغ ${amount.toLocaleString('fa-IR')} تومان. می‌توانید به‌صورت آنلاین یا کارت‌به‌کارت پرداخت کنید؛ پس از پرداخت، موجودی کیف پول شما شارژ می‌شود.`,
    type: 'payment',
  });
  return order;
}

/**
 * Pays an existing pending/rejected order from the user's prepaid wallet
 * balance: atomically locks the user and order rows, debits the wallet,
 * marks the order paid (method 'wallet') and applies the paid-order
 * effects (publish listing, renew, promotion, ...) in one transaction.
 * Returns null when the order does not exist or belongs to another user.
 */
export async function payOrderFromWallet(userId: number, orderId: number) {
  const pendingSms: PendingSms[] = [];
  const result = await db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(paymentOrders)
      .where(and(eq(paymentOrders.id, orderId), eq(paymentOrders.userId, userId)))
      .for('update');
    if (!order) return null;
    if (order.orderType === 'wallet_topup') {
      throw new WalletOrderNotPayableError('سفارش شارژ کیف پول را نمی‌توان از موجودی کیف پول پرداخت کرد.');
    }
    if (order.status !== 'pending' && order.status !== 'rejected') {
      throw new WalletOrderNotPayableError('این سفارش در وضعیت قابل پرداخت نیست.');
    }

    const [userRow] = await tx
      .select({ walletBalance: users.walletBalance })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    const balance = Number(userRow?.walletBalance ?? 0);
    const payable = Number(order.amount);
    if (balance < payable) {
      throw new WalletInsufficientBalanceError(payable, balance);
    }

    const now = new Date();
    await tx
      .update(users)
      .set({
        walletBalance: sql`${users.walletBalance} - ${payable}`,
        updatedAt: now,
      })
      .where(eq(users.id, userId));

    const [claimed] = await tx
      .update(paymentOrders)
      .set({
        status: 'paid',
        paymentMethod: 'wallet',
        adminNote: 'پرداخت از موجودی کیف پول',
        paidAt: now,
      })
      .where(
        and(
          eq(paymentOrders.id, orderId),
          inArray(paymentOrders.status, ['pending', 'rejected'])
        )
      )
      .returning();
    if (!claimed) {
      throw new WalletOrderNotPayableError('این سفارش قبلاً تسویه شده است.');
    }

    await applyPaidOrderEffectsTx(tx, claimed, pendingSms);
    await tx.insert(notifications).values({
      userId,
      title: `پرداخت سفارش ${claimed.orderCode} از کیف پول انجام شد`,
      description: `مبلغ ${payable.toLocaleString('fa-IR')} تومان از موجودی کیف پول شما کسر شد.`,
      type: 'payment',
    });
    return { order: claimed, walletBalance: balance - payable };
  });

  // SMS is an external side effect: dispatch only after a successful commit.
  for (const sms of pendingSms) {
    void dispatchSmsNotification(sms);
  }
  return result;
}

export async function expireStaleListings(): Promise<number> {
  const now = new Date();
  const pendingSms: PendingSms[] = [];
  const expired = await db.transaction(async (tx) => {
    const rows = await tx
      .update(listings)
      .set({ status: 'expired', updatedAt: now })
      .where(and(eq(listings.status, 'active'), lt(listings.expiresAt, now)))
      .returning({ id: listings.id, ownerId: listings.ownerId, title: listings.title });

    for (const item of rows) {
      await tx.insert(notifications).values({
        userId: item.ownerId,
        title: 'اعتبار آگهی به پایان رسید',
        description: `آگهی «${item.title}» منقضی شد. از بخش صورت‌حساب و ارتقا می‌توانید آن را تمدید کنید.`,
        type: 'system',
      });
      pendingSms.push({
        userId: item.ownerId,
        listingId: item.id,
        eventType: 'listing_expired',
        message: `اجاره: اعتبار آگهی «${item.title.slice(0, 45)}» به پایان رسید. برای تمدید وارد پنل کاربری شوید.`,
        patternArgs: [item.title.slice(0, 45), '0'],
      });
    }
    return rows;
  });

  for (const sms of pendingSms) {
    void dispatchSmsNotification(sms);
  }
  return expired.length;
}

async function applyPaidOrderEffectsTx(
  tx: DbTransaction,
  order: typeof paymentOrders.$inferSelect,
  pendingSms: PendingSms[]
) {
  // A deleted listing must never be resurrected by a late payment/promotion
  // (e.g. renew would set status back to 'active').
  if (order.listingId) {
    const [listingRow] = await tx
      .select({ status: listings.status })
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    if (listingRow?.status === 'deleted') {
      await tx.insert(notifications).values({
        userId: order.userId,
        title: `سفارش ${order.orderCode} پرداخت شد اما آگهی حذف شده است`,
        description:
          'آگهی مرتبط با این سفارش پیش‌تر حذف شده است و انتشار یا ارتقای آن انجام نمی‌شود. برای پیگیری مبلغ پرداختی با پشتیبانی تماس بگیرید.',
        type: 'system',
      });
      return;
    }
  }

  const settings = await getMonetizationSettingsRow();
  const validityDays = Math.max(7, settings.listingValidityDays || 30);
  const pelleDays = Math.max(1, Math.min(MAX_PELLE_DAYS, settings.pelleDays || DEFAULT_PELLE_DAYS));
  const now = new Date();
  const expiry = new Date(now.getTime() + validityDays * 86_400_000);
  // A renewal (free or paid) may extend a listing by at most 30 days.
  const renewalDays = getCappedRenewalDays(validityDays);
  const renewalExpiry = computeRenewalExpiry(now, validityDays);

  if (order.orderType === 'listing_fee' && order.listingId) {
    const [existingListing] = await tx
      .select()
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    const [ownerRow] = await tx
      .select({ verified: users.verified })
      .from(users)
      .where(eq(users.id, order.userId))
      .limit(1);

    const moderation = existingListing
      ? evaluateListingModeration(
          {
            title: existingListing.title,
            description: existingListing.description,
            priceDaily: Number(existingListing.priceDaily),
            deposit: Number(existingListing.deposit),
            imagesCount: Array.isArray(existingListing.images) ? existingListing.images.length : 0,
            rules: Array.isArray(existingListing.rules) ? existingListing.rules : [],
          },
          settings.bannedKeywords
        )
      : null;

    const canAutoPublishTrusted =
      Boolean(settings.autoApproveVerifiedUsers) &&
      Boolean(ownerRow?.verified) &&
      Boolean(moderation?.eligibleForAutoApprove);
    const needsAdminReview =
      Boolean(moderation?.blockedByKeywords) ||
      (Boolean(settings.requireAdminApproval) && !canAutoPublishTrusted);

    const [updatedListing] = await tx
      .update(listings)
      .set({
        status: needsAdminReview ? 'pending_review' : 'active',
        paymentStatus: 'paid',
        expiresAt: needsAdminReview ? null : expiry,
        expiryReminderSentAt: null,
        updatedAt: now,
      })
      .where(eq(listings.id, order.listingId))
      .returning({ id: listings.id, title: listings.title });
    if (updatedListing) {
      await tx.insert(notifications).values({
        userId: order.userId,
        title: needsAdminReview
          ? `پرداخت آگهی «${updatedListing.title}» تأیید شد (در صف بررسی)`
          : `پرداخت آگهی «${updatedListing.title}» تأیید و منتشر شد`,
        description: needsAdminReview
          ? 'هزینه ثبت آگهی دریافت شد. آگهی شما اکنون در صف بررسی تطابق با ضوابط و قوانین پلتفرم قرار دارد و طی ۱ تا ۲۴ ساعت آینده منتشر می‌شود.'
          : `هزینه ثبت آگهی دریافت شد و آگهی شما به مدت ${validityDays.toLocaleString('fa-IR')} روز در سایت منتشر شد.`,
        type: 'system',
      });
    }
    if (needsAdminReview && updatedListing) {
      const admins = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.isAdmin, true));
      for (const admin of admins) {
        if (admin.id === order.userId) continue;
        await tx.insert(notifications).values({
          userId: admin.id,
          title: 'آگهی پرداخت‌شده منتظر بررسی (۱ تا ۲۴ ساعت)',
          description: `هزینه آگهی «${updatedListing.title}» پرداخت شد و اکنون منتظر بررسی ضوابط و تأیید نهایی شما در پنل مدیریت است.`,
          type: 'safety',
        });
      }
    }
  } else if (order.orderType === 'ladder' && order.listingId) {
    const [currentListing] = await tx
      .select({ id: listings.id, title: listings.title, status: listings.status, expiresAt: listings.expiresAt })
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    if (
      currentListing &&
      isListingEligibleForActivePromotion(currentListing.status, currentListing.expiresAt, now)
    ) {
      await tx
        .update(listings)
        .set({
          ladderedAt: now,
          ladderCount: sql`${listings.ladderCount} + 1`,
          updatedAt: now,
        })
        .where(eq(listings.id, order.listingId));
      const isFreeQuota = order.paymentMethod === 'free_quota' && !order.couponCode;
      await tx.insert(notifications).values({
        userId: order.userId,
        title: isFreeQuota
          ? `نردبان رایگان آگهی «${currentListing.title}» انجام شد`
          : `نردبان آگهی «${currentListing.title}» انجام شد`,
        description: isFreeQuota
          ? 'آگهی شما با استفاده از سهمیه رایگان نردبان به بالای فهرست آگهی‌های عادی منتقل شد.'
          : 'آگهی شما با موفقیت به بالای فهرست آگهی‌های عادی منتقل شد.',
        type: 'system',
      });
      pendingSms.push({
        userId: order.userId,
        listingId: order.listingId,
        eventType: 'promotion_applied',
        message: `اجاره: نردبان برای آگهی «${currentListing.title.slice(0, 45)}» با موفقیت انجام شد و به بالای لیست منتقل گردید.`,
        patternArgs: [currentListing.title.slice(0, 45), 'نردبان شد'],
      });
    }
  } else if (order.orderType === 'pelle' && order.listingId) {
    const [currentListing] = await tx
      .select({ id: listings.id, title: listings.title, status: listings.status, expiresAt: listings.expiresAt })
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    const pelleUntil = computeCappedPromotionEnd(now, pelleDays, currentListing?.expiresAt);
    if (currentListing && currentListing.status === 'active' && pelleUntil) {
      await tx
        .update(listings)
        .set({
          pelleUntil,
          ladderedAt: now,
          updatedAt: now,
        })
        .where(eq(listings.id, order.listingId));
      const pelleUntilLabel = pelleUntil.toLocaleDateString('fa-IR');
      const isFreeQuota = order.paymentMethod === 'free_quota' && !order.couponCode;
      await tx.insert(notifications).values({
        userId: order.userId,
        title: isFreeQuota
          ? `پله رایگان آگهی «${currentListing.title}» فعال شد`
          : `پله آگهی «${currentListing.title}» فعال شد`,
        description: isFreeQuota
          ? `آگهی شما با استفاده از سهمیه رایگان پله تا پایان اعتبار دوره فعلی آگهی (${pelleUntilLabel}) با نشان «پله» در بالای فهرست نمایش داده می‌شود.`
          : `آگهی شما تا ${pelleUntilLabel} (حداکثر تا پایان اعتبار ماه جاری یا دوره تمدید) با نشان «پله» در بالای فهرست نمایش داده می‌شود.`,
        type: 'system',
      });
      pendingSms.push({
        userId: order.userId,
        listingId: order.listingId,
        eventType: 'promotion_applied',
        message: `اجاره: پله برای آگهی «${currentListing.title.slice(0, 45)}» تا ${pelleUntilLabel} فعال شد.`,
        patternArgs: [currentListing.title.slice(0, 45), `پله تا ${pelleUntilLabel}`],
      });
    }
  } else if (order.orderType === 'urgent' && order.listingId) {
    const [currentListing] = await tx
      .select({ id: listings.id, title: listings.title, status: listings.status, expiresAt: listings.expiresAt })
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    const urgentUntil = computeCappedPromotionEnd(now, 7, currentListing?.expiresAt);
    if (currentListing && currentListing.status === 'active' && urgentUntil) {
      await tx
        .update(listings)
        .set({ isUrgent: true, urgentUntil, updatedAt: now })
        .where(eq(listings.id, order.listingId));
      const urgentUntilLabel = urgentUntil.toLocaleDateString('fa-IR');
      const isFreeQuota = order.paymentMethod === 'free_quota' && !order.couponCode;
      await tx.insert(notifications).values({
        userId: order.userId,
        title: isFreeQuota
          ? `نشان فوری رایگان آگهی «${currentListing.title}» فعال شد`
          : `نشان فوری آگهی «${currentListing.title}» فعال شد`,
        description: isFreeQuota
          ? `نشان «فوری» با استفاده از سهمیه رایگان تا ${urgentUntilLabel} (حداکثر تا پایان اعتبار دوره فعلی آگهی) نمایش داده می‌شود.`
          : `نشان «فوری» تا ${urgentUntilLabel} (حداکثر تا پایان اعتبار دوره فعلی آگهی) روی آگهی شما نمایش داده می‌شود.`,
        type: 'system',
      });
    }
  } else if (order.orderType === 'renew' && order.listingId) {
    // Defense in depth (creation now rejects ineligible renewals too): a
    // renewal may only (re)activate a listing whose publication fee was
    // already settled and that sits in a renewable state. It must never
    // bypass the payment/moderation queue for pending listings.
    const [currentListing] = await tx
      .select({ status: listings.status, paymentStatus: listings.paymentStatus, title: listings.title })
      .from(listings)
      .where(eq(listings.id, order.listingId))
      .limit(1);
    const renewableStatus =
      currentListing &&
      (currentListing.status === 'active' ||
        currentListing.status === 'expired' ||
        currentListing.status === 'paused');
    const settled =
      currentListing &&
      (currentListing.paymentStatus === 'paid' || currentListing.paymentStatus === 'waived');
    const [l] =
      currentListing && renewableStatus && settled
        ? await tx
            .update(listings)
            .set({ status: 'active', expiresAt: renewalExpiry, expiryReminderSentAt: null, updatedAt: now })
            .where(eq(listings.id, order.listingId))
            .returning({ title: listings.title })
        : [];
    if (currentListing && !l) {
      await tx.insert(notifications).values({
        userId: order.userId,
        title: `تمدید سفارش ${order.orderCode} اعمال نشد`,
        description: `سفارش تمدید آگهی «${currentListing.title}» پرداخت شد، اما آگهی در وضعیت قابل تمدید نیست یا هزینه انتشار آن هنوز تسویه نشده است؛ بنابراین تمدید اعمال نشد. برای پیگیری مبلغ پرداختی با پشتیبانی تماس بگیرید.`,
        type: 'system',
      });
    }
    if (l) {
      const isFreeQuota = order.paymentMethod === 'free_quota' && !order.couponCode;
      await tx.insert(notifications).values({
        userId: order.userId,
        title: isFreeQuota
          ? `آگهی «${l.title}» به‌صورت رایگان تمدید شد`
          : `آگهی «${l.title}» تمدید شد`,
        description: isFreeQuota
          ? `اعتبار آگهی شما با استفاده از سهمیه رایگان به مدت ${renewalDays.toLocaleString('fa-IR')} روز دیگر تمدید شد.`
          : `اعتبار آگهی شما به مدت ${renewalDays.toLocaleString('fa-IR')} روز دیگر تمدید شد.`,
        type: 'system',
      });
      pendingSms.push({
        userId: order.userId,
        listingId: order.listingId,
        eventType: 'promotion_applied',
        message: `اجاره: آگهی «${l.title.slice(0, 45)}» به مدت ${renewalDays.toLocaleString('fa-IR')} روز تمدید شد.`,
        patternArgs: [l.title.slice(0, 45), 'تمدید شد'],
      });
    }
  } else if (order.orderType === 'package_pro') {
    const proListings = Math.max(0, Math.trunc(Number(settings.proPackageListings ?? 10) || 0));
    await tx
      .update(users)
      .set({
        monetizationPlan: 'pro',
        planExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
        adCreditBalance: sql`${users.adCreditBalance} + ${proListings}`,
        updatedAt: now,
      })
      .where(eq(users.id, order.userId));
  } else if (order.orderType === 'package_agency') {
    const agencyListings = Math.max(
      0,
      Math.trunc(Number(settings.agencyPackageListings ?? 35) || 0)
    );
    await tx
      .update(users)
      .set({
        monetizationPlan: 'agency',
        planExpiresAt: new Date(now.getTime() + 30 * 86_400_000),
        adCreditBalance: sql`${users.adCreditBalance} + ${agencyListings}`,
        updatedAt: now,
      })
      .where(eq(users.id, order.userId));
  } else if (order.orderType === 'wallet_topup') {
    const [updatedUser] = await tx
      .update(users)
      .set({
        walletBalance: sql`${users.walletBalance} + ${Number(order.amount)}`,
        updatedAt: now,
      })
      .where(eq(users.id, order.userId))
      .returning({ walletBalance: users.walletBalance });
    await tx.insert(notifications).values({
      userId: order.userId,
      title: 'کیف پول شما شارژ شد',
      description: `مبلغ ${Number(order.amount).toLocaleString('fa-IR')} تومان به موجودی کیف پول شما افزوده شد. موجودی فعلی: ${Number(updatedUser?.walletBalance ?? 0).toLocaleString('fa-IR')} تومان`,
      type: 'payment',
    });
  } else if (order.orderType === 'rental_commission' && order.rentalRequestId) {
    const [reqRow] = await tx
      .select()
      .from(rentalRequests)
      .where(eq(rentalRequests.id, order.rentalRequestId))
      .limit(1);
    if (!reqRow) return;

    // Renter-side share invoice: paying it never changes the request
    // status (the owner's approval already happened). It only marks the
    // renter share as paid in the invoice breakdown.
    if (order.id === reqRow.renterCommissionOrderId) {
      await tx
        .update(rentalRequests)
        .set({
          renterCommissionAmount: Number(order.amount),
          renterCommissionOrderId: order.id,
          updatedAt: now,
        })
        .where(eq(rentalRequests.id, reqRow.id));
      const [listingRow] = await tx
        .select({ title: listings.title })
        .from(listings)
        .where(eq(listings.id, reqRow.listingId))
        .limit(1);
      await tx.insert(notifications).values({
        userId: reqRow.renterId,
        title: `سهم کارمزد اجاره «${listingRow?.title ?? 'کالا'}» پرداخت شد`,
        description: `مبلغ ${Number(order.amount).toLocaleString('fa-IR')} تومان به‌عنوان سهم اجاره‌گیرنده از کارمزد درخواست «${listingRow?.title ?? 'کالا'}» (${reqRow.startDateLabel} تا ${reqRow.endDateLabel}) ثبت شد.`,
        type: 'payment',
      });
      return;
    }

    const commissionStatus = order.status === 'waived' ? 'waived' : 'paid';
    const [listingRow] = await tx
      .select({ title: listings.title })
      .from(listings)
      .where(eq(listings.id, reqRow.listingId))
      .limit(1);
    const listingTitle = listingRow?.title ?? 'کالا';

    if (reqRow.status === 'در انتظار تایید') {
      const periodKey = getJalaliYearMonthKey(now);
      await tx
        .insert(listingMonthlyRentalStats)
        .values({
          listingId: reqRow.listingId,
          periodKey,
          approvedCount: 0,
          updatedAt: now,
        })
        .onConflictDoNothing();
      await tx
        .select({ id: listingMonthlyRentalStats.id })
        .from(listingMonthlyRentalStats)
        .where(
          and(
            eq(listingMonthlyRentalStats.listingId, reqRow.listingId),
            eq(listingMonthlyRentalStats.periodKey, periodKey)
          )
        )
        .for('update');
      await tx
        .update(listingMonthlyRentalStats)
        .set({
          approvedCount: sql`${listingMonthlyRentalStats.approvedCount} + 1`,
          updatedAt: now,
        })
        .where(
          and(
            eq(listingMonthlyRentalStats.listingId, reqRow.listingId),
            eq(listingMonthlyRentalStats.periodKey, periodKey)
          )
        );

      await tx
        .update(rentalRequests)
        .set({
          status: 'تایید شده',
          approvedAt: now,
          commissionAmount: Number(order.amount),
          commissionStatus,
          commissionOrderId: order.id,
          updatedAt: now,
        })
        .where(eq(rentalRequests.id, reqRow.id));

      await tx.insert(notifications).values({
        userId: reqRow.ownerId,
        title: `کارمزد تأیید شد و درخواست «${listingTitle}» تایید گردید`,
        description: `پرداخت کارمزد سفارش ${order.orderCode} ثبت شد و درخواست اجاره (${reqRow.startDateLabel} تا ${reqRow.endDateLabel}) به‌صورت خودکار تأیید شد.`,
        type: 'request',
      });
      await tx.insert(notifications).values({
        userId: reqRow.renterId,
        title: `وضعیت درخواست «${listingTitle}» تغییر کرد`,
        description: `وضعیت جدید: تایید شده (${reqRow.startDateLabel} تا ${reqRow.endDateLabel}).`,
        type: 'request',
      });

      // Optional renter-side share (default 0%): invoiced transparently
      // in the renter's billing without gating the approval above.
      await ensureRenterCommissionInvoice(
        tx,
        {
          id: reqRow.id,
          listingId: reqRow.listingId,
          renterId: reqRow.renterId,
          rentalFee: Number(reqRow.rentalFee),
          startDateLabel: reqRow.startDateLabel,
          endDateLabel: reqRow.endDateLabel,
          renterCommissionOrderId: reqRow.renterCommissionOrderId ?? null,
        },
        settings.renterCommissionPercent ?? 0,
        now
      );
    } else {
      await tx
        .update(rentalRequests)
        .set({
          commissionAmount: Number(order.amount),
          commissionStatus,
          commissionOrderId: order.id,
          updatedAt: now,
        })
        .where(eq(rentalRequests.id, reqRow.id));
      await tx.insert(notifications).values({
        userId: reqRow.ownerId,
        title: `کارمزد سفارش ${order.orderCode} ثبت شد`,
        description: `این کارمزد مربوط به درخواست اجاره «${listingTitle}» بود که وضعیت فعلی آن «${reqRow.status}» است. در صورت نیاز به پیگیری با پشتیبانی تماس بگیرید.`,
        type: 'system',
      });
    }
  }
}


/**
 * Send in-app payment reminders for orders that are still unpaid
 * ('pending', or 'rejected' by an admin) so owners complete payment
 * instead of leaving listings unpublished / promotions unapplied.
 * De-duping uses the order code embedded in each reminder description
 * («کد سفارش: …»): at most PAYMENT_REMINDER_MAX_COUNT reminders per order,
 * at least PAYMENT_REMINDER_INTERVAL_MS apart, anchored at the latest of
 * order creation, the previous reminder, or the admin rejection notice.
 * Orders awaiting admin review already have a tracking code submitted,
 * so they are intentionally not nudged. Runs from the periodic sweeps in
 * both the Express (server.ts) and Next.js (instrumentation.ts) servers.
 */
export async function sendUnpaidPaymentReminders(): Promise<{
  reminded: number;
  scanned: number;
}> {
  const nowMs = Date.now();
  const orders = await db
    .select({
      id: paymentOrders.id,
      orderCode: paymentOrders.orderCode,
      userId: paymentOrders.userId,
      listingId: paymentOrders.listingId,
      orderType: paymentOrders.orderType,
      amount: paymentOrders.amount,
      status: paymentOrders.status,
      createdAt: paymentOrders.createdAt,
    })
    .from(paymentOrders)
    .where(inArray(paymentOrders.status, ['pending', 'rejected']))
    .orderBy(asc(paymentOrders.createdAt))
    .limit(200);

  if (orders.length === 0) return { reminded: 0, scanned: 0 };

  const listingIds = Array.from(
    new Set(orders.map((o) => o.listingId).filter((v): v is number => v !== null)),
  );
  const listingTitleById = new Map<number, string>();
  if (listingIds.length > 0) {
    const rows = await db
      .select({ id: listings.id, title: listings.title })
      .from(listings)
      .where(inArray(listings.id, listingIds));
    for (const row of rows) listingTitleById.set(row.id, row.title);
  }

  let reminded = 0;
  for (const order of orders) {
    if (Number(order.amount) <= 0) continue;

    const marker = `${PAYMENT_REMINDER_MARKER_PREFIX} ${order.orderCode}`;
    const [agg] = await db
      .select({
        sentCount: count(),
        lastSentAt: max(notifications.createdAt),
      })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, order.userId),
          eq(notifications.type, PAYMENT_NOTIFICATION_TYPE),
          like(notifications.description, `%${marker}%`),
        ),
      );

    const anchorTimes = [order.createdAt.getTime()];
    if (agg?.lastSentAt) anchorTimes.push(new Date(agg.lastSentAt).getTime());
    if (order.status === 'rejected') {
      const [rejection] = await db
        .select({ createdAt: notifications.createdAt })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, order.userId),
            eq(notifications.title, `عدم تأیید سفارش ${order.orderCode}`),
          ),
        )
        .orderBy(desc(notifications.createdAt))
        .limit(1);
      if (rejection) anchorTimes.push(rejection.createdAt.getTime());
    }

    if (
      !shouldSendPaymentReminder({
        now: nowMs,
        lastSentAt: Math.max(...anchorTimes),
        sentCount: Number(agg?.sentCount ?? 0),
      })
    ) {
      continue;
    }

    const message = buildOrderPaymentReminder({
      orderCode: order.orderCode,
      orderType: order.orderType,
      amount: Number(order.amount),
      listingTitle: order.listingId ? listingTitleById.get(order.listingId) ?? null : null,
    });
    await db.insert(notifications).values({
      userId: order.userId,
      title: message.title,
      description: message.description,
      type: PAYMENT_NOTIFICATION_TYPE,
    });
    reminded += 1;
  }

  return { reminded, scanned: orders.length };
}

export async function getUserOrdersAndListings(userId: number) {
  const [orderRows, myListingRows, userRow, listingTitleRows, settings] = await Promise.all([
    db
      .select()
      .from(paymentOrders)
      .where(eq(paymentOrders.userId, userId))
      .orderBy(desc(paymentOrders.createdAt)),
    db
      .select({
        id: listings.id,
        title: listings.title,
        description: listings.description,
        city: listings.city,
        neighborhood: listings.neighborhood,
        priceDaily: listings.priceDaily,
        deposit: listings.deposit,
        status: listings.status,
        paymentStatus: listings.paymentStatus,
        isUrgent: listings.isUrgent,
        pelleUntil: listings.pelleUntil,
        ownerEditCount: listings.ownerEditCount,
        ladderCount: listings.ladderCount,
        ladderedAt: listings.ladderedAt,
        expiresAt: listings.expiresAt,
        listingFeeAmount: listings.listingFeeAmount,
        rejectionReason: listings.rejectionReason,
        reviewedAt: listings.reviewedAt,
      })
      .from(listings)
      .where(and(eq(listings.ownerId, userId), ne(listings.status, 'deleted')))
      .orderBy(desc(listings.createdAt)),
    db.select().from(users).where(eq(users.id, userId)).limit(1),
    // Titles for orders whose listing was soft-deleted (history stays readable).
    db
      .select({ id: listings.id, title: listings.title })
      .from(listings)
      .where(eq(listings.ownerId, userId)),
    getMonetizationSettingsRow(),
  ]);

  const listingMap = new Map(listingTitleRows.map((l) => [l.id, l.title]));
  const u = userRow[0];
  const now = new Date();
  const isFreeQuotaOrder = (o: typeof orderRows[number]) =>
    o.paymentMethod === 'free_quota' &&
    !o.couponCode &&
    (o.status === 'paid' || o.status === 'waived');

  const usedFreeListingCount = orderRows.filter(
    (o) => o.orderType === 'listing_fee' && isFreeQuotaOrder(o)
  ).length;
  const listingQuota = getRemainingListingFreeCount({
    userCreatedAt: u?.createdAt,
    freeListingDays: settings.freeListingDays,
    freeListingMaxCount: settings.freeListingMaxCount,
    usedFreeListingCount,
    now,
  });
  // Count-based free listing (maxCount > 0) has no signup-window end date;
  // the legacy unlimited mode (maxCount = 0) still reports its window end.
  const freeListingEndsAt =
    settings.freeListingMaxCount > 0
      ? null
      : getQuotaEndsAt(u?.createdAt, settings.freeListingDays);
  // Free pelle is USER-wide: a user with multiple listings can only use
  // the free pelle quota for one listing (or up to configured total per user).
  const usedFreePelleTotalCount = orderRows.filter(
    (o) => o.orderType === 'pelle' && isFreeQuotaOrder(o)
  ).length;
  const userPelleQuota = getRemainingPromotionFreeCount({
    userCreatedAt: u?.createdAt,
    days: settings.freePelleDays,
    maxCountPerListing: settings.freePellePerListingCount,
    usedCountForListing: usedFreePelleTotalCount,
    now,
  });
  const freePelleWindowActive =
    settings.freePellePerListingCount > 0 &&
    isWithinQuotaDays(u?.createdAt, settings.freePelleDays, now);
  const freePelleEndsAt = getQuotaEndsAt(u?.createdAt, settings.freePelleDays);

  const countUsedPromoByListing = (orderType: 'ladder' | 'urgent' | 'renew') => {
    const map = new Map<number, number>();
    for (const o of orderRows) {
      if (o.orderType === orderType && o.listingId != null && isFreeQuotaOrder(o)) {
        map.set(o.listingId, (map.get(o.listingId) ?? 0) + 1);
      }
    }
    return map;
  };
  const usedLadderMap = countUsedPromoByListing('ladder');
  const usedUrgentMap = countUsedPromoByListing('urgent');
  // Free renewal is USER-wide: one shared remaining count for every listing
  // (default: exactly one free renewal per user, on a single listing).
  const usedFreeRenewTotalCount = orderRows.filter(
    (o) => o.orderType === 'renew' && isFreeQuotaOrder(o),
  ).length;
  const userRenewQuota = getRemainingUserFreeRenewCount({
    maxCountPerUser: settings.freeRenewCount,
    usedCountForUser: usedFreeRenewTotalCount,
  });

  return {
    monetizationPlan: u?.monetizationPlan ?? 'free',
    adCreditBalance: u?.adCreditBalance ?? 0,
    walletBalance: u?.walletBalance ?? 0,
    freeListingEligible: listingQuota.eligible,
    freeListingUntil: freeListingEndsAt ? freeListingEndsAt.toLocaleDateString('fa-IR') : null,
    freeListingRemaining: listingQuota.remaining,
    freePelleWindowActive,
    freePelleUserRemaining: userPelleQuota.remaining,
    freePelleUsedCount: usedFreePelleTotalCount,
    freePelleUntil: freePelleEndsAt ? freePelleEndsAt.toLocaleDateString('fa-IR') : null,
    smsOptIn: u?.smsOptIn ?? true,
    kycStatus: u?.kycStatus ?? 'unverified',
    nationalCodeMasked:
      u?.nationalCode && u.nationalCode.length === 10
        ? `${u.nationalCode.slice(0, 3)}****${u.nationalCode.slice(-3)}`
        : null,
    bankCardLast4: u?.bankCardLast4 ?? null,
    renterRating: u?.renterRating ?? 5,
    renterReviewCount: u?.renterReviewCount ?? 0,
    isBlacklisted: u?.isBlacklisted ?? false,
    orders: orderRows.map((o) => ({
      id: String(o.id),
      orderCode: o.orderCode,
      listingId: o.listingId ? String(o.listingId) : undefined,
      listingTitle: o.listingId ? listingMap.get(o.listingId) : undefined,
      orderType: o.orderType as 'listing_fee' | 'ladder' | 'pelle' | 'urgent' | 'renew' | 'package_pro' | 'package_agency' | 'rental_commission' | 'wallet_topup',
      amount: Number(o.amount),
      discountAmount: Number(o.discountAmount ?? 0),
      couponCode: o.couponCode ?? undefined,
      status: o.status as 'pending' | 'awaiting_review' | 'paid' | 'rejected' | 'waived',
      paymentMethod: o.paymentMethod as 'manual_card' | 'free_quota' | 'gateway_pending' | 'admin_waived' | 'wallet',
      trackingRef: o.trackingRef ?? undefined,
      payerCardLast4: o.payerCardLast4 ?? undefined,
      payerName: o.payerName ?? undefined,
      receiptImageUrl: o.receiptImageUrl ?? undefined,
      trackingAttempts: o.trackingAttempts ?? 0,
      adminNote: o.adminNote ?? undefined,
      paidAt: o.paidAt ? o.paidAt.toISOString() : undefined,
      createdAt: o.createdAt.toLocaleDateString('fa-IR'),
    })),
    listingsMeta: myListingRows.map((l) => {
      const ladderQ = getRemainingPromotionFreeCount({
        userCreatedAt: u?.createdAt,
        days: settings.freeLadderDays,
        maxCountPerListing: settings.freeLadderCount,
        usedCountForListing: usedLadderMap.get(l.id) ?? 0,
        now,
      });
      const urgentQ = getRemainingPromotionFreeCount({
        userCreatedAt: u?.createdAt,
        days: settings.freeUrgentDays,
        maxCountPerListing: settings.freeUrgentCount,
        usedCountForListing: usedUrgentMap.get(l.id) ?? 0,
        now,
      });
      const renewQ = userRenewQuota;
      return {
        id: String(l.id),
        title: l.title,
        description: l.description,
        city: l.city,
        neighborhood: l.neighborhood,
        priceDaily: Number(l.priceDaily),
        deposit: Number(l.deposit),
        status: l.status,
        paymentStatus: l.paymentStatus,
        isUrgent: l.isUrgent,
        isPelle: Boolean(l.pelleUntil && l.pelleUntil > now),
        pelleUntil: l.pelleUntil && l.pelleUntil > now ? l.pelleUntil.toLocaleDateString('fa-IR') : undefined,
        canPromoteActive: isListingEligibleForActivePromotion(l.status, l.expiresAt, now),
        freePelleAvailable: userPelleQuota.eligible,
        freePelleRemaining: userPelleQuota.remaining,
        freeLadderRemaining: ladderQ.remaining,
        freeUrgentRemaining: urgentQ.remaining,
        freeRenewRemaining: renewQ.remaining,
        ownerEditCount: l.ownerEditCount ?? 0,
        editsRemaining: getListingEditsRemaining(l.status, l.ownerEditCount ?? 0),
        ladderCount: l.ladderCount ?? 0,
        ladderedAt: l.ladderedAt ? l.ladderedAt.toLocaleDateString('fa-IR') : undefined,
        expiresAt: l.expiresAt ? l.expiresAt.toLocaleDateString('fa-IR') : undefined,
        listingFeeAmount: Number(l.listingFeeAmount),
        rejectionReason: l.rejectionReason ?? undefined,
        reviewedAt: l.reviewedAt ? l.reviewedAt.toLocaleDateString('fa-IR') : undefined,
      };
    }),
  };
}

export async function getAdminDashboardData() {
  // List payloads still return full collections for the admin console, but
  // every statistic is now aggregated in SQL (GROUP BY / COUNT / FILTER)
  // instead of loading reviews, favorites, coupons and SMS logs in full
  // and counting them in memory. The per-order rejected-count lookup was
  // O(orders^2); it is a single GROUP BY now.
  const currentPeriodKey = getJalaliYearMonthKey(new Date());
  const [
    settings,
    allUsers,
    allListings,
    allSpecs,
    allOrders,
    allRequests,
    allReports,
    allBlacklist,
    currentMonthlyStats,
    listingsByStatus,
    ordersByStatus,
    usersByKycStatus,
    openReportsCountRow,
    blacklistCountRow,
    activeCouponsCountRow,
    smsLogsCountRow,
    rentalRequestsCountRow,
    listingRequestCounts,
    listingReviewCounts,
    listingFavoriteCounts,
    userListingCounts,
    userOrderStatsRows,
    userRejectedManualCounts,
    requestsAsRenterCounts,
    requestsAsOwnerCounts,
  ] = await Promise.all([
    getMonetizationSettingsRow(),
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select().from(listings).where(ne(listings.status, 'deleted')).orderBy(desc(listings.createdAt)),
    db.select().from(listingSpecs),
    db.select().from(paymentOrders).orderBy(desc(paymentOrders.createdAt)),
    db.select().from(rentalRequests).orderBy(desc(rentalRequests.createdAt)),
    db.select().from(safetyReports).orderBy(desc(safetyReports.createdAt)),
    db.select().from(blacklistEntries).orderBy(desc(blacklistEntries.createdAt)),
    db
      .select({
        listingId: listingMonthlyRentalStats.listingId,
        approvedCount: listingMonthlyRentalStats.approvedCount,
      })
      .from(listingMonthlyRentalStats)
      .where(eq(listingMonthlyRentalStats.periodKey, currentPeriodKey)),
    // Dashboard headline stats, aggregated by status in SQL.
    db
      .select({ status: listings.status, value: count() })
      .from(listings)
      .where(ne(listings.status, 'deleted'))
      .groupBy(listings.status),
    db
      .select({
        status: paymentOrders.status,
        value: count(),
        amount: sql<number>`coalesce(sum(${paymentOrders.amount}), 0)::float8`,
      })
      .from(paymentOrders)
      .groupBy(paymentOrders.status),
    db
      .select({ kycStatus: users.kycStatus, value: count() })
      .from(users)
      .groupBy(users.kycStatus),
    db.select({ value: count() }).from(safetyReports).where(ne(safetyReports.status, 'resolved')),
    db.select({ value: count() }).from(blacklistEntries),
    db.select({ value: count() }).from(discountCodes).where(eq(discountCodes.isActive, true)),
    db.select({ value: count() }).from(smsLogs),
    db.select({ value: count() }).from(rentalRequests),
    // Per-listing counters (requests / reviews / favorites).
    db
      .select({ listingId: rentalRequests.listingId, value: count() })
      .from(rentalRequests)
      .groupBy(rentalRequests.listingId),
    db
      .select({ listingId: reviews.listingId, value: count() })
      .from(reviews)
      .groupBy(reviews.listingId),
    db
      .select({ listingId: favorites.listingId, value: count() })
      .from(favorites)
      .groupBy(favorites.listingId),
    // Per-user counters.
    db
      .select({
        ownerId: listings.ownerId,
        listingsCount: count(),
        activeListingsCount: sql<number>`count(*) filter (where ${listings.status} = 'active')::int`,
      })
      .from(listings)
      .where(ne(listings.status, 'deleted'))
      .groupBy(listings.ownerId),
    db
      .select({
        userId: paymentOrders.userId,
        ordersCount: count(),
        totalSpent: sql<number>`coalesce(sum(${paymentOrders.amount}) filter (where ${paymentOrders.status} = 'paid'), 0)::float8`,
      })
      .from(paymentOrders)
      .groupBy(paymentOrders.userId),
    db
      .select({ userId: paymentOrders.userId, value: count() })
      .from(paymentOrders)
      .where(
        and(
          eq(paymentOrders.status, 'rejected'),
          eq(paymentOrders.paymentMethod, 'manual_card')
        )
      )
      .groupBy(paymentOrders.userId),
    db
      .select({ renterId: rentalRequests.renterId, value: count() })
      .from(rentalRequests)
      .groupBy(rentalRequests.renterId),
    db
      .select({ ownerId: rentalRequests.ownerId, value: count() })
      .from(rentalRequests)
      .groupBy(rentalRequests.ownerId),
  ]);

  const now = new Date();
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const listingMap = new Map(allListings.map((l) => [l.id, l]));
  const monthlyApprovedByListing = new Map(
    currentMonthlyStats.map((s) => [s.listingId, Number(s.approvedCount ?? 0)])
  );

  // Specs are payload data (rendered per listing), grouped in memory.
  const specsByListing = new Map<number, { label: string; value: string }[]>();
  for (const s of allSpecs) {
    const arr = specsByListing.get(s.listingId) ?? [];
    arr.push({ label: s.label, value: s.value });
    specsByListing.set(s.listingId, arr);
  }

  // Per-listing stats from the SQL GROUP BY rows above.
  const listingStats = new Map<number, { requests: number; reviews: number; favorites: number }>();
  const bumpListing = (id: number, key: 'requests' | 'reviews' | 'favorites', value: number) => {
    const cur = listingStats.get(id) ?? { requests: 0, reviews: 0, favorites: 0 };
    cur[key] = value;
    listingStats.set(id, cur);
  };
  for (const r of listingRequestCounts) bumpListing(r.listingId, 'requests', Number(r.value));
  for (const r of listingReviewCounts) bumpListing(r.listingId, 'reviews', Number(r.value));
  for (const r of listingFavoriteCounts) bumpListing(r.listingId, 'favorites', Number(r.value));

  // Per-user stats from the SQL GROUP BY rows above.
  const userStats = new Map<
    number,
    { listings: number; activeListings: number; orders: number; totalSpent: number; requestsAsRenter: number; requestsAsOwner: number }
  >();
  const ensureUserStat = (id: number) => {
    let cur = userStats.get(id);
    if (!cur) {
      cur = { listings: 0, activeListings: 0, orders: 0, totalSpent: 0, requestsAsRenter: 0, requestsAsOwner: 0 };
      userStats.set(id, cur);
    }
    return cur;
  };
  for (const r of userListingCounts) {
    const st = ensureUserStat(r.ownerId);
    st.listings = Number(r.listingsCount);
    st.activeListings = Number(r.activeListingsCount);
  }
  for (const r of userOrderStatsRows) {
    const st = ensureUserStat(r.userId);
    st.orders = Number(r.ordersCount);
    st.totalSpent = Number(r.totalSpent ?? 0);
  }
  for (const r of requestsAsRenterCounts) ensureUserStat(r.renterId).requestsAsRenter = Number(r.value);
  for (const r of requestsAsOwnerCounts) ensureUserStat(r.ownerId).requestsAsOwner = Number(r.value);

  const rejectedManualByUser = new Map(
    userRejectedManualCounts.map((r) => [r.userId, Number(r.value)])
  );

  // Open listing-report counts per listing. targetRef is free text
  // ('listing/12', '#12', '12', or the raw listing title), so matching
  // stays in JS, but it is a single O(reports + listings) pass instead
  // of filtering every report for every listing. A report matching both
  // by parsed id and by title still counts once for that listing.
  const openReportsByListing = new Map<number, number>();
  {
    const byParsedId = new Map<number, number>();
    const byTitle = new Map<string, number>();
    const matchedBoth = new Map<number, number>();
    for (const r of allReports) {
      if (r.reportType !== 'listing' || r.status === 'resolved' || !r.targetRef) continue;
      const title = r.targetRef.trim();
      byTitle.set(title, (byTitle.get(title) ?? 0) + 1);
      const m = r.targetRef.match(/(?:listing\/|#)?(\d+)/);
      if (m) {
        const id = Number(m[1]);
        byParsedId.set(id, (byParsedId.get(id) ?? 0) + 1);
        if (listingMap.get(id)?.title.trim() === title) {
          matchedBoth.set(id, (matchedBoth.get(id) ?? 0) + 1);
        }
      }
    }
    for (const l of allListings) {
      openReportsByListing.set(
        l.id,
        (byParsedId.get(l.id) ?? 0) +
          (byTitle.get(l.title.trim()) ?? 0) -
          (matchedBoth.get(l.id) ?? 0)
      );
    }
  }

  // Headline stats from the SQL aggregates above.
  const listingsStatusCount = new Map(listingsByStatus.map((r) => [r.status, Number(r.value)]));
  const ordersStatusCount = new Map(ordersByStatus.map((r) => [r.status, Number(r.value)]));
  const ordersStatusAmount = new Map(ordersByStatus.map((r) => [r.status, Number(r.amount ?? 0)]));
  const kycStatusCount = new Map(usersByKycStatus.map((r) => [r.kycStatus, Number(r.value)]));
  const totalPaidRevenue = ordersStatusAmount.get('paid') ?? 0;
  const pendingOrdersCount =
    (ordersStatusCount.get('pending') ?? 0) + (ordersStatusCount.get('awaiting_review') ?? 0);
  const pendingListingsCount = listingsStatusCount.get('pending_payment') ?? 0;
  const pendingReviewListingsCount = listingsStatusCount.get('pending_review') ?? 0;
  const rejectedListingsCount = listingsStatusCount.get('rejected') ?? 0;
  const totalUsersCount = [...kycStatusCount.values()].reduce((sum, v) => sum + v, 0);
  const pendingKycCount = kycStatusCount.get('pending') ?? 0;
  const openReportsCount = Number(openReportsCountRow[0]?.value ?? 0);
  const blacklistCount = Number(blacklistCountRow[0]?.value ?? 0);
  const activeCouponsCount = Number(activeCouponsCountRow[0]?.value ?? 0);
  // Legacy semantics preserved: smsSentCount previously counted every
  // sms_logs row (not only status='sent'), because all rows were loaded.
  const smsSentCount = Number(smsLogsCountRow[0]?.value ?? 0);
  const totalRentalRequestsCount = Number(rentalRequestsCountRow[0]?.value ?? 0);

  return {
    settings: {
      itemListingFee: Number(settings.itemListingFee),
      shortStayListingFee: Number(settings.shortStayListingFee),
      longTermListingFee: Number(settings.longTermListingFee),
      ladderFee: Number(settings.ladderFee),
      pelleFee: Number(settings.pelleFee),
      pelleDays: settings.pelleDays,
      urgentFee: Number(settings.urgentFee),
      renewFee: Number(settings.renewFee),
      proPackagePrice: Number(settings.proPackagePrice),
      proPackageListings: settings.proPackageListings ?? 10,
      agencyPackageListings: settings.agencyPackageListings ?? 35,
      agencyPackagePrice: Number(settings.agencyPackagePrice),
      listingValidityDays: settings.listingValidityDays,
      reminderDaysBeforeExpiry: settings.reminderDaysBeforeExpiry,
      smsNotificationsEnabled: settings.smsNotificationsEnabled,
      welcomeCreditAmount: settings.welcomeCreditAmount,
      firstListingFree: settings.firstListingFree,
      freeListingDays: settings.freeListingDays,
      freeListingMaxCount: settings.freeListingMaxCount,
      freePelleDays: settings.freePelleDays,
      freePellePerListingCount: settings.freePellePerListingCount,
      freeLadderDays: settings.freeLadderDays,
      freeLadderCount: settings.freeLadderCount,
      freeUrgentDays: settings.freeUrgentDays,
      freeUrgentCount: settings.freeUrgentCount,
      freeRenewDays: settings.freeRenewDays,
      freeRenewCount: settings.freeRenewCount,
      freeApprovedRentalsPerMonth:
        settings.freeApprovedRentalsPerMonth ?? DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
      rentalCommissionPercent:
        settings.rentalCommissionPercent ?? DEFAULT_RENTAL_COMMISSION_PERCENT,
      renterCommissionPercent: settings.renterCommissionPercent ?? 0,
      proCommissionPercent: settings.proCommissionPercent ?? null,
      agencyCommissionPercent: settings.agencyCommissionPercent ?? null,
      requirePaymentBeforePublish: settings.requirePaymentBeforePublish,
      requireAdminApproval: settings.requireAdminApproval,
      autoApproveVerifiedUsers: settings.autoApproveVerifiedUsers,
      autoPauseReportThreshold: settings.autoPauseReportThreshold,
      bannedKeywords: settings.bannedKeywords,
      gatewayMode: settings.gatewayMode as 'manual' | 'zarinpal' | 'zibal',
      manualCardNumber: settings.manualCardNumber,
      manualAccountOwner: settings.manualAccountOwner,
    },
    stats: {
      totalPaidRevenue,
      pendingOrdersCount,
      activeListingsCount: listingsStatusCount.get('active') ?? 0,
      pendingListingsCount,
      pendingReviewListingsCount,
      rejectedListingsCount,
      totalUsersCount,
      pendingKycCount,
      openReportsCount,
      blacklistCount,
      activeCouponsCount,
      smsSentCount,
      totalRentalRequestsCount,
    },
    orders: allOrders.map((o) => {
      const userRejectedOrdersCount = rejectedManualByUser.get(o.userId) ?? 0;
      return {
        id: String(o.id),
        orderCode: o.orderCode,
        userId: String(o.userId),
        userName: userMap.get(o.userId)?.fullName ?? 'کاربر',
        userPhone: userMap.get(o.userId)?.phone ?? undefined,
        userIsBlacklisted: userMap.get(o.userId)?.isBlacklisted ?? false,
        userBlacklistReason: userMap.get(o.userId)?.blacklistReason ?? undefined,
        listingId: o.listingId ? String(o.listingId) : undefined,
        listingTitle: o.listingId ? listingMap.get(o.listingId)?.title : undefined,
        orderType: o.orderType,
        amount: Number(o.amount),
        discountAmount: Number(o.discountAmount ?? 0),
        couponCode: o.couponCode ?? undefined,
        status: o.status,
        paymentMethod: o.paymentMethod,
        trackingRef: o.trackingRef ?? undefined,
        payerCardLast4: o.payerCardLast4 ?? undefined,
        payerName: o.payerName ?? undefined,
        receiptImageUrl: o.receiptImageUrl ?? undefined,
        trackingAttempts: o.trackingAttempts ?? 0,
        userRejectedOrdersCount,
        adminNote: o.adminNote ?? undefined,
        paidAt: o.paidAt ? o.paidAt.toLocaleDateString('fa-IR') : undefined,
        paidAtIso: o.paidAt ? o.paidAt.toISOString() : undefined,
        createdAt: o.createdAt.toLocaleDateString('fa-IR'),
        createdAtIso: o.createdAt.toISOString(),
      };
    }),
    listings: allListings.map((l) => {
      const owner = userMap.get(l.ownerId);
      const st = listingStats.get(l.id) ?? { requests: 0, reviews: 0, favorites: 0 };
      const imagesArr = Array.isArray(l.images) ? l.images : [];
      const rulesArr = Array.isArray(l.rules) ? l.rules : [];
      const moderation = evaluateListingModeration(
        {
          title: l.title,
          description: l.description,
          priceDaily: Number(l.priceDaily),
          deposit: Number(l.deposit),
          imagesCount: imagesArr.length,
          rules: rulesArr,
        },
        settings.bannedKeywords
      );
      const openReportsCount = openReportsByListing.get(l.id) ?? 0;
      return {
        id: String(l.id),
        ownerId: String(l.ownerId),
        title: l.title,
        description: l.description,
        categoryId: l.categoryId,
        brand: l.brand ?? undefined,
        model: l.model ?? undefined,
        condition: l.condition,
        priceDaily: Number(l.priceDaily),
        priceWeekly: l.priceWeekly ? Number(l.priceWeekly) : undefined,
        priceMonthly: l.priceMonthly ? Number(l.priceMonthly) : undefined,
        deposit: Number(l.deposit),
        minDays: l.minDays,
        maxDays: l.maxDays,
        deliveryAvailable: l.deliveryAvailable,
        pickupAvailable: l.pickupAvailable,
        cancellationPolicy: l.cancellationPolicy,
        rules: rulesArr,
        specs: specsByListing.get(l.id) ?? [],
        itemDeclaredValue: Number(l.itemDeclaredValue ?? 0),
        lateFeeMultiplier: l.lateFeeMultiplier,
        images: imagesArr,
        ownerName: owner?.fullName ?? 'کاربر',
        ownerPhone: owner?.phone ?? undefined,
        ownerEmail: owner?.email || undefined,
        ownerCity: owner?.city ?? undefined,
        ownerVerified: Boolean(owner?.verified),
        ownerKycStatus: owner?.kycStatus ?? 'unverified',
        city: l.city,
        neighborhood: l.neighborhood,
        guaranteeType: l.guaranteeType,
        requiredDocs: l.requiredDocs,
        status: l.status,
        paymentStatus: l.paymentStatus,
        isUrgent: l.isUrgent,
        isPelle: Boolean(l.pelleUntil && l.pelleUntil > now),
        pelleUntil: l.pelleUntil && l.pelleUntil > now ? l.pelleUntil.toLocaleDateString('fa-IR') : undefined,
        ladderCount: l.ladderCount ?? 0,
        listingFeeAmount: Number(l.listingFeeAmount),
        rejectionReason: l.rejectionReason ?? undefined,
        reviewedAt: l.reviewedAt ? l.reviewedAt.toLocaleDateString('fa-IR') : undefined,
        expiresAt: l.expiresAt ? l.expiresAt.toLocaleDateString('fa-IR') : undefined,
        createdAt: l.createdAt.toLocaleDateString('fa-IR'),
        requestsCount: st.requests,
        monthlyApprovedRentals: monthlyApprovedByListing.get(l.id) ?? 0,
        reviewsCount: st.reviews,
        favoritesCount: st.favorites,
        openReportsCount,
        moderation: {
          riskLevel: moderation.riskLevel,
          score: moderation.score,
          flags: moderation.flags,
          blockedByKeywords: moderation.blockedByKeywords,
        },
      };
    }),
    users: allUsers.map((u) => {
      const st = userStats.get(u.id) ?? {
        listings: 0,
        activeListings: 0,
        orders: 0,
        totalSpent: 0,
        requestsAsRenter: 0,
        requestsAsOwner: 0,
      };
      return {
        id: String(u.id),
        fullName: u.fullName,
        email: u.email,
        phone: u.phone ?? undefined,
        city: u.city,
        role: u.role,
        nationalCode: u.nationalCode ?? undefined,
        bankCardLast4: u.bankCardLast4 ?? undefined,
        kycStatus: u.kycStatus,
        verified: u.verified,
        isAdmin: u.isAdmin,
        isBlacklisted: u.isBlacklisted,
        blacklistReason: u.blacklistReason ?? undefined,
        renterRating: u.renterRating,
        renterReviewCount: u.renterReviewCount,
        monetizationPlan: u.monetizationPlan,
        planExpiresAt: u.planExpiresAt ? u.planExpiresAt.toLocaleDateString('fa-IR') : undefined,
        adCreditBalance: u.adCreditBalance,
        completedRentals: u.completedRentals,
        smsOptIn: u.smsOptIn,
        createdAt: u.createdAt.toLocaleDateString('fa-IR'),
        listingsCount: st.listings,
        activeListingsCount: st.activeListings,
        ordersCount: st.orders,
        totalSpent: st.totalSpent,
        requestsAsRenter: st.requestsAsRenter,
        requestsAsOwner: st.requestsAsOwner,
      };
    }),
    rentalRequests: allRequests.map((r) => {
      const renter = userMap.get(r.renterId);
      const owner = userMap.get(r.ownerId);
      const listing = listingMap.get(r.listingId);
      return {
        id: String(r.id),
        requestCode: r.contractCode || `REQ-${r.id}`,
        listingId: String(r.listingId),
        listingTitle: listing?.title ?? 'آگهی حذف‌شده',
        renterId: String(r.renterId),
        renterName: renter?.fullName ?? 'کاربر',
        renterPhone: renter?.phone ?? undefined,
        ownerId: String(r.ownerId),
        ownerName: owner?.fullName ?? 'کاربر',
        ownerPhone: owner?.phone ?? undefined,
        startDate: r.startDateLabel,
        endDate: r.endDateLabel,
        days: r.days,
        totalPrice: Number(r.totalEstimated ?? r.rentalFee),
        deposit: Number(r.deposit),
        deliveryMethod: r.guaranteeNote || 'حضوری / توافقی',
        status: r.status,
        note: r.notes ?? undefined,
        approvedAt: r.approvedAt ? r.approvedAt.toLocaleDateString('fa-IR') : undefined,
        commissionAmount: Number(r.commissionAmount ?? 0),
        commissionStatus: r.commissionStatus ?? 'none',
        commissionPercent: Number(r.commissionPercent ?? 0),
        renterCommissionAmount: Number(r.renterCommissionAmount ?? 0),
        renterCommissionPercent: Number(r.renterCommissionPercent ?? 0),
        monthlyApprovedCount: monthlyApprovedByListing.get(r.listingId) ?? 0,
        freeMonthlyApprovedLimit:
          settings.freeApprovedRentalsPerMonth ?? DEFAULT_FREE_APPROVED_RENTALS_PER_MONTH,
        createdAt: r.createdAt.toLocaleDateString('fa-IR'),
      };
    }),
    reports: allReports.map((r) => ({
      id: String(r.id),
      reportType: r.reportType,
      targetRef: r.targetRef ?? undefined,
      description: r.description,
      status: r.status,
      reporterName: r.reporterId ? userMap.get(r.reporterId)?.fullName ?? 'کاربر' : 'ناشناس',
      createdAt: r.createdAt.toLocaleDateString('fa-IR'),
    })),
    blacklist: allBlacklist.map((b) => ({
      id: String(b.id),
      phone: b.phone ?? undefined,
      nationalCode: b.nationalCode ?? undefined,
      reason: b.reason,
      createdAt: b.createdAt.toLocaleDateString('fa-IR'),
    })),
  };
}

export async function adminReviewOrder(
  orderId: number,
  action: 'approve' | 'reject' | 'waive',
  adminNote?: string
) {
  const [order] = await db.select().from(paymentOrders).where(eq(paymentOrders.id, orderId));
  if (!order) return null;

  const now = new Date();
  const nextStatus = action === 'approve' ? 'paid' : action === 'waive' ? 'waived' : 'rejected';

  // Atomic claim inside a transaction: transition only out of an unsettled
  // status, mirroring settleGatewayOrderAtomically, and apply paid effects
  // in the same transaction so a review can never half-apply. Concurrent
  // reviews (double-click / two admins) cannot both apply effects (e.g.
  // double package credit). Settled orders (paid/waived) are intentionally
  // immutable through this endpoint: reversing paid effects would need a
  // dedicated reversal flow.
  const pendingSms: PendingSms[] = [];
  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(paymentOrders)
      .set({
        status: nextStatus,
        paymentMethod: action === 'waive' ? 'admin_waived' : order.paymentMethod,
        adminNote: adminNote?.trim() || null,
        paidAt: action === 'reject' ? null : order.paidAt ?? now,
      })
      .where(
        and(
          eq(paymentOrders.id, orderId),
          inArray(paymentOrders.status, ['pending', 'awaiting_review', 'rejected'])
        )
      )
      .returning();

    if (!updated) {
      // Already settled or concurrently reviewed: return current state without
      // re-applying effects or sending duplicate notifications.
      const [current] = await tx.select().from(paymentOrders).where(eq(paymentOrders.id, orderId));
      return current ?? null;
    }

    if (action === 'approve' || action === 'waive') {
      await applyPaidOrderEffectsTx(tx, updated, pendingSms);
      await tx.insert(notifications).values({
        userId: order.userId,
        title: `تأیید پرداخت سفارش ${order.orderCode}`,
        description: 'پرداخت شما توسط مدیر سایت تأیید شد و آگهی/سرویس مربوطه فعال گردید.',
        type: 'system',
      });
    } else {
      await tx.insert(notifications).values({
        userId: order.userId,
        title: `عدم تأیید سفارش ${order.orderCode}`,
        description: adminNote?.trim() || 'کد پیگیری تأیید نشد؛ لطفاً مجدداً بررسی و ارسال کنید.',
        type: 'system',
      });
    }
    return updated;
  });

  for (const sms of pendingSms) {
    void dispatchSmsNotification(sms);
  }
  return result;
}

export async function adminReviewUserKyc(
  userId: number,
  action: 'verify' | 'reject',
  note?: string
) {
  const verified = action === 'verify';
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(users)
      .set({
        verified,
        kycStatus: verified ? 'verified' : 'rejected',
        verificationNote: note?.trim() || (verified ? 'تأیید شده توسط مدیر سایت' : 'مدارک نیازمند اصلاح است.'),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    if (!row) return null;

    await tx.insert(notifications).values({
      userId,
      title: verified ? 'احراز هویت شما تأیید شد' : 'احراز هویت نیازمند اصلاح است',
      description: verified
        ? 'نشان «تأیید هویت» در پروفایل و آگهی‌های شما فعال شد.'
        : note?.trim() || 'لطفاً اطلاعات کد ملی و کارت بانکی خود را بررسی و دوباره ارسال کنید.',
      type: 'safety',
    });
    return row;
  });
  return updated;
}

export async function adminSetBlacklist(
  adminUserId: number,
  input: { userId?: number; phone?: string; nationalCode?: string; reason: string; ban: boolean }
) {
  await db.transaction(async (tx) => {
    const now = new Date();
    if (input.ban) {
      let targetPhone = input.phone?.trim() || null;
      let targetNational = input.nationalCode?.trim() || null;
      const cleanReason =
        input.reason.trim() ||
        'غیرفعال‌سازی حساب کاربری به‌دلیل ثبت فیش نامعتبر/جعلی یا نقض قوانین اجاره';
      if (input.userId) {
        const [u] = await tx
          .update(users)
          .set({
            isBlacklisted: true,
            blacklistReason: cleanReason,
            updatedAt: now,
          })
          .where(eq(users.id, input.userId))
          .returning();
        if (u) {
          targetPhone = targetPhone || u.phone || null;
          targetNational = targetNational || u.nationalCode || null;
          // Immediately revoke all active sessions so a deactivated account is logged out everywhere.
          await tx
            .update(userSessions)
            .set({ revokedAt: now })
            .where(and(eq(userSessions.userId, u.id), isNull(userSessions.revokedAt)));
          await tx.insert(notifications).values({
            userId: u.id,
            title: 'حساب کاربری غیرفعال شد',
            description: `${cleanReason} — در صورت رفع مشکل یا برای پیگیری، با مدیریت/پشتیبانی سایت تماس بگیرید.`,
            type: 'safety',
          });
        }
      }
      if (targetPhone || targetNational) {
        await tx.insert(blacklistEntries).values({
          phone: targetPhone,
          nationalCode: targetNational,
          reason: cleanReason,
          addedByUserId: adminUserId,
        });
      }
      return;
    }

    if (input.userId) {
      const [u] = await tx
        .update(users)
        .set({ isBlacklisted: false, blacklistReason: null, updatedAt: now })
        .where(eq(users.id, input.userId))
        .returning();
      if (u?.phone) await tx.delete(blacklistEntries).where(eq(blacklistEntries.phone, u.phone));
      if (u?.nationalCode) {
        await tx.delete(blacklistEntries).where(eq(blacklistEntries.nationalCode, u.nationalCode));
      }
      if (u) {
        await tx.insert(notifications).values({
          userId: u.id,
          title: 'حساب کاربری مجدداً فعال شد',
          description:
            input.reason.trim() ||
            'پس از بررسی و پیگیری با مدیریت، حساب کاربری شما مجدداً فعال شد و می‌توانید از خدمات سایت استفاده کنید.',
          type: 'system',
        });
      }
    }
  });
  return { ok: true };
}

export async function adminRemoveBlacklistEntry(entryId: number) {
  const [deleted] = await db
    .delete(blacklistEntries)
    .where(eq(blacklistEntries.id, entryId))
    .returning();
  return deleted ?? null;
}

export async function adminUpdateReportStatus(
  reportId: number,
  status: 'open' | 'reviewing' | 'resolved'
) {
  const [updated] = await db
    .update(safetyReports)
    .set({ status })
    .where(eq(safetyReports.id, reportId))
    .returning();
  return updated ?? null;
}

export async function adminUpdateListing(
  listingId: number,
  patch: {
    title?: string;
    description?: string;
    city?: string;
    neighborhood?: string;
    categoryId?: string;
    priceDaily?: number;
    priceWeekly?: number | null;
    priceMonthly?: number | null;
    deposit?: number;
    guaranteeType?: string;
    requiredDocs?: string;
    cancellationPolicy?: string;
    status?: 'active' | 'paused' | 'expired' | 'pending_payment' | 'pending_review' | 'rejected';
    isUrgent?: boolean;
    isPelle?: boolean;
    paymentStatus?: 'paid' | 'pending_payment' | 'waived';
    rejectionReason?: string | null;
    extendDays?: number;
  }
) {
  const settings = await getMonetizationSettingsRow();
  const pelleDays = Math.max(1, Math.min(MAX_PELLE_DAYS, settings.pelleDays || DEFAULT_PELLE_DAYS));
  const now = new Date();
  let nextExpiresAt: Date | undefined;
  if (patch.extendDays && patch.extendDays > 0) {
    const [existing] = await db
      .select({ expiresAt: listings.expiresAt })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);
    const base = existing?.expiresAt && existing.expiresAt > now ? existing.expiresAt : now;
    nextExpiresAt = new Date(base.getTime() + Math.min(365, patch.extendDays) * 86_400_000);
  }
  const [updated] = await db
    .update(listings)
    .set({
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.neighborhood !== undefined ? { neighborhood: patch.neighborhood.trim() } : {}),
      ...(patch.categoryId !== undefined ? { categoryId: patch.categoryId } : {}),
      ...(patch.priceDaily !== undefined ? { priceDaily: Math.max(0, Math.round(patch.priceDaily)) } : {}),
      ...(patch.priceWeekly !== undefined
        ? { priceWeekly: patch.priceWeekly === null ? null : Math.max(0, Math.round(patch.priceWeekly)) }
        : {}),
      ...(patch.priceMonthly !== undefined
        ? { priceMonthly: patch.priceMonthly === null ? null : Math.max(0, Math.round(patch.priceMonthly)) }
        : {}),
      ...(patch.deposit !== undefined ? { deposit: Math.max(0, Math.round(patch.deposit)) } : {}),
      ...(patch.guaranteeType !== undefined ? { guaranteeType: patch.guaranteeType.trim() } : {}),
      ...(patch.requiredDocs !== undefined ? { requiredDocs: patch.requiredDocs.trim() } : {}),
      ...(patch.cancellationPolicy !== undefined
        ? { cancellationPolicy: patch.cancellationPolicy.trim() }
        : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.paymentStatus !== undefined ? { paymentStatus: patch.paymentStatus } : {}),
      ...(patch.rejectionReason !== undefined ? { rejectionReason: patch.rejectionReason } : {}),
      ...(nextExpiresAt ? { expiresAt: nextExpiresAt, expiryReminderSentAt: null } : {}),
      ...(patch.isUrgent !== undefined
        ? {
            isUrgent: patch.isUrgent,
            urgentUntil: patch.isUrgent ? new Date(now.getTime() + 7 * 86_400_000) : null,
          }
        : {}),
      ...(patch.isPelle !== undefined
        ? {
            pelleUntil: patch.isPelle ? new Date(now.getTime() + pelleDays * 86_400_000) : null,
            ...(patch.isPelle ? { ladderedAt: now } : {}),
          }
        : {}),
      updatedAt: now,
    })
    .where(eq(listings.id, listingId))
    .returning();
  return updated ?? null;
}

export async function adminReviewListing(
  listingId: number,
  adminUserId: number,
  action: 'approve' | 'reject',
  reason?: string,
  sendEmergencySms = false
) {
  const [existing] = await db.select().from(listings).where(eq(listings.id, listingId)).limit(1);
  if (!existing) return null;

  const settings = await getMonetizationSettingsRow();
  const validityDays = Math.max(7, settings.listingValidityDays || 30);
  const now = new Date();

  if (action === 'approve') {
    const nextExpiry = existing.expiresAt && existing.expiresAt > now
      ? existing.expiresAt
      : new Date(now.getTime() + validityDays * 86_400_000);
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(listings)
        .set({
          status: 'active',
          paymentStatus:
            existing.paymentStatus === 'pending_payment' ? 'waived' : existing.paymentStatus,
          expiresAt: nextExpiry,
          expiryReminderSentAt: null,
          rejectionReason: null,
          reviewedAt: now,
          reviewedByUserId: adminUserId,
          updatedAt: now,
        })
        .where(eq(listings.id, listingId))
        .returning();

      if (row) {
        await tx.insert(notifications).values({
          userId: existing.ownerId,
          title: `آگهی «${existing.title}» تأیید و منتشر شد`,
          description: `آگهی شما توسط مدیر سایت تأیید شد و اکنون در نتایج جستجو برای کاربران نمایش داده می‌شود.`,
          type: 'system',
        });
      }
      return row ?? null;
    });

    if (updated) {
      void dispatchSmsNotification({
        userId: existing.ownerId,
        listingId: existing.id,
        eventType: 'listing_approved',
        message: `اجاره: آگهی «${existing.title.slice(0, 45)}» تأیید و منتشر شد.`,
        patternArgs: [existing.title.slice(0, 45), 'تأیید و منتشر شد'],
      });
    }
    return updated;
  }

  const finalReason =
    reason?.trim() || 'آگهی با قوانین انتشار سایت مطابقت ندارد. لطفاً اطلاعات را اصلاح و دوباره ارسال کنید.';

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(listings)
      .set({
        status: 'rejected',
        rejectionReason: finalReason.slice(0, 500),
        reviewedAt: now,
        reviewedByUserId: adminUserId,
        updatedAt: now,
      })
      .where(eq(listings.id, listingId))
      .returning();

    if (row) {
      await tx.insert(notifications).values({
        userId: existing.ownerId,
        title: `آگهی «${existing.title}» نیازمند اصلاح است`,
        description: `دلیل عدم تأیید: ${finalReason.slice(0, 300)} — از بخش «آگهی‌های من» می‌توانید آن را ویرایش و مجدداً ارسال کنید.`,
        type: 'safety',
      });
    }
    return row ?? null;
  });

  if (updated) {
    void dispatchSmsNotification({
      userId: existing.ownerId,
      listingId: existing.id,
      eventType: 'listing_rejected',
      message: `اجاره: آگهی «${existing.title.slice(0, 45)}» نیازمند اصلاح است: ${finalReason.slice(0, 60)}`,
      patternArgs: [existing.title.slice(0, 45), 'نیازمند اصلاح'],
      priority: sendEmergencySms ? 'emergency' : 'normal',
      forceEvenIfOptOut: Boolean(sendEmergencySms),
    });
  }
  return updated;
}

export async function adminDeleteListing(listingId: number) {
  // Soft delete: keep rental requests, conversations and reviews (evidence
  // for disputes) instead of cascading hard deletes through the database.
  const [deleted] = await db
    .update(listings)
    .set({ status: 'deleted', updatedAt: new Date() })
    .where(and(eq(listings.id, listingId), ne(listings.status, 'deleted')))
    .returning();
  return deleted ?? null;
}

export async function adminBulkReviewListings(
  listingIds: number[],
  adminUserId: number,
  action: 'approve' | 'pause'
): Promise<number> {
  const uniqueIds = Array.from(new Set(listingIds.filter((id) => Number.isInteger(id) && id > 0))).slice(0, 100);
  if (uniqueIds.length === 0) return 0;

  let processed = 0;
  if (action === 'approve') {
    for (const id of uniqueIds) {
      const updated = await adminReviewListing(id, adminUserId, 'approve');
      if (updated) processed += 1;
    }
    return processed;
  }

  const paused = await db
    .update(listings)
    .set({ status: 'paused', updatedAt: new Date() })
    .where(inArray(listings.id, uniqueIds))
    .returning({ id: listings.id });
  return paused.length;
}

export async function adminUpdateUserControls(
  targetUserId: number,
  actorUserId: number,
  patch: {
    isAdmin?: boolean;
    adCreditDelta?: number;
    adCreditBalance?: number;
    fullName?: string;
    city?: string;
    email?: string;
    phone?: string | null;
    monetizationPlan?: 'free' | 'pro' | 'agency';
    smsOptIn?: boolean;
  }
) {
  if (patch.isAdmin === false && targetUserId === actorUserId) {
    throw new Error('CANNOT_REVOKE_SELF');
  }
  const [updated] = await db
    .update(users)
    .set({
      ...(patch.isAdmin !== undefined ? { isAdmin: patch.isAdmin } : {}),
      ...(patch.fullName !== undefined && patch.fullName.trim()
        ? { fullName: patch.fullName.trim() }
        : {}),
      ...(patch.city !== undefined && patch.city.trim() ? { city: patch.city.trim() } : {}),
      ...(patch.email !== undefined ? { email: patch.email.trim() } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone ? patch.phone.trim() : null } : {}),
      ...(patch.monetizationPlan !== undefined ? { monetizationPlan: patch.monetizationPlan } : {}),
      ...(patch.smsOptIn !== undefined ? { smsOptIn: patch.smsOptIn } : {}),
      ...(patch.adCreditBalance !== undefined
        ? { adCreditBalance: Math.max(0, Math.trunc(patch.adCreditBalance)) }
        : patch.adCreditDelta !== undefined
        ? {
            adCreditBalance: sql`GREATEST(0, ${users.adCreditBalance} + ${Math.trunc(
              patch.adCreditDelta
            )})`,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, targetUserId))
    .returning();
  return updated ?? null;
}

export async function adminSendUserNotification(
  targetUserId: number,
  title: string,
  description: string
) {
  const [userRow] = await db.select({ id: users.id }).from(users).where(eq(users.id, targetUserId)).limit(1);
  if (!userRow) return null;
  const [created] = await db
    .insert(notifications)
    .values({
      userId: targetUserId,
      title: title.trim().slice(0, 120),
      description: description.trim().slice(0, 500),
      type: 'system',
    })
    .returning();
  return created ?? null;
}

export async function adminDeleteOrder(orderId: number) {
  const [deleted] = await db
    .delete(paymentOrders)
    .where(eq(paymentOrders.id, orderId))
    .returning();
  return deleted ?? null;
}
