/**
 * تست دودی (Smoke Test) پروژه اجاره
 * -----------------------------------
 * سرور در حال اجرا (npm run dev) را کامل تست می‌کند:
 *   - سلامت دیتابیس و APIهای عمومی (marketplace / cms / tariffs)
 *   - مسیرهای احراز هویت‌شده با ساخت نشست آزمایشی برای کاربران seed
 *   - عملیات نوشتن: علاقه‌مندی، ساخت/حذف آگهی، ویرایش پروفایل
 *   - دسترسی پنل مدیریت و پاسخ مورد انتظار OTP بدون پیامک
 *
 * پیش‌نیاز: سرور بالا باشد و `npm run db:seed` یک‌بار اجرا شده باشد.
 * اجرا:      npm run test:smoke
 */
import dotenv from 'dotenv';
dotenv.config();

import crypto from 'crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { listings, notifications, paymentOrders, userSessions, users } from '../src/db/schema.ts';
import { isMelipayamakConfigured } from '../src/lib/melipayamak.ts';
import { createUserSession } from '../src/db/repository.ts';

const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3000';
const CSRF = { 'x-requested-with': 'Ejareh-Web' };

let passed = 0;
let failed = 0;
const results: string[] = [];

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    passed++;
    results.push(`  ✅ ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    results.push(`  ❌ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* html/non-json */
  }
  return { status: res.status, body };
}

async function send(method: string, path: string, payload: unknown, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...CSRF,
      ...(cookie ? { cookie, origin: BASE } : {}),
    },
    body: JSON.stringify(payload),
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* ignore */
  }
  return { status: res.status, body };
}

async function createSession(uid: string): Promise<{ cookie: string; userId: number } | null> {
  const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (!user) return null;
  const token = crypto.randomBytes(32).toString('base64url');
  await db.insert(userSessions).values({
    userId: user.id,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    userAgent: 'smoke-test',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return { cookie: `ejareh_session=${token}`, userId: user.id };
}

async function revokeSession(cookie: string) {
  const token = cookie.split('=')[1];
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(userSessions.tokenHash, hash), isNull(userSessions.revokedAt)));
}

