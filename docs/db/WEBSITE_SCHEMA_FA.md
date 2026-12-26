# نقشه‌ی دیتابیس سایت ← اپ موبایل

> **به‌روزرسانی:** هر ۸ تصمیم باز انتهای این سند با کد واقعی سرور در شاخه `arena/ejareh-site`
> تأیید شد و در [`SITE_PARITY_AUDIT_FA.md`](SITE_PARITY_AUDIT_FA.md) (ماتریس کامل اندپوینت‌ها و نقشه راه P0 تا P2) جمع‌بندی شده است.

منبع حقیقت: `src/db/schema.ts` از ریپوی وب (Drizzle ORM + PostgreSQL).
نام ستون‌ها در DB دقیقاً همان است که داخل `text('...')` یا `integer('...')` نوشته شده. اپ هیچ‌وقت مستقیم به DB وصل نمی‌شود؛ فقط JSON را از API سایت می‌خواند و می‌فرستد.

> این فایل جایگزین `schema_app.sql` قبلی (حدسی) است. آن فایل حذف شده است.

## جدول‌ها و نقش آن‌ها در اپ (۲۳ جدول)

| جدول DB | اپ از آن استفاده می‌کند؟ | یادداشت |
|---|---|---|
| `users` | بله | `uid`, `full_name`, `kyc_status`, `sms_opt_in`, `completed_rentals`, `city`, `is_admin` (اپ نادیده می‌گیرد) |
| `otp_codes` | بله (غیرمستقیم) | ورود با OTP از طریق API |
| `user_sessions` | بله (غیرمستقیم) | `token_hash` در DB؛ اپ توکن خام را می‌گیرد |
| `categories` | بله | `id` کلید متنی (`cameras`) است؛ اپ فهرست را از سرور بگیرد |
| `listings` | بله | مهم‌ترین جدول؛ جزئیات در بخش بعد |
| `listing_specs` | بله | `label`, `value`, `sort_order`؛ اپ آرایه را به نقشه تبدیل می‌کند |
| `favorites` | بله | `user_id`, `listing_id` (یکتا) |
| `reviews` | بله | `author_name`, `author_initials`, `rating`, `comment`, `verified_rental`, `date_label` |
| `rental_requests` | بله | `start_date_label`, `end_date_label` (متن جلالی)، `total_estimated`، `status` (فارسی) |
| `renter_reviews` | بله | نظر مالک درباره‌ی مستأجر (`rating`, `on_time_return`, `item_condition_ok`) |
| `conversations` | بله | `listing_id`, `renter_id`, `owner_id` (یکتا) |
| `messages` | بله | `text`, `image_url`, `is_rental_shortcut` |
| `notifications` | بله | `title`, `description` (نه body)، `type`، `read` |
| `safety_reports` | بله | `report_type`, `target_ref`, `description`, `status` |
| `payment_orders` | بله | سفارش‌ها (لیست سفارش در `billing`) — `order_code`, `order_type`, `amount`, `status` |
| `discount_codes` | بله (کوپن) | `code`, `discount_type`, `discount_value`, `applies_to`, `is_public_promo` |
| `discount_redemptions` | خیر (سمت سرور) | ثبت استفاده از کوپن |
| `monetization_settings` | بله | تعرفه‌ها (تک‌ردیفی `id=1`) |
| `site_settings` | بله | متن صفحه‌ی اصلی، پشتیبانی، اعلان |
| `site_rules` | بله | قوانین (`section`, `title`, `body`, `is_active`) |
| `site_guides` | بله | راهنماها (`slug`, `title`, `summary`, `sections`، `published`) |
| `sms_logs` | خیر | لاگ پیامک، فقط سمت سرور/ادمین |
| `blacklist_entries` | خیر | لیست سیاه، فقط سمت سرور/ادمین |

## تطبیقات انجام‌شده در اپ (این commit)

