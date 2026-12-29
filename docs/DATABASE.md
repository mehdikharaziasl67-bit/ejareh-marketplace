# مستندات دیتابیس پروژه «اجاره»

> **منبع حقیقت اسکیما:** `src/db/schema.ts` — تنها فایلی در پروژه که جدول تعریف می‌کند (`pgTable`).
> موتور: PostgreSQL با Drizzle ORM ‏(`drizzle-orm/node-postgres` + درایور `pg`).
> **۲۵ جدول** در اسکیمای `public`. مهاجرت‌های Drizzle در پوشه `drizzle/` نگهداری می‌شوند و روی دیتابیس تازه با `npm run db:migrate` اعمال می‌شوند؛ `npm run db:push` فقط برای دیتابیس‌های قدیمی موجود (ساخته‌شده پیش از مهاجرت‌ها) به‌عنوان مسیر سازگاری باقی مانده است.

---

## ۱. نقشه فایل‌های مربوط به دیتابیس

| فایل | نقش |
|---|---|
| `src/db/schema.ts` | تعریف هر ۲۵ جدول، ستون‌ها، کلیدهای خارجی، ایندکس‌ها و Relations |
| `src/db/index.ts` | ساخت Pool اتصال و خروجی `db` — اول `DATABASE_URL` (اگر با `postgres://` یا `postgresql://` شروع شود) وگرنه `SQL_*`؛ `dotenv` قبل از ساخت Pool لود می‌شود؛ timezone روی UTC تنظیم است؛ حداکثر ۱۰ کانکشن |
| `src/db/drizzle.config.ts` | کانفیگ drizzle-kit برای `db:push`/`db:migrate`/`db:generate` (schemaFilter روی `public`؛ خروجی مهاجرت‌ها در `drizzle/`؛ برای اتصال از `SQL_ADMIN_USER/SQL_ADMIN_PASSWORD` وگرنه `SQL_USER/SQL_PASSWORD` استفاده می‌کند) |
| `src/db/repository.ts` | ریپوی هسته مارکت‌پلیس (~۲۴۵۵ خط): users، categories، listings، listingSpecs، favorites، rentalRequests، reviews، conversations، messages، notifications، safetyReports، otpCodes، userSessions، renterReviews |
| `src/db/trustAndRevenueRepo.ts` | اعتماد و درآمد (~۲۷۳۰ خط): paymentOrders (ساخت/بررسی/تأیید پرداخت و یادآوری پرداخت معوق)، blacklistEntries، KYC کاربران، monetizationSettings، smsLogs، انقضا و ارتقای آگهی‌ها |
| `src/db/promoAndSmsRepo.ts` | تبلیغات و پیامک: discountCodes، discountRedemptions، smsLogs (+ صف retry)، monetizationSettings |
| `src/db/cmsRepo.ts` | محتوای سایت: siteSettings، siteRules، siteGuides و سید محتوای پیش‌فرض (`seedDefaultCmsContent`) |
| `src/server/rateLimit.ts` | کار با جدول `rate_limit_hits` (SQL خام upsert اتمیک؛ بین همه پروسس‌ها مشترک) |
| `server.ts` | اجرای sweepهای پس‌زمینه (انقضای آگهی، یادآوری پرداخت) روی همین ریپوها |
| `src/server/routes/*.ts` | روت‌های Express لگسی — از ریپوهای بالا استفاده می‌کنند |
| `next-app/app/api/**` | روت‌های Next.js — از همان ریپوها با alias ‏`@shared/db/...` استفاده می‌کنند |
| `scripts/seed.ts` | سید داده آزمایشی (`npm run db:seed`): دسته‌ها، کاربران، آگهی‌ها + مشخصات، درخواست اجاره، نظر، گفتگو و پیام، اعلان + ردیف ۱ تنظیمات سایت و درآمدزایی |
| `scripts/seed-prod.ts` | سید تمیز پروداکشن (`npm run db:seed:prod`): دسته‌ها، تنظیمات درآمدزایی، محتوای پیش‌فرض CMS و کدهای تخفیف آغازین |
| `.env.example` | متغیرهای اتصال: `SQL_HOST`، `SQL_PORT`، `SQL_USER`، `SQL_PASSWORD`، `SQL_DB_NAME`، `SQL_SSL` و `DATABASE_URL` (اختیاری) |

