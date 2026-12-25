> **منسوخ شده:** این سند بر پایه‌ی یک طرح حدسی نوشته شده بود. مرجع فعلی [WEBSITE_SCHEMA_FA.md](WEBSITE_SCHEMA_FA.md) است (از `src/db/schema.ts`).

# قرارداد دیتابیس اپلیکیشن «اجاره» — راهنمای تطبیق با سایت

این سند دقیقاً همان «لیست جداول و فیلدهایی» است که **اپلیکیشن موبایل** از سامانه‌ی سایت می‌خواند یا می‌نویسد. هدفش این است که دیتابیس سایت (`ejareh_marketplace`) و اپلیکیشن موبایل **صددرصد هم‌خوان** باشند و هیچ آگهی یا کاربری بین وب‌سایت و اپ گم نشود.

فایل SQL آماده: [`docs/db/schema_app.sql`](schema_app.sql)

---

## ۱) یک نکته‌ی مهم و امنیتی (قبل از هر کاری بخوانید)

اپلیکیشن موبایل **نباید و نمی‌تواند** مستقیماً به PostgreSQL وصل شود.

| روش | درست است؟ | دلیل |
|---|---|---|
| اپ ← `postgresql://ejareh_user:...@localhost:5432` | ❌ **خطر جدی** | اگر رمز دیتابیس داخل APK باشد، هر کسی با استخراج فایل APK به کل دیتابیس شما (شماره‌ی همه‌ی کاربران، کد ملی، رسیدهای پرداخت) دسترسی کامل پیدا می‌کند. کافه‌بازار هم چنین اپی را تایید نمی‌کند. |
| اپ ← `https://api.yourdomain.ir` ← PostgreSQL | ✅ **روش صحیح** | اپ فقط با API صحبت می‌کند؛ دیتابیس در سرور می‌ماند. یکسان بودن داده‌ها از طریق «یکسان بودن جداول + یکسان بودن پاسخ JSON» تضمین می‌شود. |

پس منظور از «جداول یکسان»: **همان دیتابیسی که سایت روی آن کار می‌کند، پشت API قرار بگیرد و API دقیقاً فیلدهایی را برگرداند که اپ انتظار دارد** (لیست پایین). هیچ رمز دیتابیسی داخل اپ قرار نمی‌گیرد.

> در سیستم لوکال، `localhost:5432` فقط روی همان لپ‌تاپ معنا دارد؛ برای تست اپ روی گوشی واقعی باید آدرس لپ‌تاپ در شبکه (`192.168.x.x`) یا دامنه‌ی آنلاین استفاده شود (راهنما: `GUIDE_CAFEBAZAAR_FA.md`، مرحله ۴).

---

## ۲) نقشه‌ی «اندپوینت اپ ← جدول‌های دیتابیس»

