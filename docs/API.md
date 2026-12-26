# مستندات API

API روی همان دامنه‌ای که فرانت‌اند را سرو می‌کند در دسترس است (`/api/...`).

## احراز هویت

سه روش پشتیبانی می‌شود:

1. **Bearer موبایل:** پس از تأیید OTP با `clientPlatform: "mobile"`، پاسخ verify یک توکن خام برمی‌گرداند؛ در هدر `Authorization: Bearer <token>` ارسال شود.
2. **Bearer فایربیس:** توکن JWT حساب گوگل/Firebase در هدر `Authorization: Bearer <idToken>`.
3. **کوکی نشست وب:** کوکی `HttpOnly; Secure; SameSite=None; Partitioned` با نام `ejareh_session` (پس از OTP وب نشست ساخته می‌شود). درخواست‌های mutating از مرورگر باید هدر `X-Requested-With: Ejareh-Web` را داشته باشند (حفاظت CSRF).

مسیرهای «ادمین» علاوه بر احراز هویت، عضویت در `ADMIN_EMAILS`/`ADMIN_PHONES` یا فلگ `is_admin` کاربر در دیتابیس را می‌طلبند.

## قرارداد خطا

- خطاهای اعتبارسنجی: `400` با `{ "error": "<پیام فارسی>" }`
- خطاهای دامنه (مثلاً `BLACKLISTED`): با پیام فارسی مناسب و کد وضعیت مربوطه
- خطای داخلی: `500` با پیام عمومی فارسی؛ جزئیات خطای خام (دیتابیس/درایور) هیچ‌وقت به کلاینت نشت نمی‌کند و در لاگ سرور ثبت می‌شود.

## CORS

درخواست‌های مرورگری با اعتبارنامه فقط از مبدأهای مجاز قبول می‌شوند: مبدأ `APP_URL`، مقادیر `CORS_ALLOWED_ORIGINS` و هم‌مبدأ. کلاینت‌های نیتیو (بدون هدر `Origin`) تحت تأثیر CORS نیستند.

## اندپوینت‌ها

### عمومی

| روش | مسیر | احراز هویت | توضیح |
|---|---|---|---|
| GET | `/api/health` | — | سلامت سرور و اتصال دیتابیس |
| GET | `/api/marketplace` | — | دسته‌بندی‌ها، آگهی‌های فعال (با مشخصات و نظرها) و مالکان آن‌ها. جستجو/فیلتر/مرتب‌سازی/پیجینیشن سمت سرور (پایین) |
| GET | `/api/listings/:id` | — | جزئیات یک آگهی فعال + مالک + آگهی‌های مشابه (برای دیپ‌لینک و رفرش صفحه جزئیات) |
| GET | `/api/monetization/settings` | — | تعرفه‌های عمومی ثبت/ارتقا و تنظیمات پرداخت دستی |
| GET | `/api/promos/active` | — | کدهای تخفیف عمومی فعال |
| GET | `/api/cms` | — | تنظیمات سایت، قوانین و راهنماها |
| GET | `/robots.txt`، `/sitemap.xml` | — | SEO |

#### پارامترهای `GET /api/marketplace`

پارامترهای کوئری (همه اختیاری):

| پارامتر | توضیح |
|---|---|
| `q` | جستجوی متنی روی عنوان، توضیحات، شهر، محله و برند |
| `category` | شناسه دسته‌بندی (`all` = همه) |
| `city` | نام شهر (`همه شهرها` = همه) |
| `maxPrice` / `maxDeposit` | حداکثر اجاره روزانه / ودیعه |
| `verifiedOnly=1` | فقط آگهی‌های مالکان تأییدشده |
| `condition` | وضعیت کالا (`all` = همه) |
| `rentalUnit` | `daily` / `weekly` / `monthly` (هفتگی/ماهانه فقط آگهی‌های دارای آن تعرفه) |
| `sort` | `newest` (پیش‌فرض) / `cheapest` / `popular` / `highest-rated` |
| `page` / `limit` | پیجینیشن؛ `limit` بین ۱ تا ۱۰۰ (پیش‌فرض ۲۴). پاسخ شامل `pagination: {page, limit, total, totalPages}` است |
| `ids` | فهرست شناسه‌های CSV (حداکثر ۱۰۰) — برای علاقه‌مندی‌ها |
| `ownerId` | فقط آگهی‌های یک مالک |
| `excludeId` | حذف یک آگهی از نتایج (برای «مشابه‌ها») |
| `showcase=1` | گنجاندن داده نمایشی کاربر نمونه (فقط بارگذاری اولیه وب) |