**دستورات:**
```bash
npm run db:migrate      # اعمال مهاجرت‌های ثبت‌شده drizzle/ روی دیتابیس تازه/خالی
npm run db:generate     # ساخت مهاجرت جدید از روی تغییرات schema.ts (بعد از هر تغییر اسکیما)
npm run db:push         # سازگاری قدیمی: همگام‌سازی مستقیم schema.ts (فقط دیتابیس موجود قدیمی)
npm run db:seed         # داده آزمایشی
npm run db:seed:prod    # داده تمیز پروداکشن
```

> ⚠️ `db:migrate` روی دیتابیس خالی اجرا می‌شود. دیتابیس‌های موجودی که قبلاً با `db:push` ساخته شده‌اند مهاجرت ثبت‌شده ندارند؛ روی آن‌ها یا `db:push` را ادامه دهید یا یک دیتابیس تازه بسازید و با `db:migrate` مهاجرت کنید (اول در pgAdmin بکاپ بگیرید و روی دیتابیس تستی مثل `ejareh_test` امتحان کنید).

**قراردادهای کلی ستون‌ها:**
- مبالغ (اجاره، ودیعه، کارمزدها، سفارش‌ها) از نوع `bigint` با `{ mode: 'number' }` هستند و واحدشان **تومان** است.
- کلید اصلی بیشتر جدول‌ها `serial` (عدد خودافزاینده) است؛ استثناها: `categories.id` (اسلاگ متنی)، `rate_limit_hits.key` (متنی)، `site_settings.id` و `monetization_settings.id` (integer ساده، قرارداداً ردیف تکی با `id = 1`).
- `created_at`/`updated_at` از نوع `timestamp` (بدون timezone؛ روی Pool مقدار UTC ست شده) و اکثراً `defaultNow().notNull()` هستند.
- مقادیر enum در این پروژه **enum دیتابیسی نیستند**؛ ستون `text` با پیش‌فرض و مقادیر مجاز که فقط در کامنت کد مستند شده‌اند (مثل `role: 'renter' | 'owner'`).
- در چند ریپو (`repository.ts`، `trustAndRevenueRepo.ts`، `promoAndSmsRepo.ts`، `rateLimit.ts`) برای عملیات اتمیک از SQL خام (`sql\`...\``) هم استفاده شده است.

---

## ۲. کاربران و دسته‌بندی‌ها

### `users` — کاربران
کلید اصلی: `id` ‏(serial) · یونیک: `uid`، ایندکس یونیک روی `phone` ‏(در Postgres چند `NULL` مجاز است)