| اندپوینت (اپ) | کار | جدول‌های درگیر |
|---|---|---|
| `GET /api/health` | بررسی سلامت سرور | — |
| `GET /api/marketplace` | همه‌ی آگهی‌های قابل نمایش | `listings` + `listing_images` + `listing_unavailable_dates` + `users` (مالک) + `categories` |
| `GET /api/monetization/settings` | تعرفه‌ها و شماره‌کارت | `monetization_settings` |
| `GET /api/promos/active` | کدهای تخفیف فعال | `coupons` |
| `GET /api/cms` | قوانین، راهنماها، تنظیمات سایت | `cms_rules`, `cms_guides`, `site_settings` |
| `POST /api/safety-reports` | گزارش تخلف | `safety_reports` |
| `POST /api/auth/otp/request` | ارسال کد | `otp_codes`, `users` |
| `POST /api/auth/otp/verify` | تایید کد و ورود | `otp_codes`, `users`, `auth_tokens` |
| `POST /api/auth/logout` / `logout-all` | خروج | `auth_tokens` |
| `GET /api/me` | پروفایل کاربر | `users` |
| `PATCH /api/me` | ویرایش پروفایل | `users` |
| `DELETE /api/me` | حذف حساب (الزام کافه‌بازار) | `users` (CASCADE) |
| `POST /api/me/kyc` | احراز هویت | `kyc_submissions`, `users` |
| `GET /api/me/billing` | صورتحساب کاربر | `orders` |
| `GET /api/me/reports` | گزارش‌های کاربر | `safety_reports` |
| `POST /api/listings` | ثبت آگهی (+آپلود عکس) | `listings`, `listing_images`, `orders` |
| `PATCH /api/listings/:id` | ویرایش آگهی | `listings` |
| `DELETE /api/listings/:id` | حذف آگهی | `listings` |
| `POST /api/favorites/toggle` | علاقه‌مندی | `favorites` |
| `GET /api/listings/:id/reviews` | نظرات آگهی | `listing_reviews`, `users` |
| `POST /api/listings/:id/reviews` | ثبت نظر | `listing_reviews` |
| `POST /api/conversations` | شروع گفتگو | `conversations` |
| `GET /api/conversations` | لیست گفتگوها | `conversations`, `messages`, `listings`, `users` |
| `GET/POST /api/conversations/:id/messages` | پیام‌ها | `messages` |
| `GET /api/notifications` | اعلان‌ها | `notifications` |
| `POST /api/notifications/read-all` / `PATCH /api/notifications/:id/read` | خواندن اعلان | `notifications` |
| `GET/POST /api/requests` | درخواست اجاره | `rental_requests` |
| `PATCH /api/requests/:id/status` | تایید/لغو | `rental_requests` |
| `POST /api/requests/:id/handover` / `/return` | پروتکل تحویل و بازگشت | `request_protocols`, `rental_requests` |
| `POST /api/requests/:id/extension` | تمدید | `request_extensions` |
| `POST /api/requests/:id/reminder` | یادآوری | `request_reminders` |
| `POST /api/requests/:id/renter-review` | امتیاز به اجاره‌گیر | `rental_requests` |
| `POST /api/billing/validate-coupon` | اعتبار کد تخفیف | `coupons` |
| `POST /api/orders` | ساخت سفارش | `orders`, `coupons` |
| `POST /api/orders/:id/tracking` | ثبت کد رهگیری کارت‌به‌کارت | `orders` |
| `POST /api/payments/initiate` | درگاه بانکی | `payments`, `orders` |

---

## ۳) فیلدهای هر جدول که اپ می‌خواند (نام‌ها باید یکی باشند)

اپ هم `snake_case` و هم `camelCase` را می‌پذیرد؛ ولی برای اینکه هیچ فیلدی خالی نماند، بهترین حالت این است که API همان نام‌های ستون‌های زیر را (به شکل camelCase) برگرداند.

### `users`
`id` · `phone` · `full_name` · `email` · `city` · `role` · `avatar_url` · `sms_opt_in` · `kyc_status` · `is_verified` · `is_admin` · `is_blacklisted` · `rating` · `rating_count` · `ad_credits` · `completed_rentals`

> `kyc_status` یکی از `none | pending | verified | rejected` باشد. اگر API به‌جای آن آبجکت `kyc: { status }` بدهد، اپ آن را هم می‌خواند.

### `listings` (مهم‌ترین جدول)
`id` · `owner_id` · `category_slug` · `title` · `description` · `brand` · `model` · `condition` · `specs` (JSONB) · `price_daily` · `price_weekly` · `price_monthly` · `price_yearly` · `deposit` · `discount_pct` · `min_days` · `max_days` · `is_long_term` · `city` · `province` · `neighborhood` · `lat` · `lng` · `pickup_available` · `delivery_available` · `delivery_cost` · `cancellation_policy` · `guarantee_type` · `late_fee_multiplier` · `declared_value` · `required_documents` (آرایه) · `status` · `is_pelle` · `is_ladder` · `is_urgent` · `views` · `favorites_count` · `review_count` · `created_at`
+ از جوین‌ها: `owner_name`, `owner_verified`, `owner_rating`, `owner_rating_count`, `images` (آرایه URL), `unavailable_dates` (آرایه تاریخ ISO)

`status` فقط این مقادیر: `pending_payment | pending_review | active | paused | rejected | expired`

### `rental_requests`
`id` · `listing_id` · `renter_id` · `owner_id` · `start_date` · `end_date` · `total_price` · `deposit` · `late_fee_amount` · `status` · `created_at`
+ از جوین‌ها: `listing_title`, `listing_image`, `renter_name`, `owner_name`

`status`: `pending | approved | active | completed | cancelled | rejected`

