import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { normalizeIranPhone, sendMelipayamakPattern } from '../lib/melipayamak.ts';
import { db } from './index.ts';
import {
  discountCodes,
  discountRedemptions,
  listings,
  monetizationSettings,
  notifications,
  smsLogs,
  users,
} from './schema.ts';

export type OrderTypeKey =
  | 'listing_fee'
  | 'ladder'
  | 'pelle'
  | 'urgent'
  | 'renew'
  | 'package_pro'
  | 'package_agency';

export type SmsEventType =
  | 'listing_created'
  | 'listing_approved'
  | 'listing_rejected'
  | 'renew_reminder'
  | 'listing_expired'
  | 'promotion_applied'
  | 'manual_admin';

async function getSettingsRowSafe() {
  const [existing] = await db
    .select()
    .from(monetizationSettings)
    .where(eq(monetizationSettings.id, 1))
    .limit(1);
  return existing ?? null;
}

export async function dispatchSmsNotification(input: {
  userId: number;
  listingId?: number | null;
  eventType: SmsEventType;
  message: string;
  patternArgs?: string[];
  forceEvenIfOptOut?: boolean;
  priority?: 'normal' | 'emergency';
}) {
  try {
    const isEmergency = input.priority === 'emergency' || input.eventType === 'manual_admin';
    const settings = await getSettingsRowSafe();
    // Default platform policy: in-app/shared notifications first; no SMS for routine events unless explicitly enabled or emergency.
    if (!isEmergency && !(settings?.smsNotificationsEnabled ?? false)) {
      return { skipped: true, reason: 'in_app_only' as const };
    }

    const [user] = await db
      .select({ id: users.id, phone: users.phone, smsOptIn: users.smsOptIn, fullName: users.fullName })
      .from(users)
      .where(eq(users.id, input.userId))
      .limit(1);

    if (!user) return { skipped: true, reason: 'user_not_found' as const };
    if (!isEmergency && !input.forceEvenIfOptOut && !user.smsOptIn) {
      return { skipped: true, reason: 'user_opted_out' as const };
    }

    const normalizedPhone = user.phone ? normalizeIranPhone(user.phone) : null;
    if (!normalizedPhone) {
      return { skipped: true, reason: 'no_phone' as const };
    }

    const bodyEnv =
      input.eventType === 'renew_reminder' || input.eventType === 'listing_expired'
        ? 'MELIPAYAMAK_RENEW_BODY_ID'
        : 'MELIPAYAMAK_LISTING_BODY_ID';

    const patternText =
      input.patternArgs && input.patternArgs.length > 0
        ? input.patternArgs.map((s) => s.replace(/;/g, ' ').slice(0, 80)).join(';')
        : input.message.replace(/;/g, ' ').slice(0, 140);

    // Persist first as 'pending' so a crash between enqueue and send is
    // recovered by processPendingSmsQueue instead of losing the SMS.
    const [logRow] = await db
      .insert(smsLogs)
      .values({
        userId: user.id,
        listingId: input.listingId ?? null,
        phone: normalizedPhone,
        eventType: input.eventType,
        message: input.message.slice(0, 400),
        status: 'pending',
        patternText,
        bodyEnv,
        attempts: 0,
        nextAttemptAt: new Date(),
      })
      .returning({ id: smsLogs.id });

    const delivery = await sendMelipayamakPattern(normalizedPhone, patternText, bodyEnv);

    if (delivery.status === 'sent' || delivery.status === 'queued_not_configured') {
      await db
        .update(smsLogs)
        .set({ status: delivery.status, attempts: 1, providerDetail: delivery.detail.slice(0, 160) })
        .where(eq(smsLogs.id, logRow.id));
    } else {
      // Transient provider failure: leave 'pending' for the retry worker.
      await db
        .update(smsLogs)
        .set({
          status: 'pending',
          attempts: 1,
          nextAttemptAt: new Date(Date.now() + 5 * 60_000),
          providerDetail: delivery.detail.slice(0, 160),
        })
        .where(eq(smsLogs.id, logRow.id));
    }

    return { skipped: false, status: delivery.status, detail: delivery.detail };
  } catch (err) {
    console.error('SMS notification dispatch error:', err instanceof Error ? err.message : err);
    return { skipped: true, reason: 'error' as const };
  }
}