| ستون | نوع | قید / پیش‌فرض / توضیح |
|---|---|---|
| `id` | serial | PK |
| `uid` | text | NOT NULL, UNIQUE — آیدی Firebase یا `phone:<number>` یا اسلاگ سید |
| `email` | text | NOT NULL |
| `phone` | text | nullable، ایندکس یونیک `users_phone_idx` |
| `full_name` | text | NOT NULL |
| `avatar_initials` | text | NOT NULL، پیش‌فرض `کا` |
| `avatar_bg` | text | NOT NULL، پیش‌فرض `bg-teal-700` |
| `city` | text | NOT NULL، پیش‌فرض `تهران` |
| `role` | text | NOT NULL، پیش‌فرض `renter` — مقادیر: `renter` \| `owner` |
| `verified` | boolean | NOT NULL، پیش‌فرض `false` |
| `verification_note` | text | nullable |
| `response_time` | text | NOT NULL، پیش‌فرض `کمتر از ۱ ساعت` |
| `member_since` | text | NOT NULL، پیش‌فرض `دی ۱۴۰۵` (برچسب نمایشی) |
| `completed_rentals` | integer | NOT NULL، پیش‌فرض `0` |
| `national_code` | text | nullable — کد ملی (KYC) |
| `bank_card_last4` | text | nullable — ۴ رقم آخر کارت |
| `kyc_status` | text | NOT NULL، پیش‌فرض `unverified` — `unverified` \| `pending` \| `verified` \| `rejected` |
| `is_blacklisted` | boolean | NOT NULL، پیش‌فرض `false` |
| `blacklist_reason` | text | nullable |
| `deleted_at` | timestamp | nullable — زمان حذف نرم حساب توسط خود کاربر (`DELETE /api/me`) |
| `renter_rating` | real | NOT NULL، پیش‌فرض `5` |
| `renter_review_count` | integer | NOT NULL، پیش‌فرض `0` |
| `is_admin` | boolean | NOT NULL، پیش‌فرض `false` — دسترسی پنل مدیریت |
| `monetization_plan` | text | NOT NULL، پیش‌فرض `free` — `free` \| `pro` \| `agency` |
| `plan_expires_at` | timestamp | nullable |
| `ad_credit_balance` | integer | NOT NULL، پیش‌فرض `0` — موجودی اعتبار آگهی |
| `sms_opt_in` | boolean | NOT NULL، پیش‌فرض `true` |
| `created_at` / `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `categories` — دسته‌بندی‌ها
کلید اصلی: `id` از نوع text (اسلاگ) — مقادیر: `real-estate` (املاک)، `vehicles` (خودرو)، `electronics` (الکترونیک)، `cameras` (دوربین)، `tools` (ابزار)، `home-appliances` (خانگی)، `sports` (ورزشی)، `events` (مراسم)، `office` (اداری)، `other` (سایر)

| ستون | نوع | قید / پیش‌فرض |
|---|---|---|
| `id` | text | PK (اسلاگ) |
| `name` | text | NOT NULL |
| `short_name` | text | NOT NULL |
| `icon_name` | text | NOT NULL، پیش‌فرض `Package` |
| `sort_order` | integer | NOT NULL، پیش‌فرض `0` |

---

## ۳. آگهی‌ها

### `listings` — آگهی‌ها
کلید اصلی: `id` ‏(serial) · یونیک: `slug` · ایندکس‌ها: `(status, expires_at)`، `(owner_id)`، `(status, category_id)`

| ستون | نوع | قید / پیش‌فرض / توضیح |
|---|---|---|
| `id` | serial | PK |
| `slug` | text | NOT NULL, UNIQUE |
| `owner_id` | integer | NOT NULL، FK → `users.id` با `ON DELETE CASCADE` |
| `category_id` | text | NOT NULL، FK → `categories.id` |
| `title` / `description` | text | NOT NULL |
| `city` / `neighborhood` | text | NOT NULL |
| `latitude` / `longitude` | real | nullable |
| `brand` / `model` | text | nullable |
| `condition` | text | NOT NULL، پیش‌فرض `در حد نو` |
| `price_daily` | bigint | NOT NULL — اجاره روزانه (تومان) |
| `price_weekly` / `price_monthly` | bigint | nullable |
| `deposit` | bigint | NOT NULL، پیش‌فرض `0` — ودیعه |
| `min_days` / `max_days` | integer | NOT NULL، پیش‌فرض `1` / `30` |
| `delivery_available` | boolean | NOT NULL، پیش‌فرض `false` |
| `pickup_available` | boolean | NOT NULL، پیش‌فرض `true` |
| `images` | jsonb `string[]` | NOT NULL، پیش‌فرض `[]` |
| `has_video` | boolean | NOT NULL، پیش‌فرض `false` |
| `art_type` | text | NOT NULL، پیش‌فرض `camera` |
| `rules` | jsonb `string[]` | NOT NULL، پیش‌فرض `[]` |
| `required_docs` | text | NOT NULL، پیش‌فرض `کارت ملی هوشمند` |
| `cancellation_policy` | text | NOT NULL، پیش‌فرض `لغو رایگان تا ۲۴ ساعت قبل از تحویل` |
| `rating` | real | NOT NULL، پیش‌فرض `5` |
| `review_count` | integer | NOT NULL، پیش‌فرض `0` |
| `featured` / `recommended` | boolean | NOT NULL، پیش‌فرض `false` |
| `is_new` | boolean | NOT NULL، پیش‌فرض `true` |
| `status` | text | NOT NULL، پیش‌فرض `active` — `active` \| `draft` \| `paused` \| `pending_payment` \| `pending_review` \| `rejected` \| `expired` |
| `unavailable_days` | jsonb `number[]` | NOT NULL، پیش‌فرض `[]` |
| `guarantee_type` | text | NOT NULL، پیش‌فرض `ودیعه نقدی` |
| `late_fee_multiplier` | real | NOT NULL، پیش‌فرض `1.5` |
| `item_declared_value` | bigint | NOT NULL، پیش‌فرض `0` — ارزش اعلامی کالا |
| `is_urgent` | boolean | NOT NULL، پیش‌فرض `false` (نشان فوری) |
| `urgent_until` | timestamp | nullable |
| `laddered_at` | timestamp | nullable — آخرین نردبان (ارتقا) |
| `ladder_count` | integer | NOT NULL، پیش‌فرض `0` |
| `pelle_until` | timestamp | nullable — انقضای نردبان ویژه (پله) |
| `expiry_reminder_sent_at` | timestamp | nullable |
| `expires_at` | timestamp | nullable — تاریخ انقضای آگهی |
| `listing_fee_amount` | bigint | NOT NULL، پیش‌فرض `0` — هزینه ثبت پرداخت‌شده/لازم |
| `payment_status` | text | NOT NULL، پیش‌فرض `paid` — `paid` \| `pending_payment` \| `waived` |
| `rejection_reason` | text | nullable — دلیل رد توسط ادمین |
| `reviewed_at` | timestamp | nullable |
| `reviewed_by_user_id` | integer | nullable، FK → `users.id` با `ON DELETE SET NULL` |
| `created_at` / `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `listing_specs` — مشخصات فنی آگهی (ردیف‌های کلید/مقدار)
کلید اصلی: `id` · ایندکس روی `listing_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `listing_id` | integer | NOT NULL، FK → `listings.id` ‏CASCADE |
| `label` | text | NOT NULL — نام مشخصه |
| `value` | text | NOT NULL — مقدار مشخصه |
| `sort_order` | integer | NOT NULL، پیش‌فرض `0` |

### `reviews` — نظرهای روی آگهی
کلید اصلی: `id` · ایندکس: `listing_id`، `author_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `listing_id` | integer | NOT NULL، FK → `listings.id` ‏CASCADE |
| `author_id` | integer | nullable، FK → `users.id` با SET NULL |
| `author_name` | text | NOT NULL |
| `author_initials` | text | NOT NULL، پیش‌فرض `کا` |
| `rating` | real | NOT NULL |
| `comment` | text | NOT NULL |
| `verified_rental` | boolean | NOT NULL، پیش‌فرض `false` |
| `date_label` | text | NOT NULL (برچسب نمایشی تاریخ) |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

