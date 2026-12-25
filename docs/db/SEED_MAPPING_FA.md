# نگاشت جداول سایت (از روی seed.ts) به اپ موبایل

این سند بر اساس فایل `scripts/seed.ts` پروژه وب ساخته شده (ORM: Drizzle، فایل schema در `src/db/schema.ts`).

> **وضعیت:** این نام‌ها منطقی (camelCase در کد TypeScript) هستند. نام ستون‌های واقعی PostgreSQL
> به تعریف `src/db/schema.ts` بستگی دارد (مثلاً `text('price_daily')` یا `integer('priceDaily')`).
> تا آن فایل بررسی نشود، هیچ `ALTER TABLE` ای اجرا نکنید.

## جداول تأییدشده از seed

| جدول (کد) | فیلدهای منطقی | یادداشت |
|---|---|---|
| `categories` | `id` (متنی مثل `vehicles`), `name`, `shortName`, `iconName`, `sortOrder` | کلید دسته متنی است، نه UUID |
| `users` | `uid` (کلید منطقی مثل `seed:owner-saman`)، `email`, `phone`, `fullName`, `avatarInitials`, `city`, `role`, `verified`, `isAdmin`, `kycStatus`, `completedRentals`, `memberSince` | `memberSince` متن فارسی است (مثل «مهر ۱۴۰۴») |
| `listings` | `slug`, `ownerId`, `categoryId`, `title`, `description`, `city`, `neighborhood`, `brand`, `model`, `priceDaily`, `priceWeekly`, `deposit`, `minDays`, `maxDays`, `images` (آرایه), `artType`, `featured`, `recommended`, `isNew`, `status`, `paymentStatus`, `guaranteeType`, `itemDeclaredValue`, `expiresAt`, `rules` (آرایه), `requiredDocs` (متن), `reviewCount`, `rating` | `status` مقدار `active` دارد |
| `listing_specs` | `listingId`, `label`, `value`, `sortOrder` | جدول جدا (در پیش‌نویس قبلی من به‌صورت JSONB بود — اشتباه) |
| `reviews` | `listingId`, `authorId`, `authorName`, `authorInitials`, `rating`, `comment`, `verifiedRental`, `dateLabel` | نام جدول `reviews` است، نه `listing_reviews` |
| `rental_requests` | `listingId`, `renterId`, `ownerId`, `startDateLabel`, `endDateLabel`, `days`, `rentalFee`, `serviceFee`, `deposit`, `totalEstimated`, `status`, `notes`, `contractCode` | تاریخ‌ها **متن جلالی** هستند، نه DATE |
| `conversations` | `listingId`, `renterId`, `ownerId` | |
| `messages` | `conversationId`, `senderId`, `text` | |
| `notifications` | `userId`, `title`, `description`, `type` | |
| `site_settings` | `id` (تک‌ردیفی) | |
| `monetization_settings` | `id` (تک‌ردیفی) | |
| CMS (`cmsRepo`) | قوانین و راهنماها | نام جدول از کد repo گرفته نشده |
| کدهای تخفیف (`promoAndSmsRepo`) | کدهای تخفیف آغازین | نام جدول از کد repo گرفته نشده |

## ناسازگاری‌های مهم با اپ و پیش‌نویس `schema_app.sql`

1. **وضعیت درخواست اجاره:** در seed مقدار `status` فارسی است (`'تایید شده'`). اپ انتظار `approved` دارد.
   باید از وبسایت پرسید که در API چه مقداری ذخیره و برگردانده می‌شود. اگر فارسی است، اپ باید هر دو را بپذیرد.
2. **تاریخ اجاره:** سایت `startDateLabel` / `endDateLabel` (متن جلالی) ذخیره می‌کند؛ پیش‌نویس من `start_date DATE` داشت. اپ باید متن را نمایش دهد.
3. **دسته آگهی:** سایت `categoryId` (کلید متنی) دارد؛ پیش‌نویس من `category_slug` داشت.
4. **مشخصات آگهی:** سایت جدول `listing_specs` دارد؛ پیش‌نویس من JSONB داشت.
5. **نظرات:** جدول سایت `reviews` است؛ پیش‌نویس من `listing_reviews` بود.
6. **تصاویر:** سایت `images` آرایه‌ای روی خود آگهی دارد؛ پیش‌نویس من جدول `listing_images` داشت.
7. **فیلدهای جدید در سایت:** `artType`, `itemDeclaredValue`, `expiresAt`, `paymentStatus`, `guaranteeType`, `rules`, `requiredDocs`, `isNew`, `featured`, `recommended`, `rating`, `serviceFee`, `totalEstimated`, `contractCode`, `dateLabel`, `verifiedRental`, `completedRentals`, `memberSince`, `isAdmin`.

## قدم بعد

فایل `src/db/schema.ts` از ریپوی وب (`ejareh1` یا `D:\Projects\ejareh`) را ارسال کنید.
با آن فایل، نام ستون‌های واقعی را تأیید می‌کنیم، `schema_app.sql` را بازنویسی می‌کنیم و مدل‌های Dart را بر اساس آن تنظیم می‌کنیم.