### `orders`
`id` · `user_id` · `listing_id` · `order_type` · `amount` · `status` · `tracking_ref` · `payer_card_last4` · `payer_name` · `receipt_image_url` · `admin_note` · `created_at`
`status`: `pending_payment | paid | rejected | waived`

### `conversations` / `messages`
- گفتگو: `id` · `listing_id` · `listing_title` · `last_message` · `last_message_at` · `unread_count` + `counterpart_id` / `counterpart_name` (طرف مقابل)
- پیام: `id` · `conversation_id` · `sender_id` · `sender_name` · `text` · `created_at`

### `notifications`
`id` · `title` · `body` · `type` · `read` · `created_at`

### `coupons`
`id` · `code` · `percent` · `amount` · `order_type` · `min_amount` · `max_uses` · `used_count` · `is_active` · `expires_at`

### `monetization_settings`
`fees` (JSONB با کلید اسلاگ دسته + `default`) · `ladder_price` · `pelle_price` · `urgent_price` · `renew_price` · `package_pro_price` · `package_agency_price` · `validity_days` · `auto_approve_verified` · `report_threshold` · `banned_keywords` · `gateway_mode` · `card_number` · `card_owner`

### `cms_rules` / `cms_guides` / `site_settings`
- قوانین: `id` · `title` · `body` · `active`
- راهنماها: `id` · `title` · `summary` · `body`
- تنظیمات سایت (کلید/مقدار): `siteName` · `supportPhone` · `supportEmail` · `commissionRenterPct`

### `safety_reports`
`id` · `listing_id` · `reason` · `note` · `status` · `created_at`

---

## ۴) نحوه‌ی مقایسه با دیتابیس فعلی شما (۳ دستور)

روی ویندوز، در ترمینال VS Code:

```powershell
# ۱) دیدن لیست جدول‌های دیتابیس فعلی
psql "$env:DATABASE_URL" -c "\dt"

# ۲) دیدن ستون‌های یک جدول (مثلاً آگهی‌ها)
psql "$env:DATABASE_URL" -c "\d+ listings"

# ۳) گرفتن فایل کامل ساختار برای مقایسه/ارسال
.\scripts\dump-db-schema.ps1
```

اسکریپت `scripts/dump-db-schema.ps1` ساختار دیتابیس شما را در فایل `db-schema-export.sql` می‌ریزد (فقط ساختار، **بدون داده و بدون رمز**) تا بتوانید با `schema_app.sql` مقایسه کنید یا برای بررسی دقیق‌تر بفرستید.

اگر `psql` روی ویندوز نصب نیست، دو راه دارید:
1. نصب PostgreSQL (همان نسخه‌ای که برای سایت استفاده می‌کنید) و اضافه کردن پوشه‌ی `bin` آن به `PATH`.
2. اجرای این کوئری در pgAdmin یا DBeaver و ارسال خروجی:

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;
```

---

## ۵) نکاتی برای جلوگیری از ناهم‌خوانی داده‌ها

1. **یک دیتابیس، دو کلاینت:** هم وب‌سایت و هم اپ باید از همین `ejareh_marketplace` بخوانند. هیچ دیتابیس جداگانه‌ای برای اپ نسازید.
2. **فقط آگهی‌های `status = 'active'` به اپ بروند:** آگهی‌های `pending_review` و `rejected` و `paused` در اپ نمایش داده نمی‌شوند (فیلتر سمت API).
3. **تاریخ‌ها ISO-8601:** مثل `2026-12-25T10:30:00Z` تا تقویم شمسی اپ درست کار کند.
4. **مبالغ به ریال و عدد صحیح:** اپ خودش سه‌رقمی‌رقم‌جداشده و «تومان» را نمایش می‌دهد؛ عدد اعشاری نفرستید.
5. **`images` همیشه آرایه‌ی رشته‌ای:** اگر خالی است `[]` بفرستید، نه `null`.
6. **شناسه‌ها رشته:** چه `UUID` باشد چه `BIGSERIAL`، در JSON به شکل رشته بفرستید.
7. **رمز دیتابیس فقط در سرور:** در فایل `.env` سرور (که در `.gitignore` است) نگه داشته شود؛ هرگز در مخزن یا داخل اپ.