---

## ۴. درخواست اجاره و قرارداد دیجیتال

### `rental_requests` — درخواست‌های اجاره (قرارداد، تحویل و بازگردانی)
کلید اصلی: `id` · ایندکس‌ها: `listing_id`، `renter_id`، `owner_id`، `(status, created_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `listing_id` | integer | NOT NULL، FK → `listings.id` ‏CASCADE |
| `renter_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE (اجاره‌گیرنده) |
| `owner_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE (مالک) |
| `start_date_label` / `end_date_label` | text | NOT NULL |
| `days` | integer | NOT NULL |
| `rental_fee` | bigint | NOT NULL — اجاره‌بهای کل |
| `service_fee` | bigint | NOT NULL، پیش‌فرض `0` |
| `deposit` | bigint | NOT NULL، پیش‌فرض `0` |
| `total_estimated` | bigint | NOT NULL — مجموع برآوردی |
| `status` | text | NOT NULL، پیش‌فرض `در انتظار تایید` |
| `notes` | text | nullable |
| `contract_code` | text | nullable — کد قرارداد دیجیتال |
| `guarantee_note` | text | nullable |
| `late_fee_per_day` | bigint | NOT NULL، پیش‌فرض `0` — جریمه دیرکرد روزانه |
| `handover_photos` | jsonb `string[]` | NOT NULL، پیش‌فرض `[]` — عکس‌های تحویل |
| `handover_note` | text | nullable |
| `handover_confirmed_by_owner` / `handover_confirmed_by_renter` | boolean | NOT NULL، پیش‌فرض `false` |
| `handover_confirmed_at` | timestamp | nullable |
| `return_photos` | jsonb `string[]` | NOT NULL، پیش‌فرض `[]` — عکس‌های بازگردانی |
| `return_note` | text | nullable |
| `return_confirmed_by_owner` / `return_confirmed_by_renter` | boolean | NOT NULL، پیش‌فرض `false` |
| `return_confirmed_at` | timestamp | nullable |
| `extension_requested_days` | integer | nullable — تمدید درخواستی |
| `extension_status` | text | NOT NULL، پیش‌فرض `none` — `none` \| `pending` \| `approved` \| `rejected` |
| `reminder_sent` | boolean | NOT NULL، پیش‌فرض `false` |
| `created_at` / `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `renter_reviews` — امتیازدهی مالک به اجاره‌گیرنده (لایه ۵ اعتماد)
کلید اصلی: `id` · یونیک روی `request_id` (هر درخواست حداکثر یک نظر) · ایندکس: `renter_id`، `owner_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `request_id` | integer | NOT NULL + UNIQUE، FK → `rental_requests.id` ‏CASCADE |
| `renter_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `owner_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `rating` | real | NOT NULL |
| `on_time_return` | boolean | NOT NULL، پیش‌فرض `true` (بازگردانی سر وقت) |
| `item_condition_ok` | boolean | NOT NULL، پیش‌فرض `true` (سلامت کالا هنگام برگشت) |
| `comment` | text | NOT NULL، پیش‌فرض `''` |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

---

## ۵. علاقه‌مندی‌ها، گفتگو و اعلان‌ها

### `favorites` — نشان‌شده‌ها
کلید اصلی: `id` · یونیک مرکب `(user_id, listing_id)` · ایندکس روی `listing_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `user_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `listing_id` | integer | NOT NULL، FK → `listings.id` ‏CASCADE |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `conversations` — گفتگوها
کلید اصلی: `id` · یونیک مرکب `(listing_id, renter_id, owner_id)` · ایندکس: `renter_id`، `owner_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `listing_id` | integer | NOT NULL، FK → `listings.id` ‏CASCADE |
| `renter_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `owner_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `last_message_at` | timestamp | NOT NULL، پیش‌فرض now |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `messages` — پیام‌های گفتگو
کلید اصلی: `id` · ایندکس‌ها: `(conversation_id, created_at)`، `(conversation_id, read_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `conversation_id` | integer | NOT NULL، FK → `conversations.id` ‏CASCADE |
| `sender_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `text` | text | nullable (پیام متنی یا تصویری) |
| `image_url` | text | nullable |
| `is_rental_shortcut` | boolean | NOT NULL، پیش‌فرض `false` |
| `read_at` | timestamp | nullable — `NULL` یعنی گیرنده هنوز ندیده (خوانده‌نشده واقعی) |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `notifications` — اعلان‌های درون‌برنامه‌ای
کلید اصلی: `id` · ایندکس‌ها: `(user_id, read)`، `(user_id, created_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `user_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `title` | text | NOT NULL |
| `description` | text | NOT NULL — برای یادآوری پرداخت شامل `کد سفارش: <ORDER_CODE>` است |
| `type` | text | NOT NULL، پیش‌فرض `system` — `request` \| `message` \| `system` \| `safety` \| `payment` |
| `read` | boolean | NOT NULL، پیش‌فرض `false` |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

