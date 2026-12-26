# قرارداد API از روی تست دودی سایت (smoke test)

> **به‌روزرسانی:** کد سرور اکنون در شاخه `arena/ejareh-site` در دسترس و بررسی شده است؛
> نتیجه نهایی و وضعیت هر اندپوینت در [`SITE_PARITY_AUDIT_FA.md`](SITE_PARITY_AUDIT_FA.md) آمده است.
> این سند برای تاریخچه تصمیم‌گیری نگه داشته شده است.

منبع: فایل تست دودی ریپوی وب (`npm run test:smoke`).

## احراز هویت (مهم‌ترین ناسازگاری)

| | سایت (طبق تست) | اپ موبایل (کد فعلی) |
|---|---|---|
| نشست | کوکی `ejareh_session` (جدول `user_sessions` با `token_hash`، `expires_at`، `revoked_at`) | هدر `Authorization: Bearer <token>` |
| CSRF | هدر `x-requested-with: Ejareh-Web` و برای کوکی، هدر `origin` | هدر ندارد |

**نتیجه:** اگر سرور فقط کوکی بپذیرد، همه درخواست‌های نوشتن اپ (ساخت آگهی، پیام، علاقه‌مندی) رد می‌شوند.
باید بررسی شود که middleware سرور `Bearer` را هم می‌پذیرد یا نه. اگر نمی‌پذیرد، یا سرور باید پشتیبانی Bearer بگیرد، یا اپ باید از یک endpoint موبایل جدا استفاده کند.

## ناسازگاری‌های بدنه درخواست‌ها

| endpoint | سایت انتظار دارد | اپ می‌فرستد | وضعیت |
|---|---|---|---|
| `POST /api/listings` | `categoryId` (مثل `cameras`) | `category` (`wizard_provider.dart` خط ۳۴۷) | ناسازگار |
| `POST /api/listings` | `specs` آرایه `[{label, value}]` | `specs` نقشه `{کلید: مقدار}` | ناسازگار |
| `POST /api/listings` | `deliveryAvailable`, `pickupAvailable` | `delivery`, `pickup` | ناسازگار |
| `POST /api/listings` | `hasVideo`, `artType`, `rules`, `requiredDocs` | `video`, `requiredDocuments` | ناسازگار |
| `POST /api/listings` | `images` (آرایه URL) | `images` | سازگار |
| `POST /api/favorites/toggle` | `listingId` (عدد در تست) | `listingId` (رشته) | باید بررسی شود (سرور رشته را می‌پذیرد؟) |
| `POST /api/conversations/:id/messages` | `text` | `text` | سازگار |
| `PATCH /api/me` | `city`, `smsOptIn` | `smsOptIn` و بقیه | سازگار |

## دسته‌بندی‌ها (ناسازگاری کلید)

| سایت (seed و تست) | اپ (`lib/core/categories.dart`) |
|---|---|
| `home-appliances` | `appliances` |
| `other` | ندارد |
| — | `camping` (در seed نیست) |

سایت ۱۰ دسته دارد، اپ هم ۱۰ دسته دارد ولی دو کلید اشتباه دارد.
راه‌حل مطمئن: اپ فهرست دسته‌ها را از `GET /api/marketplace` بخواند، نه از لیست ثابت.

## پاسخ‌های API که اپ باید بپذیرد

- `GET /api/marketplace`: `categories` (۱۰ مورد)، `listings` (هر آگهی با `images` و `specs` آرایه‌ای)، `pagination: {page, total, totalPages}`؛ پارامترهای `page`, `limit`, `q`, `sort=cheapest`.
- `GET /api/listings/:id`: `{ listing, similarListings }`.
- `GET /api/me`: `user`, `requests`, `conversations` (هر گفتگو با `unreadCount`).
- `GET /api/me/billing`: `listingsMeta` و سفارش‌ها.
- `POST /api/conversations`: `conversationId` (ایدمپوتنت؛ دوبار صدا زدن همان گفتگو را برمی‌گرداند).
- `POST /api/conversations/:id/read`: `{ ok, marked }`. **اپ این endpoint را ندارد** و شمارش خوانده‌نشده در اپ پاک نمی‌شود.
- `POST /api/favorites/toggle`: `{ favorited: boolean }`.
- `DELETE /api/listings/:id`: `{ deleted: true }`.
- `GET /api/cms`: `settings.heroTitle`, `rules`, `guides`.
- `GET /api/monetization/settings`: `settings.itemListingFee`.
- `GET /api/health?strict=1`: `{ db: 'connected' }`.

## OTP و وابستگی به پیامک

- اگر ملی‌پیامک تنظیم نشده باشد، `POST /api/auth/otp/request` کد **503** برمی‌گرداند.
- یعنی ورود اپ برای انتشار در کافه‌بازار **فقط** وقتی کار می‌کند که کلید ملی‌پیامک روی سرور تنظیم شده باشد.

## قدم بعد (برای تأیید و اصلاح اپ)

1. کد سرور را بفرستید: پوشه‌ای که `/api/me`، `/api/listings`، middleware احراز هویت و `/api/auth/*` در آن است (معمولاً `src/app/api` یا `server/`).
   با آن، می‌بینیم سرور Bearer می‌پذیرد یا نه، و بدنه `POST /api/listings` را با چه اسم‌هایی اعتبارسنجی می‌کند.
2. بعد از تأیید، اپ اصلاح می‌شود: نام‌های بدنه، `specs` آرایه‌ای، کلیدهای دسته، endpoint خواندن گفتگو و دریافت دسته‌ها از سرور.
