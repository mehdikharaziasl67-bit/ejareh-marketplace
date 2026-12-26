/**
 * اسکریپت داده اولیه (Seed) برای توسعه و تست لوکال
 * --------------------------------------------------
 * جداول خالی را با دسته‌بندی‌ها، کاربران نمونه، آگهی‌ها، نظرات،
 * یک درخواست اجاره و یک گفتگو پر می‌کند. کاملاً ایدمپوتنت است:
 * اجرای چندباره باعث رکورد تکراری نمی‌شود.
 *
 * اجرا:  npm run db:seed   (یا npx tsx scripts/seed.ts)
 */
import dotenv from 'dotenv';
dotenv.config();

import { asc, eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  categories,
  conversations,
  listingSpecs,
  listings,
  messages,
  monetizationSettings,
  notifications,
  rentalRequests,
  reviews,
  siteSettings,
  users,
} from '../src/db/schema.ts';
import { seedDefaultCmsContent } from '../src/db/cmsRepo.ts';
import { ensureStarterDiscountCodes } from '../src/db/promoAndSmsRepo.ts';

const CATEGORY_ROWS = [
  { id: 'real-estate', name: 'املاک', shortName: 'ملک', iconName: 'Home', sortOrder: 1 },
  { id: 'vehicles', name: 'خودرو', shortName: 'خودرو', iconName: 'Car', sortOrder: 2 },
  { id: 'electronics', name: 'الکترونیک', shortName: 'الکترونیک', iconName: 'Laptop', sortOrder: 3 },
  { id: 'cameras', name: 'دوربین', shortName: 'دوربین', iconName: 'Camera', sortOrder: 4 },
  { id: 'tools', name: 'ابزار', shortName: 'ابزار', iconName: 'Wrench', sortOrder: 5 },
  { id: 'home-appliances', name: 'لوازم خانگی', shortName: 'خانگی', iconName: 'Coffee', sortOrder: 6 },
  { id: 'sports', name: 'ورزشی', shortName: 'ورزشی', iconName: 'Bike', sortOrder: 7 },
  { id: 'events', name: 'مراسم', shortName: 'مراسم', iconName: 'Music', sortOrder: 8 },
  { id: 'office', name: 'اداری', shortName: 'اداری', iconName: 'Monitor', sortOrder: 9 },
  { id: 'other', name: 'سایر', shortName: 'سایر', iconName: 'Package', sortOrder: 10 },
];

const USER_ROWS = [
  {
    uid: 'seed:owner-admin',
    email: 'mehdi.kharazi.asl67@gmail.com',
    phone: '09120000001',
    fullName: 'مدیر سایت (نمونه)',
    avatarInitials: 'مد',
    city: 'تهران',
    role: 'owner',
    verified: true,
    isAdmin: true,
    kycStatus: 'verified',
    completedRentals: 12,
    memberSince: 'فروردین ۱۴۰۴',
  },
  {
    uid: 'seed:owner-saman',
    email: 'saman.rezaei@example.com',
    phone: '09120000002',
    fullName: 'سامان رضایی',
    avatarInitials: 'سر',
    city: 'کرج',
    role: 'owner',
    verified: true,
    kycStatus: 'verified',
    completedRentals: 7,
    memberSince: 'مهر ۱۴۰۴',
  },
  {
    uid: 'seed:renter-negar',
    email: 'negar.ahmadi@example.com',
    phone: '09120000003',
    fullName: 'نگار احمدی',
    avatarInitials: 'نا',
    city: 'تهران',
    role: 'renter',
    verified: true,
    kycStatus: 'verified',
    completedRentals: 4,
    memberSince: 'دی ۱۴۰۵',
  },
];