const SMS_RETRY_BACKOFF_MS = [5 * 60_000, 15 * 60_000, 60 * 60_000, 4 * 60 * 60_000];
const SMS_MAX_ATTEMPTS = 5;
type MelipayamakBodyEnv =
  | 'MELIPAYAMAK_PATTERN_BODY_ID'
  | 'MELIPAYAMAK_LISTING_BODY_ID'
  | 'MELIPAYAMAK_RENEW_BODY_ID';

/**
 * Retry worker for sms_logs rows left 'pending' (transient send failure or
 * crash between enqueue and send). Rows are claimed with a lease
 * (status -> 'processing', nextAttemptAt = now + 10min) guarded by the due
 * time, so overlapping workers cannot double-send; a crashed worker's lease
 * expires and the row is recovered. Gives up after SMS_MAX_ATTEMPTS and
 * leaves the row 'failed' for admin visibility in the SMS logs.
 */
export async function processPendingSmsQueue(limit = 20): Promise<{ processed: number; sent: number }> {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit) || 20));
  const now = new Date();
  const candidates = await db
    .select()
    .from(smsLogs)
    .where(
      and(
        inArray(smsLogs.status, ['pending', 'processing']),
        or(isNull(smsLogs.nextAttemptAt), lte(smsLogs.nextAttemptAt, now))
      )
    )
    .orderBy(asc(smsLogs.createdAt))
    .limit(safeLimit * 2);

  let processed = 0;
  let sent = 0;
  for (const row of candidates) {
    if (processed >= safeLimit) break;

    const leaseUntil = new Date(Date.now() + 10 * 60_000);
    const [claimed] = await db
      .update(smsLogs)
      .set({ status: 'processing', nextAttemptAt: leaseUntil })
      .where(
        and(
          eq(smsLogs.id, row.id),
          inArray(smsLogs.status, ['pending', 'processing']),
          or(isNull(smsLogs.nextAttemptAt), lte(smsLogs.nextAttemptAt, now))
        )
      )
      .returning({ id: smsLogs.id });
    if (!claimed) continue;
    processed += 1;

    const attempts = (row.attempts ?? 0) + 1;
    if (!row.patternText || !row.bodyEnv) {
      await db
        .update(smsLogs)
        .set({ status: 'failed', attempts, providerDetail: 'missing retry payload' })
        .where(eq(smsLogs.id, row.id));
      continue;
    }

    const delivery = await sendMelipayamakPattern(
      row.phone,
      row.patternText,
      row.bodyEnv as MelipayamakBodyEnv
    );

    if (delivery.status === 'sent') {
      sent += 1;
      await db
        .update(smsLogs)
        .set({ status: 'sent', attempts, providerDetail: delivery.detail.slice(0, 160) })
        .where(eq(smsLogs.id, row.id));
    } else if (delivery.status === 'queued_not_configured' || attempts >= SMS_MAX_ATTEMPTS) {
      await db
        .update(smsLogs)
        .set({
          status: delivery.status === 'queued_not_configured' ? 'queued_not_configured' : 'failed',
          attempts,
          providerDetail: delivery.detail.slice(0, 160),
        })
        .where(eq(smsLogs.id, row.id));
    } else {
      const backoff =
        SMS_RETRY_BACKOFF_MS[Math.min(attempts - 1, SMS_RETRY_BACKOFF_MS.length - 1)] ??
        SMS_RETRY_BACKOFF_MS[0];
      await db
        .update(smsLogs)
        .set({
          status: 'pending',
          attempts,
          nextAttemptAt: new Date(Date.now() + backoff),
          providerDetail: delivery.detail.slice(0, 160),
        })
        .where(eq(smsLogs.id, row.id));
    }
  }
  return { processed, sent };
}