بدون `page`/`limit` پاسخ کامل (بدون پیجینیشن) برمی‌گردد — برای سازگاری با کلاینت‌های قبلی.

### احراز هویت و حساب

| روش | مسیر | احراز هویت | توضیح |
|---|---|---|---|
| POST | `/api/auth/otp/request` | — | درخواست کد تأیید پیامکی (محدودیت نرخ + cooldown شصت‌ثانیه‌ای) |
| POST | `/api/auth/otp/verify` | — | تأیید کد؛ پاسخ شامل نشست وب یا توکن Bearer موبایل |
| POST | `/api/auth/logout` | کوکی/Firebase | خروج از نشست جاری |
| POST | `/api/auth/logout-all` | لازم | باطل‌کردن همه نشست‌های کاربر |
| GET | `/api/me` | لازم | پروفایل + درخواست‌ها/اعلان‌ها/گفتگوها/علاقه‌مندی‌های کاربر جاری |
| PATCH | `/api/me` | لازم | به‌روزرسانی پروفایل (نام، شهر، نقش، opt-in پیامک) |
| POST | `/api/me/kyc` | لازم | ثبت احراز هویت (کد ملی + ۴ رقم آخر کارت) |
| GET | `/api/me/billing` | لازم | صورتحساب: سفارش‌ها، آگهی‌ها، اعتبار و پلن |
| GET | `/api/me/reports` | لازم | گزارش‌های ایمنی ثبت‌شده توسط کاربر |

### آگهی‌ها، درخواست اجاره و گفتگو

| روش | مسیر | احراز هویت | توضیح |
|---|---|---|---|
| POST | `/api/listings` | لازم | ثبت آگهی (با محاسبه هزینه ثبت/اعتبار/کد تخفیف) |
| PATCH | `/api/listings/:id` | لازم (مالک) | ویرایش آگهی |
| DELETE | `/api/listings/:id` | لازم (مالک) | حذف نرم آگهی (سوابق درخواست/پیام باقی می‌ماند) |
| POST | `/api/listings/:id/reviews` | لازم | ثبت نظر و امتیاز |
| POST | `/api/favorites/toggle` | لازم | افزودن/حذف علاقه‌مندی |
| POST | `/api/requests` | لازم | ثبت درخواست اجاره |
| PATCH | `/api/requests/:id/status` | لازم (طرفین) | تغییر وضعیت درخواست طبق ماشین وضعیت |
| POST | `/api/requests/:id/handover` | لازم (طرفین) | ثبت صورت‌جلسه تحویل (عکس + یادداشت) |
| POST | `/api/requests/:id/return` | لازم (طرفین) | ثبت صورت‌جلسه بازگشت |
| POST | `/api/requests/:id/extension` | لازم (طرفین) | درخواست/تأیید/رد تمدید اجاره |
| POST | `/api/requests/:id/reminder` | لازم | ارسال یادآوری بازگشت |
| POST | `/api/requests/:id/renter-review` | لازم (مالک) | امتیاز اجاره‌گیرنده پس از پایان اجاره |
| POST | `/api/conversations` | لازم | بازکردن/یافتن گفتگوی آگهی |
| POST | `/api/conversations/:id/messages` | لازم (عضو گفتگو) | ارسال پیام (متن/عکس/میان‌بر اجاره) |
| POST | `/api/conversations/:id/read` | لازم (عضو گفتگو) | علامت‌گذاری پیام‌های طرف مقابل به‌عنوان خوانده‌شده (شمارش واقعی خوانده‌نشده‌ها) |
| GET | `/api/notifications` | لازم | اعلان‌های کاربر |
| POST | `/api/notifications/read-all` | لازم | خوانده‌شدن همه اعلان‌ها |
| PATCH | `/api/notifications/:id/read` | لازم | خوانده‌شدن یک اعلان |
| POST | `/api/safety-reports` | همه‌کاره (اختیاری) | ثبت گزارش ایمنی روی آگهی/کاربر/اختلاف |