const LISTING_ROWS: {
  slug: string;
  ownerUid: string;
  categoryId: string;
  title: string;
  description: string;
  city: string;
  neighborhood: string;
  brand: string;
  model: string;
  priceDaily: number;
  priceWeekly: number;
  deposit: number;
  images: string[];
  artType: string;
  featured?: boolean;
  recommended?: boolean;
  specs: { label: string; value: string }[];
}[] = [
  {
    slug: 'canon-eos-r6-vanak',
    ownerUid: 'seed:owner-admin',
    categoryId: 'cameras',
    title: 'دوربین کانن EOS R6 مارک ۲ به همراه لنز ۲۴-۷۰',
    description:
      'دوربین حرفه‌ای کانن EOS R6 Mark II با لنز RF 24-70mm f/2.8، مناسب عکاسی عروسی، تبلیغاتی و مستند. کیف حمل، دو باتری و کارت حافظه ۱۲۸ گیگ همراه اجاره است. تحویل حضوری در ولیعصر یا ارسال با پیک در تهران.',
    city: 'تهران',
    neighborhood: 'ولیعصر، بالاتر از پارک‌وی',
    brand: 'Canon',
    model: 'EOS R6 Mark II',
    priceDaily: 950_000,
    priceWeekly: 5_700_000,
    deposit: 15_000_000,
    images: ['/src/assets/images/product_canon_r6_1797941426788.jpg'],
    artType: 'camera',
    featured: true,
    recommended: true,
    specs: [
      { label: 'کیفیت تصویر', value: '۲۴.۲ مگاپیکسل Full-Frame' },
      { label: 'فیلم‌برداری', value: '4K60p با DPAF' },
      { label: 'لنز همراه', value: 'RF 24-70mm f/2.8 L' },
      { label: 'وضعیت', value: 'در حد نو، شاتر کم' },
    ],
  },
  {
    slug: 'bosch-drill-karaj',
    ownerUid: 'seed:owner-saman',
    categoryId: 'tools',
    title: 'دریل بته‌ای بشه GSB 18V-55 با باتری',
    description:
      'دریل پرقدرت بشه مدل GSB 18V-55 دو باتری ۴.۰ آمپر و شارژر اصلی، مناسب نصب کابینت، کار با چوب و بتن. برای پروژه‌های کوتاه‌مدت منزل یا کارگاه عالی است. کلگیر و مجموعه مته هم موجود است.',
    city: 'کرج',
    neighborhood: 'شهرک قدس، خیابان امام',
    brand: 'Bosch',
    model: 'GSB 18V-55',
    priceDaily: 180_000,
    priceWeekly: 950_000,
    deposit: 3_000_000,
    images: ['/src/assets/images/product_drill_bosch_1797941427723.jpg'],
    artType: 'drill',
    recommended: true,
    specs: [
      { label: 'ولتاژ', value: '۱۸ ولت — باتری لیتیوم' },
      { label: 'گشتاور', value: '۵۵ نیوتن‌متر' },
      { label: 'اقلام', value: '۲ باتری، شارژر، کیف' },
    ],
  },
  {
    slug: 'macbook-pro-16-tehran',
    ownerUid: 'seed:owner-admin',
    categoryId: 'electronics',
    title: 'مک‌بوک پرو ۱۶ اینچ M3 Pro رندر و تدوین',
    description:
      'مک‌بوک پرو ۱۶ اینچ با تراشه M3 Pro، ۱۸ گیگ رم و ۵۱۲ گیگ SSD؛ انتخاب اول تدوینگرها و طراحان برای پروژه‌های فشرده. شارژر مگ‌سیف و کیف محافظ همراه دستگاه است. تحویل و بازگشت در دفتر مرکزی یا با پیک.',
    city: 'تهران',
    neighborhood: 'سهروردی شمالی',
    brand: 'Apple',
    model: 'MacBook Pro 16 M3 Pro',
    priceDaily: 1_400_000,
    priceWeekly: 8_400_000,
    deposit: 40_000_000,
    images: ['/src/assets/images/product_macbook_pro_1797941428217.jpg'],
    artType: 'laptop',
    featured: true,
    specs: [
      { label: 'پردازنده', value: 'Apple M3 Pro 11-core' },
      { label: 'حافظه', value: '۱۸GB RAM / 512GB SSD' },
      { label: 'صفحه', value: '۱۶ اینچ Liquid Retina XDR' },
    ],
  },
  {
    slug: 'mountain-bike-isfahan',
    ownerUid: 'seed:owner-saman',
    categoryId: 'sports',
    title: 'دوچرخه کوهستان حرفه‌ای ۲۹ اینچ',
    description:
      'دوچرخه کوهستان با فریم آلومینیوم و تعلیق جلو ۱۰۰ میلی‌متر، مناسب جاده‌های خاکی و کوهستان اصفهان. صندلی کودک و قفل زنجیر در صورت درخواست اضافه می‌شود. سرویس کامل انجام شده و ترمزها تازه تعویض شده‌اند.',
    city: 'اصفهان',
    neighborhood: 'چهارباغ بالا',
    brand: 'Trek',
    model: 'Marlin 7 29"',
    priceDaily: 350_000,
    priceWeekly: 1_900_000,
    deposit: 5_000_000,
    images: ['/src/assets/images/product_mountain_bike_1797941427837.jpg'],
    artType: 'bike',
    recommended: true,
    specs: [
      { label: 'سایز فریم', value: 'L — مناسب ۱۷۵ تا ۱۸۸ سانتی‌متر' },
      { label: 'سرعت', value: '۲۷ دنده Shimano' },
      { label: 'ترمز', value: 'دیسکی هیدرولیک' },
    ],
  },
  {
    slug: 'villa-kordan-karaj',
    ownerUid: 'seed:owner-saman',
    categoryId: 'real-estate',
    title: 'ویلای استخردار کردان برای آخر هفته',
    description:
      'ویلای دو خوابه با استخر آبگرم، باربیکیو و باغ ۵۰۰ متری در کردان، مناسب اقامت خانوادگی یا جمع‌های کوچک دوستانه. تا ۸ نفر ظرفیت دارد. نظافت روزانه و نگهبانی شبانه انجام می‌شود. ودیعه پس از تحویل سالم بازمی‌گردد.',
    city: 'کرج',
    neighborhood: 'کردان، بالادست',
    brand: '',
    model: '',
    priceDaily: 6_500_000,
    priceWeekly: 38_000_000,
    deposit: 50_000_000,
    images: ['/src/assets/images/product_villa_kordan_1797941427020.jpg'],
    artType: 'villa',
    featured: true,
    specs: [
      { label: 'خواب', value: '۲ خواب با تخت دو نفره' },
      { label: 'امکانات', value: 'استخر آبگرم، باربیکیو، پارکینگ' },
      { label: 'ظرفیت', value: 'حداکثر ۸ نفر' },
    ],
  },
  {
    slug: 'peugeot-207-tehran',
    ownerUid: 'seed:owner-admin',
    categoryId: 'vehicles',
    title: 'پژو ۲۰۷ اتوماتیک اجاره روزانه با راننده',
    description:
      'خودروی پژو ۲۰۷ اتوماتیک مدل ۱۴۰۳، تمیز و بیمه‌دار، برای مسیرهای درون‌شهری و سفرهای کوتاه. امکان اجاره با راننده یا بدون راننده (با گواهینامه معتبر). تحویل در محل شما در سراسر تهران.',
    city: 'تهران',
    neighborhood: 'تجریش',
    brand: 'Peugeot',
    model: '207 Automatic',
    priceDaily: 2_200_000,
    priceWeekly: 13_000_000,
    deposit: 30_000_000,
    images: ['/src/assets/images/hero_rental_lifestyle_1797941426430.jpg'],
    artType: 'vehicle',
    specs: [
      { label: 'سال ساخت', value: '۱۴۰۳' },
      { label: 'گیربکس', value: 'اتوماتیک' },
      { label: 'بیمه', value: 'شخص ثالث و بدنه فعال' },
    ],
  },
];