export async function sendEmergencySmsToPhone(input: {
  phone: string;
  message: string;
}): Promise<{
  status: 'sent' | 'queued_not_configured' | 'failed';
  detail: string;
  userFound: boolean;
}> {
  const normalizedPhone = normalizeIranPhone(input.phone);
  if (!normalizedPhone) {
    throw new Error('INVALID_PHONE');
  }
  const cleanMsg = input.message.trim().slice(0, 400);
  if (cleanMsg.length < 5) {
    throw new Error('INVALID_MESSAGE');
  }

  const [matchedUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.phone, normalizedPhone))
    .limit(1);

  if (matchedUser) {
    await db.insert(notifications).values({
      userId: matchedUser.id,
      title: 'اطلاعیه اضطراری مدیریت اجاره',
      description: cleanMsg,
      type: 'safety',
    });
  }

  const patternText = cleanMsg.replace(/;/g, ' ').slice(0, 140);
  const delivery = await sendMelipayamakPattern(normalizedPhone, patternText, 'MELIPAYAMAK_LISTING_BODY_ID');

  if (matchedUser) {
    await db.insert(smsLogs).values({
      userId: matchedUser.id,
      listingId: null,
      phone: normalizedPhone,
      eventType: 'manual_admin',
      message: cleanMsg,
      status: delivery.status,
      providerDetail: delivery.detail.slice(0, 160),
    });
  }

  return {
    status: delivery.status,
    detail: delivery.detail,
    userFound: Boolean(matchedUser),
  };
}

export async function sendPreExpiryRenewalReminders(): Promise<{
  checked: number;
  reminded: number;
}> {
  const settings = await getSettingsRowSafe();
  const daysBefore = Math.max(1, Math.min(14, settings?.reminderDaysBeforeExpiry ?? 4));
  const now = new Date();
  const windowEnd = new Date(now.getTime() + daysBefore * 86_400_000);

  const candidates = await db
    .select({
      id: listings.id,
      title: listings.title,
      ownerId: listings.ownerId,
      expiresAt: listings.expiresAt,
    })
    .from(listings)
    .where(
      and(
        eq(listings.status, 'active'),
        gt(listings.expiresAt, now),
        lt(listings.expiresAt, windowEnd),
        isNull(listings.expiryReminderSentAt)
      )
    );

  let reminded = 0;
  for (const item of candidates) {
    if (!item.expiresAt) continue;
    const msLeft = item.expiresAt.getTime() - now.getTime();
    const daysLeft = Math.max(1, Math.ceil(msLeft / 86_400_000));
    const faDays = daysLeft.toLocaleString('fa-IR');
    const expiryDateFa = item.expiresAt.toLocaleDateString('fa-IR');
    const shortTitle = item.title.slice(0, 50);

    await db
      .update(listings)
      .set({ expiryReminderSentAt: now, updatedAt: now })
      .where(eq(listings.id, item.id));

    await db.insert(notifications).values({
      userId: item.ownerId,
      title: `یادآوری تمدید آگهی (${faDays} روز مانده)`,
      description: `اعتبار آگهی «${item.title}» ${faDays} روز دیگر (${expiryDateFa}) تمام می‌شود. برای اینکه آگهی از نتایج جستجو خارج نشود و اجاره را از دست ندهید، از بخش «صورتحساب و ارتقای آگهی» — حتی با موجودی کیف پول — آن را تمدید کنید.`,
      type: 'system',
    });

    await dispatchSmsNotification({
      userId: item.ownerId,
      listingId: item.id,
      eventType: 'renew_reminder',
      message: `اجاره: تنها ${faDays} روز تا انقضای آگهی «${shortTitle}» باقی مانده (${expiryDateFa}). برای تمدید وارد پنل کاربری شوید.`,
      patternArgs: [shortTitle, String(daysLeft)],
    });

    reminded += 1;
  }

  return { checked: candidates.length, reminded };
}

