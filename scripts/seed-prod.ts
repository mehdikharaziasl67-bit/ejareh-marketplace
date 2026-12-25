/**
 * اسکریپت آماده‌سازی اولیه دیتابیس اصلی (Production Seed)
 * ------------------------------------------------------
 * فقط ۱۰ دسته‌بندی، تنظیمات پیش‌فرض درآمدزایی و قوانین/راهنمای پایه را ایجاد می‌کند
 * و هیچ کاربر یا آگهی آزمایشی اضافه نمی‌کند. اجرای مجدد آن کاملاً امن است.
 *
 * اجرا:  npm run db:seed:prod
 */
import dotenv from 'dotenv';
dotenv.config();

import { db } from '../src/db/index.ts';
import { categories, monetizationSettings } from '../src/db/schema.ts';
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

async function run() {
  console.log('🚀 آماده‌سازی پایه دیتابیس اصلی (بدون داده‌های آزمایشی)...');

  for (const cat of CATEGORY_ROWS) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoNothing({ target: categories.id });
  }
  console.log(`  ✅ ${CATEGORY_ROWS.length} دسته‌بندی اصلی بررسی/ایجاد شد.`);

  await db
    .insert(monetizationSettings)
    .values({ id: 1 })
    .onConflictDoNothing({ target: monetizationSettings.id });
  console.log('  ✅ تنظیمات پایه درآمدزایی بررسی/ایجاد شد.');

  await seedDefaultCmsContent();
  await ensureStarterDiscountCodes();
  console.log('  ✅ تنظیمات پایه CMS، قوانین و راهنماها بررسی/ایجاد شد.');

  console.log('🎉 دیتابیس برای فعالیت واقعی (وب‌سایت و اپلیکیشن مشترک) آماده است.');
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ خطا در آماده‌سازی دیتابیس اصلی:', err);
  process.exit(1);
});