async function seed() {
  console.log('→ شروع seed دیتابیس لوکال...');

  // 1) دسته‌بندی‌ها
  const insertedCategories = await db
    .insert(categories)
    .values(CATEGORY_ROWS)
    .onConflictDoNothing()
    .returning({ id: categories.id });
  console.log(`  ✓ دسته‌بندی‌ها: ${insertedCategories.length} رکورد جدید`);

  // 2) کاربران نمونه
  const insertedUsers = await db
    .insert(users)
    .values(USER_ROWS)
    .onConflictDoNothing()
    .returning({ id: users.id, uid: users.uid });
  console.log(`  ✓ کاربران: ${insertedUsers.length} رکورد جدید`);

  const allUsers = await db.select({ id: users.id, uid: users.uid }).from(users);
  const uidToId = new Map(allUsers.map((u) => [u.uid, u.id]));

  // 3) آگهی‌ها + مشخصات + نظرات
  let newListings = 0;
  for (const row of LISTING_ROWS) {
    const [existing] = await db
      .select({ id: listings.id })
      .from(listings)
      .where(eq(listings.slug, row.slug))
      .limit(1);
    if (existing) continue;

    const ownerId = uidToId.get(row.ownerUid);
    if (!ownerId) throw new Error(`کاربر نمونه پیدا نشد: ${row.ownerUid}`);

    const [created] = await db
      .insert(listings)
      .values({
        slug: row.slug,
        ownerId,
        categoryId: row.categoryId,
        title: row.title,
        description: row.description,
        city: row.city,
        neighborhood: row.neighborhood,
        brand: row.brand || null,
        model: row.model || null,
        priceDaily: row.priceDaily,
        priceWeekly: row.priceWeekly,
        deposit: row.deposit,
        minDays: 1,
        maxDays: row.categoryId === 'real-estate' ? 14 : 30,
        images: row.images,
        artType: row.artType,
        rules: ['تحویل با کارت ملی و چک یا ودیعه نقدی', 'استفاده خارج از موضوع ممنوع است'],
        requiredDocs: 'کارت ملی هوشمند',
        featured: row.featured ?? false,
        recommended: row.recommended ?? false,
        isNew: false,
        status: 'active',
        paymentStatus: 'paid',
        guaranteeType: 'ودیعه نقدی',
        itemDeclaredValue: Math.round(row.deposit * 2),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      })
      .returning({ id: listings.id });
    newListings++;

    if (row.specs.length > 0) {
      await db.insert(listingSpecs).values(
        row.specs.map((s, i) => ({
          listingId: created.id,
          label: s.label,
          value: s.value,
          sortOrder: i,
        }))
      );
    }
  }
  console.log(`  ✓ آگهی‌ها: ${newListings} رکورد جدید`);

  // 4) نظرات نمونه برای دو آگهی اول
  const seededListings = await db
    .select({ id: listings.id, slug: listings.slug, reviewCount: listings.reviewCount, rating: listings.rating })
    .from(listings);
  const renterId = uidToId.get('seed:renter-negar');
  const adminId = uidToId.get('seed:owner-admin');
  const reviewTargets = seededListings.filter((l) =>
    ['canon-eos-r6-vanak', 'villa-kordan-karaj'].includes(l.slug)
  );
  for (const target of reviewTargets) {
    const [already] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.listingId, target.id))
      .limit(1);
    if (already || !renterId || !adminId) continue;

    const rows =
      target.slug === 'canon-eos-r6-vanak'
        ? [
            {
              authorId: renterId,
              authorName: 'نگار احمدی',
              authorInitials: 'نا',
              rating: 5,
              comment: 'دوربین عالی بود، دقیقاً مثل عکس‌ها. تحویل سریع و برخورد محترمانه، حتماً دوباره اجاره می‌کنم.',
              verifiedRental: true,
              dateLabel: 'آذر ۱۴۰۵',
            },
            {
              authorId: adminId,
              authorName: 'مدیر سایت (نمونه)',
              authorInitials: 'مد',
              rating: 4.5,
              comment: 'اقلام کامل تحویل داده شد و دستگاه بدون هیچ خطایی کار کرد.',
              verifiedRental: true,
              dateLabel: 'آبان ۱۴۰۵',
            },
          ]
        : [
            {
              authorId: renterId,
              authorName: 'نگار احمدی',
              authorInitials: 'نا',
              rating: 5,
              comment: 'ویلای تمیز و آرام بود، استخر عالی. میزبان هم همیشه در دسترس بود.',
              verifiedRental: true,
              dateLabel: 'مهر ۱۴۰۵',
            },
          ];
    await db.insert(reviews).values(rows.map((r) => ({ ...r, listingId: target.id })));
    await db
      .update(listings)
      .set({
        reviewCount: rows.length,
        rating: rows.reduce((a, b) => a + b.rating, 0) / rows.length,
      })
      .where(eq(listings.id, target.id));
  }
  console.log('  ✓ نظرات نمونه ثبت شد');

  // 5) تنظیمات تک‌ردیفی (مالی/محتوایی) + قوانین و راهنماها
  await db.insert(siteSettings).values({ id: 1 }).onConflictDoNothing();
  await db.insert(monetizationSettings).values({ id: 1 }).onConflictDoNothing();
  await seedDefaultCmsContent(); // قوانین و راهنمای اجاره (seed صریح)
  await ensureStarterDiscountCodes(); // کدهای تخفیف آغازین (seed صریح)
  console.log('  ✓ تنظیمات سایت، تعرفه‌ها، قوانین و مقالات آماده شد');

  // 6) یک درخواست اجاره، گفتگو و اعلان نمونه (فقط وقتی جدول‌ها خالی‌اند)
  const canon = seededListings.find((l) => l.slug === 'canon-eos-r6-vanak');
  if (canon && renterId && adminId) {
    const [reqCount] = await db.select().from(rentalRequests).limit(1);
    if (!reqCount) {
      await db.insert(rentalRequests).values({
        listingId: canon.id,
        renterId,
        ownerId: adminId,
        startDateLabel: '۵ دی ۱۴۰۵',
        endDateLabel: '۸ دی ۱۴۰۵',
        days: 3,
        rentalFee: 2_850_000,
        serviceFee: 0,
        deposit: 15_000_000,
        totalEstimated: 17_850_000,
        status: 'تایید شده',
        notes: 'عکاسی عروسی دارم، لطفاً لنز ۲۴-۷۰ حتماً همراه باشد.',
        contractCode: 'EJR-1405-0001',
      });
      await db.insert(notifications).values([
        {
          userId: adminId,
          title: 'درخواست اجاره جدید',
          description: 'نگار احمدی برای «دوربین کانن EOS R6» درخواست ۳ روزه ثبت کرده است.',
          type: 'request',
        },
        {
          userId: renterId,
          title: 'درخواست شما تایید شد',
          description: 'اجاره دوربین کانن از ۵ دی تایید شد؛ هماهنگی تحویل با مالک انجام می‌شود.',
          type: 'request',
        },
      ]);
      console.log('  ✓ درخواست اجاره و اعلان‌های نمونه ثبت شد');
    }

    const [convCount] = await db.select().from(conversations).limit(1);
    if (!convCount) {
      const [conv] = await db
        .insert(conversations)
        .values({ listingId: canon.id, renterId, ownerId: adminId })
        .returning({ id: conversations.id });
      await db.insert(messages).values([
        {
          conversationId: conv.id,
          senderId: renterId,
          text: 'سلام، دوربین برای پنجشنبه تا جمعه موجود است؟',
        },
        {
          conversationId: conv.id,
          senderId: adminId,
          text: 'سلام، بله موجود است. برای تحویل ولیعصر هماهنگ می‌کنیم.',
        },
      ]);
      console.log('  ✓ گفتگوی نمونه ثبت شد');
    }
  }

  // خلاصه نهایی
  const [counts] = await Promise.all([
    (async () => ({
      categories: (await db.select().from(categories)).length,
      users: (await db.select().from(users)).length,
      listings: (await db.select().from(listings)).length,
      reviews: (await db.select().from(reviews)).length,
      requests: (await db.select().from(rentalRequests)).length,
      messages: (await db.select().from(messages)).length,
    }))(),
  ]);
  console.log('\n=== خلاصه دیتابیس ===');
  console.log(counts);
  console.log('✅ Seed با موفقیت انجام شد.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ خطا در اجرای seed:', err);
  process.exit(1);
});