export async function listAdminSmsLogs(limit = 60) {
  const safeLimit = Math.max(10, Math.min(200, Math.trunc(limit)));
  const rows = await db
    .select({
      id: smsLogs.id,
      userId: smsLogs.userId,
      userName: users.fullName,
      listingId: smsLogs.listingId,
      listingTitle: listings.title,
      phone: smsLogs.phone,
      eventType: smsLogs.eventType,
      message: smsLogs.message,
      status: smsLogs.status,
      providerDetail: smsLogs.providerDetail,
      createdAt: smsLogs.createdAt,
    })
    .from(smsLogs)
    .leftJoin(users, eq(smsLogs.userId, users.id))
    .leftJoin(listings, eq(smsLogs.listingId, listings.id))
    .orderBy(desc(smsLogs.createdAt))
    .limit(safeLimit);

  return rows.map((r) => ({
    id: String(r.id),
    userName: r.userName ?? 'کاربر',
    listingTitle: r.listingTitle ?? undefined,
    phone: r.phone,
    eventType: r.eventType,
    message: r.message,
    status: r.status as 'sent' | 'failed' | 'queued_not_configured',
    providerDetail: r.providerDetail ?? undefined,
    createdAt: r.createdAt.toLocaleString('fa-IR', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  }));
}

let starterSeedDone = false;

/**
 * Seeds the starter discount codes. Called ONLY explicitly from seed
 * scripts — read paths no longer trigger hidden writes.
 */
export async function ensureStarterDiscountCodes() {
  if (starterSeedDone) return;
  const existing = await db.select({ id: discountCodes.id }).from(discountCodes).limit(1);
  if (existing.length > 0) {
    starterSeedDone = true;
    return;
  }
  const now = new Date();
  const in90Days = new Date(now.getTime() + 90 * 86_400_000);

  await db
    .insert(discountCodes)
    .values([
      {
        code: 'SHOROO50',
        title: 'تخفیف ۵۰٪ شروع همکاری',
        description: 'ویژه اولین خرید بسته، نردبان یا پله آگهی تا سقف ۵۰ هزار تومان',
        discountType: 'percent',
        discountValue: 50,
        maxDiscountAmount: 50_000,
        minOrderAmount: 0,
        appliesTo: 'all',
        usageLimit: 500,
        perUserLimit: 1,
        expiresAt: in90Days,
        isActive: true,
        isPublicPromo: true,
      },
      {
        code: 'NARDABAN30',
        title: 'تخفیف ۳۰٪ نردبان آگهی',
        description: 'برای دیده‌شدن دوباره آگهی شما در بالای لیست',
        discountType: 'percent',
        discountValue: 30,
        maxDiscountAmount: 30_000,
        minOrderAmount: 0,
        appliesTo: 'ladder',
        usageLimit: 500,
        perUserLimit: 3,
        expiresAt: in90Days,
        isActive: true,
        isPublicPromo: true,
      },
      {
        code: 'AMLAQ20',
        title: 'تخفیف ۲۰٪ بسته املاک و فروشگاه',
        description: 'ویژه همکاران املاک، اقامتگاه‌داران و فروشگاه‌های اجاره کالا',
        discountType: 'percent',
        discountValue: 20,
        maxDiscountAmount: 200_000,
        minOrderAmount: 100_000,
        appliesTo: 'package_agency',
        usageLimit: 200,
        perUserLimit: 2,
        expiresAt: in90Days,
        isActive: true,
        isPublicPromo: true,
      },
    ])
    .onConflictDoNothing();

  starterSeedDone = true;
}

export async function getPublicPromoCodes() {
  const now = new Date();
  const rows = await db
    .select()
    .from(discountCodes)
    .where(
      and(
        eq(discountCodes.isActive, true),
        eq(discountCodes.isPublicPromo, true),
        or(isNull(discountCodes.expiresAt), gt(discountCodes.expiresAt, now))
      )
    )
    .orderBy(desc(discountCodes.createdAt))
    .limit(8);

  return rows
    .filter((r) => r.usageLimit === null || r.usedCount < r.usageLimit)
    .map((r) => ({
      id: String(r.id),
      code: r.code,
      title: r.title,
      description: r.description,
      discountType: r.discountType as 'percent' | 'fixed',
      discountValue: Number(r.discountValue),
      maxDiscountAmount: r.maxDiscountAmount !== null ? Number(r.maxDiscountAmount) : null,
      appliesTo: r.appliesTo,
      expiresAt: r.expiresAt ? r.expiresAt.toLocaleDateString('fa-IR') : undefined,
    }));
}

/**
 * Resolves the target order type for previewing a discount code when the
 * caller does not pass an explicit `orderType`.
 */
export async function resolveDiscountPreviewOrderType(
  rawCode: string
): Promise<OrderTypeKey | null> {
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length < 3 || code.length > 32) return null;
  const [promo] = await db
    .select({ appliesTo: discountCodes.appliesTo })
    .from(discountCodes)
    .where(eq(discountCodes.code, code))
    .limit(1);
  if (!promo) return null;
  const validKeys: readonly OrderTypeKey[] = [
    'listing_fee',
    'ladder',
    'pelle',
    'urgent',
    'renew',
    'package_pro',
    'package_agency',
  ];
  if (promo.appliesTo === 'all') return 'pelle';
  return (validKeys as readonly string[]).includes(promo.appliesTo)
    ? (promo.appliesTo as OrderTypeKey)
    : 'pelle';
}