---

## ۶. اعتماد، امنیت و احراز هویت

### `safety_reports` — گزارش‌های تخلف/اختلاف
کلید اصلی: `id` · ایندکس: `(status, created_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `reporter_id` | integer | nullable، FK → `users.id` با SET NULL |
| `report_type` | text | NOT NULL — `listing` \| `user` \| `dispute` |
| `target_ref` | text | nullable |
| `description` | text | NOT NULL |
| `status` | text | NOT NULL، پیش‌فرض `open` — `open` \| `reviewing` \| `resolved` |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `blacklist_entries` — لیست سیاه (کلاهبرداری/عدم بازگردانی)
کلید اصلی: `id` · ایندکس: `phone`، `national_code`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `phone` | text | nullable |
| `national_code` | text | nullable |
| `reason` | text | NOT NULL |
| `added_by_user_id` | integer | nullable، FK → `users.id` با SET NULL |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `otp_codes` — کدهای تأیید پیامکی
کلید اصلی: `id` · ایندکس: `(phone, consumed, expires_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `phone` | text | NOT NULL |
| `code_hash` | text | NOT NULL (هش کد، نه خود کد) |
| `expires_at` | timestamp | NOT NULL |
| `attempts` | integer | NOT NULL، پیش‌فرض `0` |
| `consumed` | boolean | NOT NULL، پیش‌فرض `false` |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `user_sessions` — نشست‌های ورود (توکن)
کلید اصلی: `id` · یونیک روی `token_hash` · ایندکس: `(user_id, expires_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `user_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `token_hash` | text | NOT NULL + UNIQUE (هش توکن نشست) |
| `user_agent` | text | nullable |
| `expires_at` | timestamp | NOT NULL |
| `last_seen_at` | timestamp | NOT NULL، پیش‌فرض now |
| `revoked_at` | timestamp | nullable (ابطال دستی/خروج از همه دستگاه‌ها) |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `rate_limit_hits` — محدودکننده نرخ (مشترک بین پروسس‌ها)
کلید اصلی: `key` (متنی، ترکیبی از محدودکننده + IP) · ایندکس روی `reset_at`

| ستون | نوع | توضیح |
|---|---|---|
| `key` | text | PK |
| `count` | integer | NOT NULL، پیش‌فرض `0` |
| `reset_at` | timestamptz | NOT NULL — انتهای پنجره ثابت `[reset_at - window, reset_at)`؛ تنها ستون `withTimezone: true` پروژه |

---

## ۷. پرداخت و درآمدزایی

### `monetization_settings` — تنظیمات درآمدزایی (تک‌ردیف، `id = 1`)
کلید اصلی: `id` از نوع integer (نه serial) — توسط پنل ادمین ویرایش می‌شود

| ستون | نوع | پیش‌فرض |
|---|---|---|
| `id` | integer | PK |
| `item_listing_fee` | bigint | `35000` — هزینه ثبت آگهی کالا |
| `short_stay_listing_fee` | bigint | `90000` — هزینه ثبت اقامت کوتاه‌مدت |
| `long_term_listing_fee` | bigint | `120000` — هزینه ثبت اجاره بلندمدت |
| `ladder_fee` | bigint | `25000` — نردبان |
| `pelle_fee` | bigint | `65000` — پلِه (نردبان ویژه) |
| `pelle_days` | integer | `3` |
| `urgent_fee` | bigint | `45000` — نشان فوری |
| `renew_fee` | bigint | `30000` — تمدید آگهی |
| `pro_package_price` | bigint | `290000` — بسته حرفه‌ای |
| `agency_package_price` | bigint | `690000` — بسته آژانس |
| `listing_validity_days` | integer | `30` — اعتبار آگهی (روز) |
| `reminder_days_before_expiry` | integer | `3` |
| `sms_notifications_enabled` | boolean | `false` |
| `welcome_credit_amount` | integer | `0` — اعتبار خوش‌آمد ثبت‌نام |
| `first_listing_free` | boolean | `false` — اولین آگهی رایگان |
| `require_payment_before_publish` | boolean | `true` — پرداخت قبل از انتشار الزامی |
| `require_admin_approval` | boolean | `true` — تأیید ادمین قبل از انتشار |
| `auto_approve_verified_users` | boolean | `false` |
| `auto_pause_report_threshold` | integer | `3` — توقف خودکار آگهی پس از این تعداد گزارش |
| `banned_keywords` | text | `''` — کلمات ممنوعه (جدانگارشده با کاما) |
| `gateway_mode` | text | `manual` — `manual` \| `zarinpal` \| `zibal` |
| `manual_card_number` | text | `''` — شماره کارت پرداخت دستی (کارت‌به‌کارت) |
| `manual_account_owner` | text | `''` |
| `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `payment_orders` — سفارش‌های پرداخت (دفتر درآمد)
کلید اصلی: `id` · یونیک: `order_code` · ایندکس‌ها: `(user_id, created_at)`، `(status, created_at)`، `listing_id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `order_code` | text | NOT NULL + UNIQUE — کد سفارش (در اعلان یادآوری پرداخت هم استفاده می‌شود) |
| `user_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `listing_id` | integer | nullable، FK → `listings.id` با SET NULL |
| `order_type` | text | NOT NULL — `listing_fee` \| `ladder` \| `pelle` \| `urgent` \| `renew` \| `package_pro` \| `package_agency` |
| `amount` | bigint | NOT NULL — مبلغ سفارش (تومان) |
| `discount_amount` | bigint | NOT NULL، پیش‌فرض `0` |
| `coupon_code` | text | nullable |
| `status` | text | NOT NULL، پیش‌فرض `pending` — `pending` \| `awaiting_review` \| `paid` \| `rejected` \| `waived` |
| `payment_method` | text | NOT NULL، پیش‌فرض `manual_card` — `manual_card` \| `free_quota` \| `gateway_pending` \| `admin_waived` |
| `tracking_ref` | text | nullable — کد رهگیری/پیگیری واریز |
| `payer_card_last4` | text | nullable |
| `payer_name` | text | nullable |
| `receipt_image_url` | text | nullable — تصویر رسید |
| `tracking_attempts` | integer | NOT NULL، پیش‌فرض `0` |
| `admin_note` | text | nullable |
| `paid_at` | timestamp | nullable |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

> یادآوری پرداخت معوق: سفارش‌های با وضعیت `pending` یا `rejected` و مبلغ بزرگ‌تر از صفر، حداکثر ۵ مرتبه و هر ۲۴ ساعت یک اعلان با `type = 'payment'` دریافت می‌کنند (منطق در `src/lib/paymentReminderPolicy.ts` و `sendUnpaidPaymentReminders` در `trustAndRevenueRepo.ts`).

### `discount_codes` — کدهای تخفیف و کمپین‌ها
کلید اصلی: `id` · یونیک روی `code`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `code` | text | NOT NULL + UNIQUE |
| `title` / `description` | text | NOT NULL / پیش‌فرض `''` |
| `discount_type` | text | NOT NULL، پیش‌فرض `percent` — `percent` \| `fixed` |
| `discount_value` | bigint | NOT NULL |
| `max_discount_amount` | bigint | nullable — سقف تخفیف |
| `min_order_amount` | bigint | NOT NULL، پیش‌فرض `0` |
| `applies_to` | text | NOT NULL، پیش‌فرض `all` — `all` \| `listing_fee` \| `ladder` \| `pelle` \| `urgent` \| `renew` \| `package_pro` \| `package_agency` |
| `usage_limit` | integer | nullable (نامحدود) |
| `used_count` | integer | NOT NULL، پیش‌فرض `0` |
| `per_user_limit` | integer | NOT NULL، پیش‌فرض `1` — حداکثر استفاده هر کاربر |
| `expires_at` | timestamp | nullable |
| `is_active` | boolean | NOT NULL، پیش‌فرض `true` |
| `is_public_promo` | boolean | NOT NULL، پیش‌فرض `true` |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `discount_redemptions` — سوابق استفاده از کد تخفیف
کلید اصلی: `id` · ایندکس: `(discount_code_id, user_id)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `discount_code_id` | integer | NOT NULL، FK → `discount_codes.id` ‏CASCADE |
| `user_id` | integer | NOT NULL، FK → `users.id` ‏CASCADE |
| `order_id` | integer | nullable، FK → `payment_orders.id` با SET NULL |
| `discount_amount` | bigint | NOT NULL — مبلغ تخفیف اعمال‌شده |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

### `sms_logs` — لاگ و صف ارسال پیامک (ملی‌پیامک)
کلید اصلی: `id` · ایندکس‌ها: `created_at`، `(user_id, created_at)`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `user_id` | integer | nullable، FK → `users.id` با SET NULL |
| `listing_id` | integer | nullable، FK → `listings.id` با SET NULL |
| `phone` | text | NOT NULL |
| `event_type` | text | NOT NULL — `listing_created` \| `listing_approved` \| `listing_rejected` \| `renew_reminder` \| `listing_expired` \| `promotion_applied` \| `manual_admin` |
| `message` | text | NOT NULL |
| `status` | text | NOT NULL، پیش‌فرض `queued_not_configured` — `pending` \| `processing` \| `sent` \| `failed` \| `queued_not_configured` |
| `provider_detail` | text | nullable |
| `pattern_text` | text | nullable — بدنه دقیق پترن برای retry |
| `body_env` | text | nullable — پارامترهای بدنه ارسال |
| `attempts` | integer | NOT NULL، پیش‌فرض `0` |
| `next_attempt_at` | timestamp | nullable — زمان تلاش بعدی (صف retry با backoff) |
| `created_at` | timestamp | NOT NULL، پیش‌فرض now |

---

## ۸. محتوای سایت (CMS)

### `site_settings` — تنظیمات عمومی سایت (تک‌ردیف، `id = 1`)
کلید اصلی: `id` از نوع integer

| ستون | نوع | پیش‌فرض / توضیح |
|---|---|---|
| `id` | integer | PK |
| `hero_title` | text | «هر چیزی که نیاز داری، لازم نیست بخری؛ اجاره کن!» |
| `hero_subtitle` | text | متن زیرعنوان هیرو |
| `announcement_text` | text | پیش‌فرض `''` — متن بنر اطلاع‌رسانی |
| `announcement_enabled` | boolean | `false` |
| `support_email` | text | `mehdi.kharazi.asl67@gmail.com` |
| `support_phone` | text | `''` |
| `support_hours` | text | «شنبه تا پنج‌شنبه، ساعت ۹ تا ۲۰» |
| `footer_about` | text | متن «درباره ما» فوتر |
| `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `site_rules` — قوانین صفحات قوانین/حریم خصوصی/اعتماد
کلید اصلی: `id`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `section` | text | NOT NULL، پیش‌فرض `terms` — `terms` \| `privacy` \| `safety` |
| `title` | text | NOT NULL |
| `body` | text | NOT NULL |
| `sort_order` | integer | NOT NULL، پیش‌فرض `0` |
| `is_active` | boolean | NOT NULL، پیش‌فرض `true` |
| `created_at` / `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

### `site_guides` — راهنماها و مقالات
کلید اصلی: `id` · یونیک روی `slug`

| ستون | نوع | توضیح |
|---|---|---|
| `id` | serial | PK |
| `slug` | text | NOT NULL + UNIQUE |
| `title` | text | NOT NULL |
| `category_label` | text | NOT NULL، پیش‌فرض `راهنمای اجاره` |
| `read_time` | text | NOT NULL، پیش‌فرض `۳ دقیقه مطالعه` |
| `summary` | text | NOT NULL |
| `search_category_id` | text | nullable — اتصال راهنما به دسته جستجو |
| `sections` | jsonb | NOT NULL، پیش‌فرض `[]` — آرایه `{ heading, paragraphs[], bullets?[] }` |
| `published` | boolean | NOT NULL، پیش‌فرض `true` |
| `created_at` / `updated_at` | timestamp | NOT NULL، پیش‌فرض now |

---

## ۹. روابط (Relations در انتهای `schema.ts`)

در Drizzle فقط برای تایپ‌سیفتی کوئری‌ها تعریف شده‌اند (FKهای واقعی در خود جدول‌ها هستند):

- `usersRelations`: ‏`listings`، ‏`favorites`، ‏`notifications` (یک کاربر ← چندتا)
- `listingsRelations`: ‏`owner` (→ users)، ‏`category` (→ categories)، ‏`specs`، ‏`reviews`، ‏`rentalRequests`
- `listingSpecsRelations` / `reviewsRelations`: ‏`listing` (→ listings)
- `conversationsRelations`: ‏`listing`، ‏`messages`
- `messagesRelations`: ‏`conversation` (→ conversations)