| فایل | تغییر |
|---|---|
| `wizard_provider.dart` | بدنه‌ی `POST /api/listings` حالا `categoryId`، `specs` آرایه‌ای، `deliveryAvailable`، `pickupAvailable`، `itemDeclaredValue`، `requiredDocs`، `hasVideo` می‌فرستد |
| `listing.dart` | `categoryId` پذیرفته می‌شود، `specs` آرایه‌ای `listing_specs` خوانده می‌شود، `itemDeclaredValue`، `requiredDocs`، `unavailableDays` |
| `request.dart` | `startDateLabel` / `endDateLabel` / `totalEstimated` خوانده می‌شوند؛ وضعیت فارسی سایت به کلیدهای داخلی اپ تبدیل می‌شود؛ وضعیت سفارش `pending` ↔ `pending_payment` |
| `user.dart` | `kyc_status = unverified` ↔ `none` |
| `chat.dart` | اعلان متن را از `description` می‌خواند؛ گزارش ایمنی از `report_type` |
| `app_settings.dart` | کلیدهای `monetization_settings` (`ladderFee`، `pelleFee`، `urgentFee`، `renewFee`، `proPackagePrice`، `agencyPackagePrice`، `listingValidityDays`، `manualCardNumber`، `manualAccountOwner`، `autoPauseReportThreshold`…) پذیرفته می‌شوند؛ `banned_keywords` متنی است |
| `categories.dart` | slug `appliances` → `home-appliances` (مطابق seed سایت) |
| `api_client.dart` | هدر `x-requested-with: Ejareh-Web` و کوکی `ejareh_session` برای همه‌ی درخواست‌های احرازشده |

## تصمیم‌هایی که هنوز لازم است

1. **فیلدهایی که سایت ذخیره نمی‌کند** (اپ هنوز دارد): `discountPct`، `isLongTerm`، `priceYearly`، `deliveryCost`، `province`، `views`، `favoritesCount`. یا ستون اضافه شود، یا از اپ حذف شوند. تا آن موقع ذخیره نمی‌شوند.
2. **`price_daily` در سایت NOT NULL است.** آگهی‌های بلندمدت (املاک با قیمت سالانه) بدون قیمت روزانه ذخیره نمی‌شوند.
3. **شمارش پیام خوانده‌نشده:** نه `conversations` و نه `messages` ستون خوانده‌شدن ندارند. تست دودی سایت `unreadCount` و `POST /api/conversations/:id/read` را انتظار دارد، پس باید در سایت جدول یا ستونی اضافه شود.
4. **وضعیت درخواست اجاره:** سایت مقدار فارسی ذخیره می‌کند. اپ سه مقدار را تبدیل می‌کند (در انتظار تایید، تایید شده، رد شده). مقادیر «در حال اجاره»، «پایان‌یافته» و «لغو شده» حدسی هستند. باید فهرست کامل از کد `requests` سرور گرفته شود.
5. **بازه‌ی غیرفعال (`unavailable_days`)** در سایت عدد روز است (`number[]`)، نه تاریخ ISO. تقویم اپ باید با این فرمت کار کند.
6. **دسته‌بندی `camping`** در اپ هست ولی در seed سایت نیست. ساخت آگهی با این دسته به خطای کلید خارجی می‌رسد. یا دسته به سایت اضافه شود، یا از اپ حذف شود.
7. **احراز هویت:** سایت با کوکی `ejareh_session` کار می‌کند. اپ هنوز `Authorization: Bearer` را هم می‌فرستد. اگر سرور Bearer را نپذیرد، باید کد middleware بررسی و یک مسیر موبایل تعریف شود.
8. **نام کلیدهای سفارش و کوپن:** سایت `payment_orders` و `discount_codes` دارد، اپ `orders` و `coupons` را فرض کرده. مسیرهای API باید با کد سرور تطبیق داده شوند.

## قدم بعد

کد سرور (پوشه‌ی `src/app/api` یا `server/`) را برای تأیید موارد ۴، ۵، ۶، ۷ و ۸ بفرستید. با آن، اعتبارسنجی بدنه و مقادیر وضعیت را دقیق مشخص می‌کنیم.