export async function validateAndComputeDiscount(
  userId: number,
  rawCode: string,
  orderType: OrderTypeKey,
  baseAmount: number
): Promise<
  | {
      valid: true;
      discountCodeId: number;
      code: string;
      title: string;
      discountAmount: number;
      finalAmount: number;
    }
  | { valid: false; error: string }
> {
  const code = rawCode.trim().toUpperCase();
  if (!code || code.length < 3 || code.length > 32) {
    return { valid: false, error: 'کد تخفیف واردشده معتبر نیست.' };
  }

  const [promo] = await db
    .select()
    .from(discountCodes)
    .where(eq(discountCodes.code, code))
    .limit(1);

  if (!promo || !promo.isActive) {
    return { valid: false, error: 'این کد تخفیف یافت نشد یا غیرفعال است.' };
  }
  const now = new Date();
  if (promo.expiresAt && promo.expiresAt <= now) {
    return { valid: false, error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' };
  }
  if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
    return { valid: false, error: 'ظرفیت استفاده از این کد تخفیف تکمیل شده است.' };
  }
  if (promo.appliesTo !== 'all' && promo.appliesTo !== orderType) {
    return { valid: false, error: 'این کد تخفیف شامل این نوع سفارش نمی‌شود.' };
  }
  if (baseAmount < Number(promo.minOrderAmount)) {
    return {
      valid: false,
      error: `حداقل مبلغ سفارش برای این کد ${Number(promo.minOrderAmount).toLocaleString('fa-IR')} تومان است.`,
    };
  }

  const [userUseRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(discountRedemptions)
    .where(
      and(eq(discountRedemptions.discountCodeId, promo.id), eq(discountRedemptions.userId, userId))
    );
  const usedByUser = userUseRow?.count ?? 0;
  if (promo.perUserLimit > 0 && usedByUser >= promo.perUserLimit) {
    return { valid: false, error: 'شما قبلاً از سقف مجاز این کد تخفیف استفاده کرده‌اید.' };
  }

  let discountAmount = 0;
  if (promo.discountType === 'percent') {
    discountAmount = Math.round((baseAmount * Number(promo.discountValue)) / 100);
    if (promo.maxDiscountAmount !== null && Number(promo.maxDiscountAmount) > 0) {
      discountAmount = Math.min(discountAmount, Number(promo.maxDiscountAmount));
    }
  } else {
    discountAmount = Math.round(Number(promo.discountValue));
  }
  discountAmount = Math.max(0, Math.min(baseAmount, discountAmount));
  const finalAmount = Math.max(0, baseAmount - discountAmount);

  return {
    valid: true,
    discountCodeId: promo.id,
    code: promo.code,
    title: promo.title,
    discountAmount,
    finalAmount,
  };
}

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Transaction-aware redemption recording: the usage-limit-guarded increment
 * and the redemption insert must commit atomically with order creation.
 * Returns false when the usage limit was already reached (no writes made
 * by this function; the caller decides whether to abort its transaction).
 */
export async function recordDiscountRedemptionWith(
  executor: DbTransaction,
  input: {
    discountCodeId: number;
    userId: number;
    orderId: number;
    discountAmount: number;
  }
) {
  // Lock the code row, then re-check BOTH the global and the per-user
  // limits inside the transaction. The per-user check in
  // validateAndComputeDiscount alone was racy: parallel order creations
  // by the same user could each pass it and record a redemption beyond
  // perUserLimit. Serializing on the code row makes the recount exact.
  const [promo] = await executor
    .select()
    .from(discountCodes)
    .where(eq(discountCodes.id, input.discountCodeId))
    .for('update');
  if (!promo) {
    return false;
  }
  if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
    return false;
  }
  if (promo.perUserLimit > 0) {
    const [userUseRow] = await executor
      .select({ count: sql<number>`count(*)::int` })
      .from(discountRedemptions)
      .where(
        and(eq(discountRedemptions.discountCodeId, input.discountCodeId), eq(discountRedemptions.userId, input.userId))
      );
    if ((userUseRow?.count ?? 0) >= promo.perUserLimit) {
      return false;
    }
  }

  const [updated] = await executor
    .update(discountCodes)
    .set({ usedCount: sql`${discountCodes.usedCount} + 1` })
    .where(
      and(
        eq(discountCodes.id, input.discountCodeId),
        or(isNull(discountCodes.usageLimit), sql`${discountCodes.usedCount} < ${discountCodes.usageLimit}`)
      )
    )
    .returning({ id: discountCodes.id });

  if (!updated) {
    return false;
  }

  await executor.insert(discountRedemptions).values({
    discountCodeId: input.discountCodeId,
    userId: input.userId,
    orderId: input.orderId,
    discountAmount: Math.max(0, Math.round(input.discountAmount)),
  });
  return true;
}