async function main() {
  console.log(`\n🧪 تست دودی علیه ${BASE}\n`);

  // ---------- 1) سلامت و APIهای عمومی ----------
  const health = await get('/api/health?strict=1');
  check('سلامت سرور + اتصال زنده دیتابیس', health.status === 200 && health.body?.db === 'connected', `db=${health.body?.db}`);

  const market = await get('/api/marketplace');
  check(
    'marketplace: دسته‌بندی‌ها و آگهی‌ها از دیتابیس',
    market.status === 200 && Array.isArray(market.body?.categories) && market.body.categories.length === 10 && Array.isArray(market.body?.listings) && market.body.listings.length >= 6,
    `${market.body?.categories?.length ?? 0} دسته، ${market.body?.listings?.length ?? 0} آگهی`
  );
  const firstListing = market.body?.listings?.[0];
  check('marketplace: آگهی نمونه تصویر و مشخصات دارد', Boolean(firstListing?.images?.length && firstListing?.specs !== undefined), firstListing?.title ?? '');

  // Server-side pagination + search + single-listing detail
  const paged = await get('/api/marketplace?page=1&limit=2');
  check(
    'marketplace صفحه‌بندی سروری (page/limit + متادیتا)',
    paged.status === 200 &&
      paged.body?.pagination?.page === 1 &&
      paged.body?.pagination?.total >= 6 &&
      Array.isArray(paged.body?.listings) &&
      paged.body.listings.length <= 2,
    `total=${paged.body?.pagination?.total} totalPages=${paged.body?.pagination?.totalPages}`
  );

  const searchWord = String(firstListing?.title ?? '').split(' ')[0];
  const searched = searchWord ? await get(`/api/marketplace?q=${encodeURIComponent(searchWord)}&limit=50`) : null;
  check(
    'marketplace جستجوی متنی سروری (q)',
    Boolean(searched?.body?.listings?.some((l: any) => l.id === firstListing?.id)),
    `q=${searchWord}`
  );

  const cheapest = await get('/api/marketplace?sort=cheapest&limit=3');
  check(
    'marketplace مرتب‌سازی سروری (cheapest)',
    Boolean(
      cheapest.body?.listings?.length >= 2 &&
        cheapest.body.listings[0].priceDaily <= cheapest.body.listings[1].priceDaily
    )
  );

  const detail = firstListing?.id ? await get(`/api/listings/${firstListing.id}`) : null;
  check(
    'جزئیات آگهی (GET /api/listings/:id + مشابه‌ها)',
    Boolean(detail?.status === 200 && detail.body?.listing?.id === firstListing?.id && Array.isArray(detail.body?.similarListings)),
    firstListing?.title ?? ''
  );

  const cms = await get('/api/cms');
  check(
    'cms: تنظیمات، قوانین و مقالات',
    cms.status === 200 && cms.body?.settings?.heroTitle && cms.body?.rules?.length > 0 && cms.body?.guides?.length > 0,
    `${cms.body?.rules?.length ?? 0} قانون، ${cms.body?.guides?.length ?? 0} مقاله`
  );

  const tariffs = await get('/api/monetization/settings');
  check('تعرفه‌های درآمدزایی', tariffs.status === 200 && typeof tariffs.body?.settings?.itemListingFee === 'number', `fee=${tariffs.body?.settings?.itemListingFee}`);

  const home = await fetch(`${BASE}/`);
  const html = await home.text();
  check(
    'صفحه اصلی HTML',
    home.status === 200 && (html.includes('<div id="root"') || html.includes('بازار هوشمند اجاره'))
  );

  const robots = await fetch(`${BASE}/robots.txt`);
  check('robots.txt', robots.status === 200);

  // ---------- 2) احراز هویت با نشست آزمایشی (کاربر seed) ----------
  const renter = await createSession('seed:renter-negar');
  check('ساخت نشست آزمایشی اجاره‌گیرنده', Boolean(renter));
  if (!renter) throw new Error('کاربر seed پیدا نشد؛ اول npm run db:seed');

  const me = await get('/api/me', renter.cookie);
  check(
    'GET /api/me: پروفایل + درخواست‌ها + گفتگوها از دیتابیس',
    me.status === 200 && me.body?.user?.uid === 'seed:renter-negar' && Array.isArray(me.body?.requests) && me.body.requests.length >= 1 && Array.isArray(me.body?.conversations) && me.body.conversations.length >= 1,
    `requests=${me.body?.requests?.length}, conversations=${me.body?.conversations?.length}`
  );

  // ---------- 3) عملیات نوشتن ----------
  const favTargetId = Number(market.body?.listings?.[0]?.id);
  const fav = await send('POST', '/api/favorites/toggle', { listingId: favTargetId }, renter.cookie);
  check('POST /api/favorites/toggle (نوشتن)', fav.status === 200 && typeof fav.body?.favorited === 'boolean', JSON.stringify(fav.body));

  const newListing = await send(
    'POST',
    '/api/listings',
    {
      title: 'کانن EF 50mm f/1.8 برای تست',
      categoryId: 'cameras',
      city: 'تهران',
      neighborhood: 'انقلاب',
      description: 'آگهی تستی ساخته‌شده توسط اسکریپت smoke test برای بررسی مسیر ذخیره‌سازی دیتابیس.',
      condition: 'نو',
      priceDaily: 250_000,
      deposit: 2_000_000,
      minDays: 1,
      maxDays: 10,
      deliveryAvailable: false,
      pickupAvailable: true,
      images: [],
      hasVideo: false,
      artType: 'camera',
      rules: [],
      requiredDocs: 'کارت ملی',
      cancellationPolicy: 'لغو رایگان',
      specs: [{ label: 'فلنج', value: 'Canon EF' }],
    },
    renter.cookie
  );
  check('POST /api/listings (ساخت آگهی)', newListing.status === 201 && Boolean(newListing.body?.id), `id=${newListing.body?.id ?? '-'}`);

  const billing = await get('/api/me/billing', renter.cookie);
  const createdId = Number(newListing.body?.id);
  const persisted = Array.isArray(billing.body?.listingsMeta)
    ? billing.body.listingsMeta.some((l: any) => String(l.id) === String(createdId))
    : false;
  check('آگهی ساخته‌شده در دیتابیس ماندگار شد', billing.status === 200 && persisted, `billing listings=${billing.body?.listingsMeta?.length ?? 0}`);

  if (createdId > 0) {
    // ---------- 3.1) سقف ویرایش آگهی: پیش از انتشار نامحدود، پس از انتشار حداکثر ۳ بار ----------
    await db.update(listings).set({ status: 'pending_review', ownerEditCount: 0 }).where(eq(listings.id, createdId));

    let prePublishOk = true;
    for (let i = 1; i <= 4; i++) {
      const edit = await send('PATCH', `/api/listings/${createdId}`, { title: `کانن EF 50mm f/1.8 ویرایش پیش از انتشار ${i}` }, renter.cookie);
      if (edit.status !== 200) prePublishOk = false;
    }
    check('ویرایش آگهی: پیش از انتشار (در انتظار تأیید) ویرایش نامحدود است', prePublishOk);

    const billingPrePublish = await get('/api/me/billing', renter.cookie);
    const metaPrePublish = Array.isArray(billingPrePublish.body?.listingsMeta)
      ? billingPrePublish.body.listingsMeta.find((l: any) => String(l.id) === String(createdId))
      : null;
    check(
      'ویرایش آگهی: متا پیش از انتشار editsRemaining=null (نامحدود) است',
      billingPrePublish.status === 200 && metaPrePublish?.editsRemaining === null,
      `editsRemaining=${String(metaPrePublish?.editsRemaining)}`
    );

    // شبیه‌سازی انتشار آگهی؛ از اینجا سقف ۳ ویرایش اعمال می‌شود
    await db.update(listings).set({ status: 'active' }).where(eq(listings.id, createdId));

    let firstThreeOk = true;
    for (let i = 1; i <= 3; i++) {
      const edit = await send('PATCH', `/api/listings/${createdId}`, { title: `کانن EF 50mm f/1.8 ویرایش پس از انتشار ${i}` }, renter.cookie);
      if (edit.status !== 200) firstThreeOk = false;
    }
    check('ویرایش آگهی: سه ویرایش اول پس از انتشار مجاز است', firstThreeOk);

    const fourthEdit = await send('PATCH', `/api/listings/${createdId}`, { title: 'ویرایش چهارم ممنوع' }, renter.cookie);
    check(
      'ویرایش آگهی: ویرایش چهارم پس از انتشار با 403 مسدود می‌شود',
      fourthEdit.status === 403 && /ویرایش/.test(fourthEdit.body?.error ?? ''),
      `status=${fourthEdit.status} error=${fourthEdit.body?.error ?? '-'}`
    );

    const statusOnly = await send('PATCH', `/api/listings/${createdId}`, { status: 'paused' }, renter.cookie);
    check('ویرایش آگهی: تغییر وضعیت (توقف) پس از سقف ویرایش هم مجاز است', statusOnly.status === 200, `status=${statusOnly.status}`);

    const billingAfterEdits = await get('/api/me/billing', renter.cookie);
    const metaAfterEdits = Array.isArray(billingAfterEdits.body?.listingsMeta)
      ? billingAfterEdits.body.listingsMeta.find((l: any) => String(l.id) === String(createdId))
      : null;
    check(
      'ویرایش آگهی: متای کاربر پس از انتشار editsRemaining=0 را نشان می‌دهد',
      billingAfterEdits.status === 200 && metaAfterEdits?.editsRemaining === 0 && metaAfterEdits?.ownerEditCount === 3,
      `editsRemaining=${metaAfterEdits?.editsRemaining ?? '-'} ownerEditCount=${metaAfterEdits?.ownerEditCount ?? '-'}`
    );

    // ---------- 3.2) کیف پول: شارژ و پرداخت هزینه ثبت/تمدید از موجودی ----------
    await db.update(users).set({ walletBalance: 1_000_000 }).where(eq(users.id, renter.userId));

    const unauthTopup = await send('POST', '/api/me/wallet/topup', { amount: 250_000 });
    check('کیف پول: شارژ بدون ورود → 401', unauthTopup.status === 401, `status=${unauthTopup.status}`);

    const smallTopup = await send('POST', '/api/me/wallet/topup', { amount: 100 }, renter.cookie);
    check('کیف پول: مبلغ شارژ کمتر از حداقل مجاز → 400', smallTopup.status === 400, `status=${smallTopup.status}`);

    const topup = await send('POST', '/api/me/wallet/topup', { amount: 250_000 }, renter.cookie);
    const topupOrderId = Number(topup.body?.order?.id);
    check(
      'کیف پول: ثبت سفارش شارژ کیف پول',
      topup.status === 201 && topup.body?.order?.orderType === 'wallet_topup' && Number(topup.body?.order?.amount) === 250_000,
      `status=${topup.status} type=${topup.body?.order?.orderType ?? '-'}`
    );

    const payTopupFromWallet = topupOrderId > 0
      ? await send('POST', '/api/me/wallet/pay', { orderId: topupOrderId }, renter.cookie)
      : null;
    check(
      'کیف پول: پرداخت سفارش شارژ از خود کیف پول ممنوع است (409)',
      payTopupFromWallet?.status === 409,
      `status=${payTopupFromWallet?.status ?? '-'}`
    );

    // فاکتور هزینه ثبت آگهی را مستقیم در دیتابیس می‌سازیم و از کیف پول تسویه می‌کنیم
    await db.update(listings).set({ status: 'pending_payment' }).where(eq(listings.id, createdId));
    const [feeOrder] = await db
      .insert(paymentOrders)
      .values({
        orderCode: `SMOKE-FEE-${crypto.randomInt(100000, 999999)}`,
        userId: renter.userId,
        listingId: createdId,
        orderType: 'listing_fee',
        amount: 300_000,
        status: 'pending',
        paymentMethod: 'manual_card',
      })
      .returning();
    const feePay = feeOrder ? await send('POST', '/api/me/wallet/pay', { orderId: feeOrder.id }, renter.cookie) : null;
    check(
      'کیف پول: پرداخت هزینه ثبت آگهی از موجودی کیف پول',
      feePay?.status === 200 && feePay.body?.walletBalance === 700_000,
      `status=${feePay?.status ?? '-'} balance=${feePay?.body?.walletBalance ?? '-'}`
    );

    const billingAfterFeePay = await get('/api/me/billing', renter.cookie);
    const topupOrderMeta = (Array.isArray(billingAfterFeePay.body?.orders) ? billingAfterFeePay.body.orders : [])
      .find((o: any) => String(o?.id) === String(topupOrderId));
    check(
      'کد سفارش ساخته‌شده فقط عددی و حداقل ۶ رقمی است (INV-<digits>)',
      /^INV-\d{6,}$/.test(String(topupOrderMeta?.orderCode ?? '')),
      `orderCode=${topupOrderMeta?.orderCode ?? '-'}`
    );
    const feeMeta = Array.isArray(billingAfterFeePay.body?.listingsMeta)
      ? billingAfterFeePay.body.listingsMeta.find((l: any) => String(l.id) === String(createdId))
      : null;
    check(
      'کیف پول: پس از پرداخت هزینه ثبت، آگهی از وضعیت انتظار پرداخت خارج می‌شود',
      billingAfterFeePay.body?.walletBalance === 700_000 && feeMeta?.status !== 'pending_payment',
      `walletBalance=${billingAfterFeePay.body?.walletBalance ?? '-'} listingStatus=${feeMeta?.status ?? '-'}`
    );

    // تمدید آگهی با موجودی ناکافی → 402؛ پس از تأمین موجودی → موفق
    const [renewOrder] = await db
      .insert(paymentOrders)
      .values({
        orderCode: `SMOKE-RENEW-${crypto.randomInt(100000, 999999)}`,
        userId: renter.userId,
        listingId: createdId,
        orderType: 'renew',
        amount: 200_000,
        status: 'pending',
        paymentMethod: 'manual_card',
      })
      .returning();
    await db.update(users).set({ walletBalance: 100_000 }).where(eq(users.id, renter.userId));
    const poorPay = renewOrder ? await send('POST', '/api/me/wallet/pay', { orderId: renewOrder.id }, renter.cookie) : null;
    check('کیف پول: موجودی ناکافی برای پرداخت تمدید → 402', poorPay?.status === 402, `status=${poorPay?.status ?? '-'}`);

    await db.update(users).set({ walletBalance: 700_000 }).where(eq(users.id, renter.userId));
    const renewPay = renewOrder ? await send('POST', '/api/me/wallet/pay', { orderId: renewOrder.id }, renter.cookie) : null;
    check(
      'کیف پول: پرداخت تمدید آگهی از موجودی کیف پول',
      renewPay?.status === 200 && renewPay.body?.walletBalance === 500_000,
      `status=${renewPay?.status ?? '-'} balance=${renewPay?.body?.walletBalance ?? '-'}`
    );

    // شارژ کارت‌به‌کارت: ثبت فیش توسط کاربر و تأیید مدیر → موجودی کیف پول شارژ می‌شود
    const cardTopup = await send('POST', '/api/me/wallet/topup', { amount: 400_000 }, renter.cookie);
    const cardTopupOrderId = Number(cardTopup.body?.order?.id);
    const trackingSubmit = cardTopupOrderId > 0
      ? await send('POST', `/api/orders/${cardTopupOrderId}/tracking`, {
          trackingRef: '6037998172645301',
          payerCardLast4: '6037',
          payerName: 'نگار اجاره‌گیرنده',
          // Minimal 1x1 PNG receipt (the API requires a receipt image data URL)
          receiptImageUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        }, renter.cookie)
      : null;
    check(
      'کیف پول: ثبت رسید کارت‌به‌کارت سفارش شارژ (در انتظار بررسی مدیر)',
      trackingSubmit?.status === 200 && trackingSubmit.body?.order?.status === 'awaiting_review',
      `status=${trackingSubmit?.status ?? '-'} orderStatus=${trackingSubmit?.body?.order?.status ?? '-'}`
    );

    const walletAdmin = await createSession('seed:owner-admin');
    const adminApprove = walletAdmin && cardTopupOrderId > 0
      ? await send('POST', `/api/admin/orders/${cardTopupOrderId}/review`, { action: 'approve' }, walletAdmin.cookie)
      : null;
    check(
      'کیف پول: تأیید مدیر برای سفارش شارژ کارت‌به‌کارت',
      adminApprove?.status === 200 && adminApprove.body?.order?.status === 'paid',
      `status=${adminApprove?.status ?? '-'} orderStatus=${adminApprove?.body?.order?.status ?? '-'}`
    );
    if (walletAdmin) await revokeSession(walletAdmin.cookie);

    const billingAfterApproval = await get('/api/me/billing', renter.cookie);
    check(
      'کیف پول: پس از تأیید مدیر، موجودی کیف پول شارژ شد',
      billingAfterApproval.body?.walletBalance === 900_000,
      `walletBalance=${billingAfterApproval.body?.walletBalance ?? '-'}`
    );

    // ضدتقلب کارت‌به‌کارت: یک واریز واقعی فقط یک سفارش را می‌تواند تسویه کند؛
    // کد پیگیری یا تصویر رسیدِ مصرف‌شده نباید برای سفارش دیگری پذیرفته شود.
    const reuseTopup = await send('POST', '/api/me/wallet/topup', { amount: 300_000 }, renter.cookie);
    const reuseOrderId = Number(reuseTopup.body?.order?.id);
    const smokeReceiptPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const dupTracking = reuseOrderId > 0
      ? await send('POST', `/api/orders/${reuseOrderId}/tracking`, {
          trackingRef: '6037998172645301',
          payerCardLast4: '6037',
          payerName: 'نگار اجاره‌گیرنده',
          receiptImageUrl: smokeReceiptPng,
        }, renter.cookie)
      : null;
    check(
      'ضدتقلب: استفاده مجدد از کد پیگیری مصرف‌شده رد می‌شود',
      dupTracking?.status === 409,
      `status=${dupTracking?.status ?? '-'}`
    );
    const dupReceipt = reuseOrderId > 0
      ? await send('POST', `/api/orders/${reuseOrderId}/tracking`, {
          trackingRef: '6037998172645302',
          payerCardLast4: '6037',
          payerName: 'نگار اجاره‌گیرنده',
          receiptImageUrl: smokeReceiptPng,
        }, renter.cookie)
      : null;
    check(
      'ضدتقلب: استفاده مجدد از تصویر رسید مصرف‌شده رد می‌شود',
      dupReceipt?.status === 409,
      `status=${dupReceipt?.status ?? '-'}`
    );

    // ضدتقلب انتشار: تمدید نباید جایگزین هزینه ثبت آگهی پرداخت‌نشده شود و
    // آگهی حذف‌شده نباید با PATCH دوباره فعال شود.
    const secondListing = await send('POST', '/api/listings', {
      title: 'لنز سیگما ۲۴-۷۰ برای تست ضدتقلب',
      categoryId: 'cameras',
      city: 'تهران',
      neighborhood: 'انقلاب',
      description: 'آگهی تستی مسیرهای ضدتقلب smoke test که انتظار می‌رود در انتظار پرداخت بماند.',
      condition: 'نو',
      priceDaily: 300_000,
      deposit: 2_000_000,
      minDays: 1,
      maxDays: 10,
      deliveryAvailable: false,
      pickupAvailable: true,
      images: [],
      hasVideo: false,
      artType: 'camera',
      rules: [],
      requiredDocs: 'کارت ملی',
      cancellationPolicy: 'لغو رایگان',
      specs: [],
    }, renter.cookie);
    const secondId = Number(secondListing.body?.id);
    const renewUnpaid = secondId > 0
      ? await send('POST', '/api/orders', { orderType: 'renew', listingId: secondId }, renter.cookie)
      : null;
    check(
      'ضدتقلب: تمدید آگهی پرداخت‌نشده رد می‌شود',
      renewUnpaid?.status === 400,
      `status=${renewUnpaid?.status ?? '-'}`
    );
    if (secondId > 0) {
      await send('DELETE', `/api/listings/${secondId}`, {}, renter.cookie);
      const resurrect = await send('PATCH', `/api/listings/${secondId}`, { status: 'active' }, renter.cookie);
      check(
        'ضدتقلب: آگهی حذف‌شده با PATCH دوباره فعال نمی‌شود',
        resurrect.body?.listing?.status === 'deleted',
        `status=${resurrect.body?.listing?.status ?? '-'}`
      );
    }

    // یادآوری انقضا (۴ روز مانده): اعلان درون‌برنامه‌ای مالک، فقط یک‌بار در هر دوره اعتبار
    await db.update(listings).set({
      status: 'active',
      expiresAt: new Date(Date.now() + 2 * 86_400_000),
      expiryReminderSentAt: null,
    }).where(eq(listings.id, createdId));
    const reminderAdmin = await createSession('seed:owner-admin');
    const countExpiryReminders = async () => {
      const me = await get('/api/me', renter.cookie);
      const list = Array.isArray(me.body?.notifications) ? me.body.notifications : [];
      return list.filter((n: any) => String(n.title ?? '').includes('یادآوری تمدید آگهی')).length;
    };
    const reminderRun = reminderAdmin
      ? await send('POST', '/api/admin/sms/send-renewal-reminders', {}, reminderAdmin.cookie)
      : null;
    check(
      'یادآوری تمدید: sweeper آگهی نزدیک انقضا را یادآوری می‌کند',
      reminderRun?.status === 200 && Number(reminderRun.body?.reminded ?? 0) >= 1,
      `status=${reminderRun?.status ?? '-'} reminded=${reminderRun?.body?.reminded ?? '-'}`
    );
    const remindersAfterFirstRun = await countExpiryReminders();
    if (reminderAdmin) {
      await send('POST', '/api/admin/sms/send-renewal-reminders', {}, reminderAdmin.cookie);
      await revokeSession(reminderAdmin.cookie);
    }
    const remindersAfterSecondRun = await countExpiryReminders();
    check(
      'یادآوری تمدید: اعلان مالک ثبت شد و در اجرای دوم تکرار نشد',
      remindersAfterFirstRun >= 1 && remindersAfterSecondRun === remindersAfterFirstRun,
      `first=${remindersAfterFirstRun} second=${remindersAfterSecondRun}`
    );

    // مدل درآمد ترکیبی: سهمیه رایگان ماهانه مالک تمام شده (۰) → کارمزد ۵٪ مالک
    // مسدودکننده تأیید، و سهم اجاره‌گیرنده ۲٪ به‌صورت شفاف در صورت‌حساب او ثبت می‌شود.
    const commAdmin = await createSession('seed:owner-admin');
    const commRenter = await createSession('seed:owner-saman');
    const prevSettings = ((await get('/api/monetization/settings')).body?.settings ?? {}) as any;
    if (commAdmin) {
      await send(
        'PATCH',
        '/api/admin/settings',
        { freeApprovedRentalsPerMonth: 0, rentalCommissionPercent: 5, renterCommissionPercent: 2 },
        commAdmin.cookie
      );
    }
    const commReq = commRenter
      ? await send(
          'POST',
          '/api/requests',
          { listingId: createdId, startDateLabel: '1405-01-01', endDateLabel: '1405-01-03', days: 2 },
          commRenter.cookie
        )
      : null;
    const commRequestId = String(commReq?.body?.request?.id ?? '');
    check(
      'کارمزد اجاره: ثبت درخواست اجاره توسط اجاره‌گیرنده',
      commReq?.status === 201 && commRequestId.length > 0,
      `status=${commReq?.status ?? '-'} id=${commRequestId || '-'}`
    );
    const commApprove = commRequestId
      ? await send('PATCH', `/api/requests/${commRequestId}/status`, { status: 'تایید شده' }, renter.cookie)
      : null;
    check(
      'کارمزد اجاره: سهمیه ماهانه مالک تمام → تأیید بدون پرداخت کارمزد نیست (402، ۵٪)',
      commApprove?.status === 402 &&
        commApprove.body?.requiresCommissionPayment === true &&
        Number(commApprove.body?.commissionPercent) === 5 &&
        Number(commApprove.body?.commissionAmount) > 0,
      `status=${commApprove?.status ?? '-'} percent=${commApprove?.body?.commissionPercent ?? '-'} amount=${commApprove?.body?.commissionAmount ?? '-'}`
    );
    const commOrderId = String(commApprove?.body?.orderId ?? '');
    const commReview = commAdmin && commOrderId
      ? await send('POST', `/api/admin/orders/${commOrderId}/review`, { action: 'approve' }, commAdmin.cookie)
      : null;
    check(
      'کارمزد اجاره: پرداخت کارمزد (تأیید ادمین) اجاره را خودکار تأیید می‌کند',
      commReview?.status === 200 && commReview.body?.ok === true,
      `status=${commReview?.status ?? '-'}`
    );
    const commMe = commRenter ? await get('/api/me', commRenter.cookie) : null;
    const commRequest = (Array.isArray(commMe?.body?.requests) ? commMe.body.requests : []).find(
      (q: any) => String(q.id) === commRequestId
    );
    const expectedRenterShare = Math.round(Number(commRequest?.rentalFee ?? 0) * 0.02);
    check(
      'کارمزد اجاره: صورت‌حساب شفاف — سهم اجاره‌گیرنده ۲٪ (مبلغ اجاره بدون ودیعه) ثبت شد',
      commRequest?.status === 'تایید شده' &&
        Number(commRequest?.renterCommissionPercent) === 2 &&
        Number(commRequest?.renterCommissionAmount) === expectedRenterShare &&
        expectedRenterShare > 0,
      `status=${commRequest?.status ?? '-'} renterPercent=${commRequest?.renterCommissionPercent ?? '-'} renterAmount=${commRequest?.renterCommissionAmount ?? '-'} expected=${expectedRenterShare}`
    );
    if (commAdmin) {
      await send(
        'PATCH',
        '/api/admin/settings',
        {
          freeApprovedRentalsPerMonth: Number(prevSettings.freeApprovedRentalsPerMonth ?? 5),
          rentalCommissionPercent: Number(prevSettings.rentalCommissionPercent ?? 5),
          renterCommissionPercent: Number(prevSettings.renterCommissionPercent ?? 0),
        },
        commAdmin.cookie
      );
      await revokeSession(commAdmin.cookie);
    }
    if (commRenter) await revokeSession(commRenter.cookie);

    const del = await send('DELETE', `/api/listings/${createdId}`, {}, renter.cookie);
    check('DELETE /api/listings/:id (حذف)', del.status === 200 && del.body?.deleted === true);
  }

  const patch = await send('PATCH', '/api/me', { city: 'تهران', smsOptIn: true }, renter.cookie);
  check('PATCH /api/me (ویرایش پروفایل)', patch.status === 200 && patch.body?.user?.city === 'تهران', `city=${patch.body?.user?.city}`);

  // ---------- 4) پنل مدیریت ----------
  const admin = await createSession('seed:owner-admin');
  if (admin) {
    const overview = await get('/api/admin/overview', admin.cookie);
    check(
      'GET /api/admin/overview (دسترسی مدیر)',
      overview.status === 200 && Boolean(overview.body?.readiness),
      `sms=${overview.body?.readiness?.smsConfigured}, appUrl=${overview.body?.readiness?.appUrlConfigured}`
    );
    const adminStats = overview.body?.stats;
    check(
      'داشبورد ادمین: آمار SQL با طول لیست‌ها سازگار است',
      overview.status === 200 &&
        adminStats?.totalUsersCount === overview.body?.users?.length &&
        adminStats?.totalRentalRequestsCount === overview.body?.rentalRequests?.length &&
        adminStats?.blacklistCount === overview.body?.blacklist?.length &&
        typeof adminStats?.totalPaidRevenue === 'number',
      `users=${adminStats?.totalUsersCount}/${overview.body?.users?.length}, requests=${adminStats?.totalRentalRequestsCount}/${overview.body?.rentalRequests?.length}, blacklist=${adminStats?.blacklistCount}/${overview.body?.blacklist?.length}, revenue=${adminStats?.totalPaidRevenue}`
    );
    check(
      'داشبورد ادمین: شمارنده‌های هر آگهی/کاربر/سفارش عددی‌اند (تجمیع GROUP BY)',
      overview.status === 200 &&
        (overview.body?.listings ?? []).every(
          (l: any) =>
            typeof l.requestsCount === 'number' &&
            typeof l.reviewsCount === 'number' &&
            typeof l.favoritesCount === 'number' &&
            typeof l.openReportsCount === 'number'
        ) &&
        (overview.body?.users ?? []).every(
          (u: any) =>
            typeof u.listingsCount === 'number' &&
            typeof u.activeListingsCount === 'number' &&
            typeof u.totalSpent === 'number' &&
            typeof u.requestsAsRenter === 'number' &&
            typeof u.requestsAsOwner === 'number'
        ) &&
        (overview.body?.orders ?? []).every((o: any) => typeof o.userRejectedOrdersCount === 'number'),
      `listings=${overview.body?.listings?.length}, users=${overview.body?.users?.length}, orders=${overview.body?.orders?.length}`
    );
    await revokeSession(admin.cookie);
  } else {
    check('ساخت نشست مدیر', false, 'کاربر seed:owner-admin یافت نشد');
  }

  // ---------- 5) وضعیت پنل پیامک (OTP) ----------
  if (isMelipayamakConfigured()) {
    // اگر ملی‌پیامک در .env تنظیم شده باشد، پیامک واقعی ارسال نمی‌کنیم تا اعتبار هدر نرود
    // و به شماره آزمایشی پیامک نفرستد؛ فقط بررسی اعتبارسنجی ورودی نامعتبر را تست می‌کنیم.
    const badOtp = await send('POST', '/api/auth/otp/request', { phone: '123' });
    check(
      'OTP با ملی‌پیامک فعال: رد شماره نامعتبر (بدون ارسال پیامک واقعی)',
      badOtp.status === 400,
      `status=${badOtp.status}`
    );
  } else {
    const otp = await send('POST', '/api/auth/otp/request', { phone: '09121234567' });
    check('OTP بدون تنظیم ملی‌پیامک → 503 (رفتار صحیح)', otp.status === 503, `status=${otp.status}`);
  }

  // ---------- 5.5) گفتگو: ایندکس یکتا و شمارش واقعی خوانده‌نشده ----------
  const convOpen1 = firstListing?.id
    ? await send('POST', '/api/conversations', { listingId: Number(firstListing.id) }, renter.cookie)
    : null;
  const convOpen2 = firstListing?.id
    ? await send('POST', '/api/conversations', { listingId: Number(firstListing.id) }, renter.cookie)
    : null;
  check(
    'گفتگو: ساخت دوباره همان گفتگو (ایندکس یکتا، بدون خطای 500)',
    convOpen1?.status === 200 &&
      convOpen2?.status === 200 &&
      convOpen1.body?.conversationId === convOpen2.body?.conversationId,
    `conv=${convOpen1?.body?.conversationId}`
  );

  const meBefore = await get('/api/me', renter.cookie);
  const seededThread = (meBefore.body?.conversations ?? []).find((c: any) => c.unreadCount >= 1);
  check(
    'گفتگو: شمارش خوانده‌نشده واقعی (پیام نمونه seed خوانده نشده است)',
    Boolean(seededThread),
    seededThread ? `unread=${seededThread.unreadCount}` : 'no unread thread found'
  );

  if (seededThread) {
    const read = await send('POST', `/api/conversations/${seededThread.id}/read`, {}, renter.cookie);
    check(
      'گفتگو: ثبت خواندن پیام‌ها (POST /api/conversations/:id/read)',
      read.status === 200 && read.body?.ok === true,
      `marked=${read.body?.marked}`
    );

    const meAfterRead = await get('/api/me', renter.cookie);
    const threadAfterRead = (meAfterRead.body?.conversations ?? []).find((c: any) => c.id === seededThread.id);
    check(
      'گفتگو: شمارش خوانده‌نشده پس از خواندن صفر می‌شود',
      threadAfterRead?.unreadCount === 0,
      `unread=${threadAfterRead?.unreadCount}`
    );

    const admin2 = await createSession('seed:owner-admin');
    if (admin2) {
      const sent2 = await send(
        'POST',
        `/api/conversations/${seededThread.id}/messages`,
        { text: 'پیام آزمایشی تست دودی' },
        admin2.cookie
      );
      const meAfterSend = await get('/api/me', renter.cookie);
      const threadAfterSend = (meAfterSend.body?.conversations ?? []).find((c: any) => c.id === seededThread.id);
      check(
        'گفتگو: پیام جدید مالک، خوانده‌نشده مستأجر را زیاد می‌کند',
        sent2.status === 201 && threadAfterSend?.unreadCount >= 1,
        `status=${sent2.status} unread=${threadAfterSend?.unreadCount}`
      );
      await revokeSession(admin2.cookie);
    }
  }

  // ---------- 5.7) حذف حساب کاربری (DELETE /api/me) ----------
  const unauthDelete = await send('DELETE', '/api/me', {});
  check('حذف حساب: بدون ورود → 401', unauthDelete.status === 401, `status=${unauthDelete.status}`);

  const throwPhone = `0912${String(crypto.randomInt(1000000, 9999999))}`;
  const [throwaway] = await db
    .insert(users)
    .values({
      uid: `phone:${throwPhone}`,
      email: '',
      fullName: 'کاربر حذف اسموک',
      phone: throwPhone,
    })
    .returning();
  const throwSession = throwaway ? await createSession(throwaway.uid) : null;
  if (throwaway && throwSession) {
    const deleted = await send('DELETE', '/api/me', {}, throwSession.cookie);
    check(
      'حذف حساب: کاربر لاگین‌شده با موفقیت حذف نرم می‌شود',
      deleted.status === 200 && deleted.body?.ok === true,
      `status=${deleted.status}`
    );
    const reuse = await get('/api/me', throwSession.cookie);
    check(
      'حذف حساب: نشست باطل‌شده دیگر معتبر نیست (401)',
      reuse.status === 401,
      `status=${reuse.status}`
    );
    const [deletedRow] = await db.select().from(users).where(eq(users.id, throwaway.id)).limit(1);
    check(
      'حذف حساب: اطلاعات شخصی ناشناس و حساب غیرفعال شده است',
      deletedRow?.phone === `deleted-${throwaway.id}` &&
        deletedRow?.fullName === 'کاربر حذف‌شده' &&
        deletedRow?.isBlacklisted === true &&
        deletedRow?.deletedAt != null,
      `phone=${deletedRow?.phone}`
    );
    await db.delete(userSessions).where(eq(userSessions.userId, throwaway.id));
    await db.delete(users).where(eq(users.id, throwaway.id));
  } else {
    check('حذف حساب: ساخت کاربر آزمایشی', false, 'insert/session failed');
  }

  // ---------- نشست‌ها: ذخیره IP، هشدار ورود جدید و لغو نشست ----------
  // حذف هشدارهای امنیتی قبلی تا اجرای دوباره روی همان دیتابیس پایدار بماند (سقف ۲۴ ساعته هشدار)
  await db
    .delete(notifications)
    .where(and(eq(notifications.userId, renter.userId), eq(notifications.type, 'security')));

  const renterToken = renter.cookie.split('=')[1] ?? '';
  const renterTokenHash = crypto.createHash('sha256').update(renterToken).digest('hex');
  const [renterSessionRow] = await db
    .select({ id: userSessions.id })
    .from(userSessions)
    .where(eq(userSessions.tokenHash, renterTokenHash))
    .limit(1);

  const secondToken = crypto.randomBytes(32).toString('base64url');
  await createUserSession(
    renter.userId,
    crypto.createHash('sha256').update(secondToken).digest('hex'),
    new Date(Date.now() + 60 * 60 * 1000),
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
    '203.0.113.7'
  );
  const secondCookie = `ejareh_session=${secondToken}`;

  const sessionsList = await get('/api/me/sessions', secondCookie);
  const sessArr: any[] = Array.isArray(sessionsList.body?.sessions) ? sessionsList.body.sessions : [];
  const mine = sessArr.find((s: any) => s.isCurrent);
  const other = renterSessionRow
    ? sessArr.find((s: any) => String(s.id) === String(renterSessionRow.id))
    : undefined;
  check(
    'نشست‌ها: لیست نشست‌های فعال با تشخیص نشست جاری و IP ذخیره‌شده',
    sessionsList.status === 200 && Boolean(mine) && mine?.ipAddress === '203.0.113.7' && Boolean(other),
    `count=${sessArr.length} ip=${mine?.ipAddress ?? '-'}`
  );

  const [secNotif] = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, renter.userId), eq(notifications.type, 'security')))
    .limit(1);
  check('نشست‌ها: ورود از مرورگر جدید اعلان امنیتی ساخت', Boolean(secNotif), secNotif?.title ?? '-');

  if (mine && other) {
    const revokeCurrent = await send('DELETE', `/api/me/sessions/${mine.id}`, {}, secondCookie);
    check('نشست‌ها: لغو نشست جاری از این مسیر ممنوع است (400)', revokeCurrent.status === 400, `status=${revokeCurrent.status}`);

    const revokeOther = await send('DELETE', `/api/me/sessions/${other.id}`, {}, secondCookie);
    const otherMe = await get('/api/me', renter.cookie);
    check(
      'نشست‌ها: لغو نشست دیگر آن دستگاه را بی‌اعتبار می‌کند (401)',
      revokeOther.status === 200 && otherMe.status === 401,
      `revoke=${revokeOther.status} me=${otherMe.status}`
    );

    // نشست اصلی تست لغو شد؛ نشست تازه برای بخش پاک‌سازی بساز
    const restored = await createSession('seed:renter-negar');
    if (restored) renter.cookie = restored.cookie;
    check('نشست‌ها: بازیابی نشست تست پس از لغو', Boolean(restored));
  } else {
    check('نشست‌ها: لغو نشست جاری/دیگر', false, 'نشست جاری یا اصلی در لیست یافت نشد');
  }

  // ---------- 6) پاک‌سازی ----------
  await revokeSession(renter.cookie);
  const healthAfter = await get('/api/health?strict=1');
  check('سلامت نهایی دیتابیس', healthAfter.status === 200 && healthAfter.body?.db === 'connected');

  console.log(results.join('\n'));
  console.log(`\nنتیجه: ${passed} موفق | ${failed} ناموفق\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('❌ خطای تست:', err);
  process.exit(1);
});