### پرداخت و سفارش‌ها

| روش | مسیر | احراز هویت | توضیح |
|---|---|---|---|
| POST | `/api/orders` | لازم | ساخت سفارش ارتقا/بسته/هزینه ثبت (با امکان کد تخفیف و کد پیگیری کارت‌به‌کارت) |
| POST | `/api/billing/validate-coupon` | لازم | اعتبارسنجی و محاسبه تخفیف کد |
| POST | `/api/orders/:id/tracking` | لازم (مالک سفارش) | ثبت مشخصات واریز کارت‌به‌کارت (کد پیگیری، ۴ رقم کارت، نام، فیش اختیاری) |
| POST | `/api/payments/initiate` | لازم (مالک سفارش) | شروع پرداخت درگاه آنلاین (زرین‌پال/زیبال) |
| GET | `/api/payments/callback/:provider` | — (اعتبارسنجی سرور‌به‌سرور با درگاه) | بازگشت از درگاه؛ تسویه فقط پس از verify سمت سرور با مبلغ دقیق سفارش در دیتابیس |

> سفارش‌ها از وضعیت‌های `pending`/`awaiting_review`/`rejected` به‌صورت اتمیک به `paid` تسویه می‌شوند تا double-apply رخ ندهد. پیامک‌های رویداد پرداخت در صف `sms_logs` با تلاش مجدد ارسال می‌شوند.

### مدیریت (Admin)

همه مسیرهای `/api/admin/*` نیازمند احراز هویت مدیرند.

| روش | مسیر | توضیح |
|---|---|---|
| GET | `/api/admin/overview` | داشبورد کامل: آمار، سفارش‌ها، آگهی‌ها، کاربران، درخواست‌ها، گزارش‌ها و بلک‌لیست |
| PATCH | `/api/admin/settings` | ویرایش تعرفه‌ها و تنظیمات درآمدزایی |
| POST | `/api/admin/orders/:id/review` | تأیید/رد/معاف‌کردن سفارش (اتمیک، بدون double-apply) |
| DELETE | `/api/admin/orders/:id` | حذف رکورد سفارش |
| POST | `/api/admin/users/:id/kyc` | تأیید/رد احراز هویت کاربر |
| PATCH | `/api/admin/users/:id/controls` | کنترل کاربر: پلن، اعتبار، نقش مدیر، مسدودی |
| POST | `/api/admin/users/:id/notify` | ارسال اعلان درون‌سایتی به کاربر |
| POST | `/api/admin/blacklist` | افزودن/حذف از لیست سیاه (موبایل/کد ملی/کاربر) |
| DELETE | `/api/admin/blacklist/:id` | حذف رکورد بلک‌لیست |
| PATCH | `/api/admin/reports/:id` | تغییر وضعیت گزارش ایمنی |
| PATCH | `/api/admin/listings/:id` | ویرایش کامل آگهی توسط مدیر |
| POST | `/api/admin/listings/:id/review` | انتشار/رد/توقف آگهی |
| POST | `/api/admin/listings/bulk-review` | بررسی گروهی آگهی‌ها |
| DELETE | `/api/admin/listings/:id` | حذف نرم آگهی |
| GET | `/api/admin/promos-and-sms` | کدهای تخفیف و لاگ پیامک‌ها |
| POST | `/api/admin/discounts` | ساخت کد تخفیف |
| PATCH | `/api/admin/discounts/:id` | فعال/غیرفعال کد تخفیف |
| DELETE | `/api/admin/discounts/:id` | حذف کد تخفیف |
| POST | `/api/admin/sms/emergency` | پیامک اضطراری مدیریت به یک شماره |
| POST | `/api/admin/sms/send-renewal-reminders` | اجرای دستی یادآوری تمدید |
| GET | `/api/admin/cms` | محتوای کامل CMS برای مدیریت |
| PATCH | `/api/admin/cms/settings` | ویرایش تنظیمات سایت |
| POST/PATCH/DELETE | `/api/admin/cms/rules` و `/api/admin/cms/rules/:id` | CRUD قوانین سایت |
| POST/PATCH/DELETE | `/api/admin/cms/guides` و `/api/admin/cms/guides/:id` | CRUD راهنماها |