export async function recordDiscountRedemption(input: {
  discountCodeId: number;
  userId: number;
  orderId: number;
  discountAmount: number;
}) {
  return recordDiscountRedemptionWith(db as unknown as DbTransaction, input);
}

export async function listAdminDiscountCodes() {
  const rows = await db.select().from(discountCodes).orderBy(desc(discountCodes.createdAt));
  return rows.map((r) => ({
    id: String(r.id),
    code: r.code,
    title: r.title,
    description: r.description,
    discountType: r.discountType as 'percent' | 'fixed',
    discountValue: Number(r.discountValue),
    maxDiscountAmount: r.maxDiscountAmount !== null ? Number(r.maxDiscountAmount) : null,
    minOrderAmount: Number(r.minOrderAmount),
    appliesTo: r.appliesTo,
    usageLimit: r.usageLimit,
    usedCount: r.usedCount,
    perUserLimit: r.perUserLimit,
    expiresAt: r.expiresAt ? r.expiresAt.toISOString().slice(0, 10) : null,
    isActive: r.isActive,
    isPublicPromo: r.isPublicPromo,
  }));
}

export async function createAdminDiscountCode(input: {
  code: string;
  title: string;
  description?: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number;
  appliesTo: string;
  usageLimit?: number | null;
  perUserLimit?: number;
  expiresInDays?: number | null;
  isPublicPromo?: boolean;
}) {
  const code = input.code.trim().toUpperCase();
  const safeValue =
    input.discountType === 'percent'
      ? Math.max(1, Math.min(100, Math.round(input.discountValue)))
      : Math.max(1000, Math.round(input.discountValue));
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + Math.min(3650, Math.round(input.expiresInDays)) * 86_400_000)
      : null;

  const [created] = await db
    .insert(discountCodes)
    .values({
      code,
      title: input.title.trim(),
      description: (input.description ?? '').trim(),
      discountType: input.discountType,
      discountValue: safeValue,
      maxDiscountAmount:
        input.maxDiscountAmount && input.maxDiscountAmount > 0
          ? Math.round(input.maxDiscountAmount)
          : null,
      minOrderAmount: Math.max(0, Math.round(input.minOrderAmount ?? 0)),
      appliesTo: input.appliesTo,
      usageLimit: input.usageLimit && input.usageLimit > 0 ? Math.round(input.usageLimit) : null,
      perUserLimit: Math.max(1, Math.min(100, Math.round(input.perUserLimit ?? 1))),
      expiresAt,
      isActive: true,
      isPublicPromo: input.isPublicPromo ?? true,
    })
    .returning();
  return created;
}

export async function toggleAdminDiscountCode(id: number, isActive: boolean) {
  const [updated] = await db
    .update(discountCodes)
    .set({ isActive })
    .where(eq(discountCodes.id, id))
    .returning();
  return updated ?? null;
}

export async function deleteAdminDiscountCode(id: number) {
  const [deleted] = await db
    .delete(discountCodes)
    .where(eq(discountCodes.id, id))
    .returning();
  return deleted ?? null;
}
