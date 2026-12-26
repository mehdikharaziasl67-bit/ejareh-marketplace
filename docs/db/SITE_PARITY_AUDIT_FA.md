# گزارش تطبیق اپ موبایل با سایت «اجاره» (arena/ejareh-site)

> **منبع حقیقت:** شاخه `arena/ejareh-site` در همین ریپو (۵۰ کامیت) — کد واقعی سرور:
> Express در `src/server/routes/*` + پورت Next.js در `next-app/app/api/*` (هر دو پورت، اسکیماهای Zod یکسان).
> این سند جایگزین بخش «تصمیم‌هایی که هنوز لازم است» در `WEBSITE_SCHEMA_FA.md` و `SMOKE_CONTRACT_FA.md` می‌شود؛
> هر ۸ تصمیم باز قبلی با کد سرور **تأیید یا اصلاح** شده‌اند (بخش ۴).

تاریخ بررسی: ۱۴۰۵/۱۰/۰۵ — مبنای مقایسه: اپ Flutter در شاخه `arena/ee0a8b2d-ejareh-marketplace` (کامیت `34cf4ac`).

---

## ۱) در سایت چه کارهایی انجام شده است

سایت یک پلتفرم کامل و در حال اجراست (React/Vite + Express + PostgreSQL/Drizzle)، با مهاجرت در جریان به Next.js
(فاز ۱ تا ۵: پورت SSR صفحات عمومی، لایه احراز هویت، اپ‌شل لاگین‌شده و ۵۵ اندپوینت API به `next-app/`).
هر دو پیاده‌سازی از یک لایه دیتابیس (`src/db/repository.ts` و …) تغذیه می‌شوند؛ برای اپ موبایل فرقی ندارند.

- **دیتابیس:** ۲۴ جدول (`src/db/schema.ts` + `docs/database-schema.sql`): users، categories، listings،
  listing_specs، favorites، rental_requests، reviews، conversations، messages (با `read_at`)، notifications،
  safety_reports، otp_codes، user_sessions، renter_reviews، blacklist_entries، monetization_settings،
  payment_orders، discount_codes، discount_redemptions، sms_logs، rate_limit_hits، site_settings، site_rules، site_guides.
- **احراز هویت سه‌گانه:** (۱) کوکی نشست وب ۱۴روزه `ejareh_session` (HttpOnly/Secure/SameSite=None/Partitioned + CSRF با `x-requested-with: Ejareh-Web`)،
  (۲) **Bearer موبایل:** در `POST /api/auth/otp/verify` اگر `clientPlatform: "mobile"` (یا هدر `x-client-platform: mobile`) ارسال شود، پاسخ شامل
  `sessionToken` خام + `expiresAt` است؛ middleware توکن opaque بدون نقطه با طول ≥۳۲ را هش کرده در `user_sessions` پیدا می‌کند،
  (۳) توکن Firebase (گوگل). OTP با کد هش‌شده، انقضای ۲ دقیقه، cooldown شصت‌ثانیه‌ای (429 با `retryAfterSeconds`) و محدودکننده نرخ دیتابیسی.
  اگر ملی‌پیامک پیکربندی نشده باشد پاسخ 503 است. (commit `367bf04`)
- **بازار:** جستجو/فیلتر/مرتب‌سازی/پیجینیشن سمت سرور روی `GET /api/marketplace` (پارامترهای `q, category, city, maxPrice, maxDeposit,
  verifiedOnly, condition, rentalUnit, sort=newest|cheapest|popular|highest-rated, page, limit(۱..۱۰۰, پیش‌فرض ۲۴), ids, ownerId, excludeId, showcase`)
  و `GET /api/listings/:id` → `{listing, similarListings}`.
- **آگهی:** ساخت با اعتبارسنجی Zod، موتور ضدتخلف (امتیاز ریسک، کلمات ممنوعه، تأیید خودکار کاربر احرازشده، توقف خودکار با گزارش)،
  وضعیت‌های `active|draft|paused|pending_payment|pending_review|rejected|expired|deleted`، حذف نرم، انقضا با sweep شش‌ساعته،
  تعرفه پلکانی (item/shortStay/longTerm)، اعتبار آگهی، اولین آگهی رایگان، پرداخت قبل از انتشار/تأیید مدیر (تنظیم‌پذیر)،
  ساخت خودکار فاکتور (`payment_orders`) در تراکنش اتمیک، تصاویر به‌صورت dataURL فشرده JPEG (≤۴۵۰هزار کاراکتر، حداکثر ۸ عکس).
- **اجاره:** محاسبه قیمت سمت سرور (روزانه/هفتگی/ماهانه/بلندمدت با تشخیص کلوید «مدل قیمت‌گذاری»=«ماهانه»)،
  جلوگیری از درخواست تکراری هم‌پوشان (409) و خوددرخواستی، ماشین وضعیت **فقط فارسی**:
  `در انتظار تایید ← تایید شده/لغو شده ← در حال اجاره ← پایان‌یافته` (لغو توسط مالک از «در انتظار تایید» = رد درخواست؛ وضعیت «رد شده» در سرور وجود ندارد).
  تحویل/بازگشت دوطرفه با عکس (dataURL، حداکثر ۶) و تأیید هر دو طرف → تغییر وضعیت خودکار؛ تمدید با `action: request|approve|reject` و `extraDays`؛
  یادآوری بازگشت؛ امتیاز مالک به مستأجر پس از پایان.
- **گفتگو:** ساخت امن در برابر race و ایدمپوتنت، **خوانده‌نشده واقعی** با `messages.read_at` و `POST /api/conversations/:id/read` → `{ok, marked}` (commit `7900b44`).
- **پرداخت:** لجر `payment_orders`، اعتبارسنجی کوپن (percent/fixed با سقف استفاده و سقف per-user)،
  کارت‌به‌کارت ضدفاک (کد پیگیری یکتا، حداکثر ۳ تلاش، رسید dataURL)، درگاه زرین‌پال/زیبال با verify سروربه‌سرور دقیق مبلغ و تسویه اتمیک،
  بازگشت درگاه به `/dashboard?tab=billing&payment=success|failed|cancelled&order=...`،
  یادآوری درون‌برنامه‌ای پرداخت‌نشده‌ها (commit `e52816b`). ۶۴ تست واحد + تست دودی + CI.
- **پنل مدیریت وب:** آمار SQL، بررسی آگهی (تکی/گروهی)، سفارش‌ها، KYC، بلک‌لیست، تخفیف‌ها، لاگ/صف پیامک، CMS کامل (تنظیمات/قوانین/راهنماها)، کنترل کاربر (پلن/اعتبار/مسدودی/اعلان).

## ۲) در اپ موبایل چه کارهایی انجام شده است

- رابط کامل فارسی/RTL با Vazirmatn، تم Material 3 روشن/تیره، ۵ تب کاربر + داشبورد «حساب من» (۸ بخش).
- خانه/جستجو/جزئیات آگهی، ویزارد ثبت آگهی ۷ مرحله‌ای با پیش‌نویس، specs تطبیقی، تا ۸ عکس، قیمت/موقعیت (۳۱ استان/۱۴۳ شهر + نقشه OSM + GPS)، قوانین.
- ۵ لایه اعتماد در UI: KYC، درخواست اجاره، گردش وضعیت، پروتکل تحویل/بازگشت با چک‌لیست و عکس، امتیاز دوطرفه.
- پیام‌رسانی در بستر آگهی، علاقه‌مندی، اعلان‌ها، گزارش ایمنی، صورتحساب و خرید ارتقا/بسته، کد تخفیف، درگاه آنلاین و کارت‌به‌کارت.
- جلالی واقعی (JDN)، ارقام فارسی/تومان، حالت دمو آفلاین، ApiClient با retry و خطای فارسی، توکن در SharedPreferences.
- کامیت هم‌ترازی `34cf4ac`: کلیدهای بدنه (`categoryId`، `specs` آرایه‌ای، `deliveryAvailable`/`pickupAvailable`، `itemDeclaredValue`، `requiredDocs`، `hasVideo`)،
  خواندن وضعیت‌های فارسی، `startDateLabel/endDateLabel/totalEstimated`، `unverified↔none`، اعلان از `description`، کلیدهای `monetization_settings`،
  اسلاگ `home-appliances`، هدرهای `Authorization: Bearer` + `Cookie: ejareه_session` + `x-requested-with`.

## ۳) ماتریس تطبیق اندپوینت‌ها (تأییدشده با کد سرور)

✅ سازگار · 🔶 نیازمند اصلاح جزئی · ❌ در نسخه زنده کار نمی‌کند

| اندپوینت | وضعیت | توضیح |
|---|---|---|
| `GET /api/health` | ✅ | |
| `GET /api/marketplace` | 🔶 | اپ بدون پارامتر صدا می‌زند؛ سرور بدون `page/limit` همه آگهی‌ها + `showcase` کاربر نمایشی را برمی‌گرداند. جستجو/فیلتر اپ کلاینت‌ساید است. |
| `GET /api/listings/:id` | ❌ (اپ صدا نمی‌زند) | برای دیپ‌لینک/رفرش جزئیات و نظرات لازم است؛ اپ باید اضافه‌ کند. |
| `GET /api/monetization/settings` | ✅ | کلیدها خوانده می‌شوند (تعرفه‌های shortStay/longTerm در مدل نیست). |
| `GET /api/promos/active`، `GET /api/cms` | ✅ | |
| `POST /api/safety-reports` | ❌ | اپ `{listingId, reason, note}` می‌فرستد؛ سرور `{reportType:'listing'\|'user'\|'dispute', targetRef?, description(min۵)}` می‌خواهد. |
| `POST /api/auth/otp/request` | ✅ | 503/429 از سرور با پیام فارسی برمی‌گردد. |
| `POST /api/auth/otp/verify` | ❌ | اپ `clientPlatform` نمی‌فرستد → سرور `sessionToken` برنمی‌گرداند → اپ خطای «فاقد توکن» می‌دهد. ورود زنده کاملاً خراب است. |
| `POST /api/auth/logout`، `logout-all` | ✅ | Bearer بدون نقطه در سرور revoke می‌شود. |
| `DELETE /api/me` | ❌ | سرور چنین مسیری ندارد (اپ صدا می‌زند). شکاف سمت سرور — برای حذف حساب کافه‌بازار باید در سایت ساخته شود. |
| `GET /api/me` | 🔶 | پارس کاربر ✅؛ ولی اپ بسته `{requests, notifications, conversations, favorites}` را دور می‌ریزد و از مسیرهای ناموجود می‌خواند. |
| `PATCH /api/me` | ✅ | `{fullName,email,city,role(renter\|owner),smsOptIn}` دقیقاً مطابق اپ. |
| `POST /api/me/kyc` | ❌ | سرور `fullName` الزامی دارد؛ اپ فقط کد ملی و ۴ رقم کارت می‌فرستد → همیشه 400. |
| `GET /api/me/billing` | 🔶 | `orders` خوانده می‌شود؛ `listingsMeta` (آگهی‌های در انتظار پرداخت/بررسی/ردشده) و `monetizationPlan/adCreditBalance` دور ریخته می‌شوند. |
| `GET /api/me/reports` | ✅ | `{reports}` مطابق. |
| `POST /api/listings` | ❌ | کلیدها درست‌اند ولی: (الف) مقادیر null (`brand/model/latitude/longitude/priceWeekly/priceMonthly`) رد می‌شوند — Zod ‏optional با null سازگار نیست؛ (ب) `neighborhood` در اپ اختیاری است، سرور `min(1)` می‌خواهد؛ (ج) گزینه‌های وضعیت کالا در اپ (`نو (آکبند)`، `بسیار خوب`، `نیازمند تعمیر جزئی`) خارج از enum سرور (`نو\|در حد نو\|کارکرده تمیز\|خوب`)‌اند؛ (د) عکس‌ها با آپلود چندبخشی به `/api/uploads` (وجود ندارد) ارسال می‌شوند → آگهی بدون عکس ثبت می‌شود؛ (ه) `priceDaily` در بلندمدت می‌تواند خالی باشد ولی سرور `positive()` الزامی دارد؛ (و) `artType` و `rules` ارسال نمی‌شوند (پیش‌فرض سرور). |
| `PATCH /api/listings/:id` | 🔶 | سرور فقط `{title,description,priceDaily,deposit,city,neighborhood,status:active\|paused}` می‌پذیرد؛ بقیه کلیدها بی‌صدا حذف می‌شوند. |
| `DELETE /api/listings/:id` | ✅ | حذف نرم سمت سرور. |
| `POST /api/listings/:id/reviews` | ✅ | `{rating(1..5 int), comment(min۵)}` — اپ منطبق است. |
| `GET /api/listings/:id/reviews` | ❌ | در هیچ‌کدام از دو پیاده‌سازی مسیر GET نیست؛ نظرات داخل `marketplace` و `listings/:id` جاسازی شده‌اند. |
| `POST /api/favorites/toggle` | ✅ | سرور `Number(listingId)` می‌کند؛ رشته عددی اپ پذیرفته می‌شود. |
| `POST /api/requests` | ❌ | اپ `{listingId, startDate, endDate, totalPrice, deposit}` می‌فرستد؛ سرور `{listingId, startDateLabel, endDateLabel, days, notes?}` می‌خواهد و قیمت را خودش حساب می‌کند. لیبل تاریخ باید جلالی(full) مثل «۲۷ آذر ۱۴۰۵» باشد. |
| `PATCH /api/requests/:id/status` | ❌ | سرور فقط ۵ مقدار فارسی enum دارد و «رد شده» وجود ندارد. اپ کلید انگلیسی (`approved/rejected/active/completed/cancelled`) می‌فرستد → 400. بعد از تحویل/بازگشت هم اپ جداگانه `active/completed` می‌فرستد که با ماشین وضعیت درگیر می‌شود (تغییر وضعیت را خود سرور هنگام تأیید دوطرفه انجام می‌دهد). |
| `POST /api/requests/:id/handover`، `/return` | 🔶 | کلید `photos` درست است ولی اپ `notes` می‌فرستد (سرور: `note`) و `checklist/contractCode/condition/lateFeeAmount` نادیده گرفته می‌شوند؛ سرور `{photos ≤۶ dataURL, note, confirm:true}` می‌خواهد. عکس‌ها به علت نبود `/api/uploads` خالی می‌مانند. جریمه دیرکرد را سرور از `lateFeePerDay` ذخیره‌شده حساب می‌کند. |
| `POST /api/requests/:id/extension` | ❌ | اپ `{newEndDate, reason}` می‌فرستد؛ سرور `{action:request\|approve\|reject, extraDays}` می‌خواهد. |
| `POST /api/requests/:id/reminder` | ✅ | |
| `POST /api/requests/:id/renter-review` | 🔶 | بدنه اصلی سازگار است؛ `onTimeReturn/itemConditionOk` در UI اپ نیست (پیش‌فرض true سمت سرور). |
| `POST /api/conversations` | 🔶 | درخواست ✅ ولی پاسخ `{conversationId, conversations[]}` است؛ اپ آن را مثل یک Conversation پارس می‌کند → id خالی. |
| `POST /api/conversations/:id/messages` | ✅ | `{text}` سازگار؛ `imageUrl/isRentalShortcut` در اپ استفاده نمی‌شود. |
| `POST /api/conversations/:id/read` | ❌ (اپ ندارد) | سرور `{ok, marked}` را پیاده کرده؛ اپ باید صدا بزند تا `unreadCount` واقعی پاک شود. |
| `GET /api/conversations` | ❌ | مسیر GET وجود ندارد؛ فهرست گفتگوها فقط از `GET /api/me` (با `messages` جاسازی‌شده، `unreadCount`، `otherName`…) می‌آید. |
| `GET /api/conversations/:id/messages` | ❌ | وجود ندارد؛ پیام‌ها داخل آبجکت گفتگوی `/api/me` با فیلد `sender:'me'\|'other'` و `timestamp` فارسی می‌آیند. |
| `GET /api/requests` | ❌ | وجود ندارد؛ منبع واقعی `GET /api/me.requests[]` است با `roleView/counterpartyName/contractCode/lateFeePerDay/handover*` — اپ فیلدهای `renterId/ownerId` را انتظار دارد که سرور نمی‌فرستد، پس تفکیک «دریافتی/ارسالی» در اپ زنده خالی می‌ماند. |
| `GET /api/notifications` | ✅ | 🔶 `timeAgo` (متن نسبی فارسی) باید به مدل اضافه شود؛ `createdAt` سرور نمی‌فرستد. |
| `POST /api/notifications/read-all`، `PATCH …/read` | ✅ | |
| `POST /api/billing/validate-coupon` | ✅ | `{code, orderType}` ← `{valid, discountAmount, finalAmount, baseAmount}`. |
| `POST /api/orders` | ✅ | `{orderType, listingId?, couponCode?}` ← `{order, autoApplied}`. |
| `POST /api/orders/:id/tracking` | 🔶 | بدنه سازگار است؛ رسید باید dataURL فشرده باشد (نه آپلود). |
| `POST /api/payments/initiate` | 🔶 | پاسخ `{provider, trackingId, redirectUrl}` — اپ `redirectUrl` را هم می‌خواند ✅؛ ولی بازگشت درگاه به `/dashboard` وب است و اپ deep-link ندارد (پیشنهاد: پس از بازگشت از مرورگر، رفرش billing). |

## ۴) سرنوشت ۸ تصمیم باز قبلی (با کد واقعی سرور)

| # | تصمیم باز | نتیجه تأییدشده |
|---|---|---|
| ۱ | فیلدهای ذخیره‌نشده (`discountPct/isLongTerm/priceYearly/deliveryCost/province/views/favoritesCount`) | در `mapListingRow` سرور هیچ‌کدام نیستند. بلندمدت با `priceMonthly` + اسپک «مدل قیمت‌گذاری»=«ماهانه» تشخیص داده می‌شود. این فیلدها باید از ویزارد/مدل اپ حذف شوند (سالانه ← ماهانه ÷۱۲). |
| ۲ | `price_daily NOT NULL` | تأیید شد؛ حتی بلندمدت باید `priceDaily > 0` داشته باشد (در صورت خالی بودن از ماهانه÷۳۰ در اپ پر شود). |
| ۳ | خوانده‌نشده پیام | **حل شده در سرور:** `messages.read_at` + شمارش واقعی + `POST …/read`. اپ باید آن را صدا بزند. |
| ۴ | وضعیت درخواست اجاره | **حل شد:** دقیقاً ۵ مقدار فارسی در enum سرور. «رد شده» وجود ندارد؛ رد مالک = «لغو شده». ماشین مجاز هر نقش در `updateRequestStatusAuthorized` مشخص است. |
| ۵ | `unavailable_days` | آرایه عددی **ایندکس روز نسبت به امروز (۰ تا ۲۷)** است (`types/marketplace.ts:182`، `ProductDetailView` وب). اپ باید همین را به تقویم نگاشت کند، نه ISO. |
| ۶ | دسته `camping` | در seed سرور نیست (۱۰ دسته: …و `other`). ثبت آگهی کمپینگ خطای FK می‌دهد. در اپ با `other` جایگزین شود (فیلدهای کمپینگ زیرمجموعه `sports` در قالب‌های اسپک سایت هست). دسته‌ها بهتر است از `GET /api/marketplace.categories` خوانده شوند. |
| ۷ | احراز هویت کوکی/Bearer | **Bearer موبایل در سرور پیاده است** (commit `367bf04`): بعد از verify با `clientPlatform:'mobile'` توکن opaque برمی‌گردد و middleware آن را قبل از کوکی قبول می‌کند. اپ فقط باید `clientPlatform` را بفرستد و `sessionToken` را بخواند. |
| ۸ | مسیر سفارش/کوپن | تأیید شد: `/api/orders`، `/api/promos/active`، `/api/billing/validate-coupon`، `/api/payments/initiate` (+ `/callback/:provider`) دقیقاً همان‌هایی‌اند که اپ صدا می‌زند. `listingId` رشته‌ای هم با `Number()/coerce` پذیرفته می‌شود. |

موارد جدید کشف‌شده در بررسی: بدنه `safety-reports`، غیبت `fullName` در KYC، ناسازگاری کامل extension،
مقادیر null در بدنه آگهی، enum وضعیت کالا، نبودن هر چهار مسیر GET (conversations/messages/requests/reviews)،
و نبود مسیر آپلود عکس (`/api/uploads`) — سایت عکس را به‌صورت dataURL فشرده در همان بدنه JSON می‌گیرد.

## ۵) نقشه راه اصلاح اپ (به ترتیب اولویت)

### P0 — بدون این‌ها نسخه زنده روی سرور واقعی کار نمی‌کند
1. **ورود:** در `EjarehApi.verifyOtp` بدنه `{phone, code, clientPlatform:'mobile'}` و در `auth_provider` خواندن `res['sessionToken']` (+ ذخیره `expiresAt`)؛ حذف انتظار `token/accessToken`.
2. **درخواست اجاره:** بدنه `{listingId, startDateLabel, endDateLabel, days, notes?}` با لیبل جلالی کامل (همان فرمتی که تقویم اپ تولید می‌کند، مشابه `formatJalaliFull` سایت)؛ حذف `totalPrice/deposit` ارسالی (سرور حساب می‌کند، قیمت نمایشی از پاسخ/پیش‌نمایش محلی کافی است).
3. **وضعیت:** افزودن نگاشت معکوس در `EjarehApi.updateRequestStatus` (`pending→در انتظار تایید`، `approved→تایید شده`، `active→در حال اجاره`، `completed→پایان‌یافته`، `cancelled/rejected→لغو شده`) و حذف فراخوانی‌های دستی `active/completed` بعد از پروتکل‌ها در `protocol_screens.dart` (سرور خودش تغییر می‌دهد).
4. **پروتکل‌ها:** بدنه `{photos:[dataURL], note, confirm:true}`؛ چک‌لیست/وضعیت کالا فقط محلی بماند؛ جریمه از `lateFeePerDay` پاسخ `/api/me` نمایش داده شود.
5. **تمدید:** بدنه `{action, extraDays}` (محاسبه اختلاف روز از تاریخ انتخابی کاربر).
6. **KYC:** افزودن `fullName` به `submitKyc` (از فیلد نام پروفایل) در مسیر tab_profile → AuthProvider → Api.
7. **عکس‌ها:** حذف مسیر `/api/uploads`؛ فشرده‌سازی JPEG در اپ و ارسال `data:image/jpeg;base64,...` (≤۴۵۰هزار کاراکتر) در `images[]` آگهی، `photos[]` پروتکل‌ها و `receiptImageUrl` رسید کارت‌به‌کارت (همان الگوی `src/utils/image.ts` سایت). ویجت نمایش عکس باید dataURL را هم پشتیبانی کند (`Image.memory`).
8. **بدنه آگهی:** حذف کلیدهای null قبل از ارسال (بهترین جا: ضدعفونی در `buildPayload` ویزارد)؛ `neighborhood` اجباری؛ اصلاح `kConditions` به enum سرور؛ الزام `priceDaily>0` (پرکردن خودکار از ماهانه در بلندمدت)؛ اسپک «مدل قیمت‌گذاری/ماهانه» برای بلندمدت؛ حذف فیلدهای `priceYearly/deliveryCost/discountPct` از جریان انتشار.
9. **گزارش ایمنی:** بدنه `{reportType:'listing', targetRef: listingId, description: reason+note}`.

### P1 — هم‌خوانی کامل داده (بدون این‌ها بعضی تب‌ها خالی/غلط‌اند)
10. **منبع واحد داده کاربر = `GET /api/me`:** متد `meBundle()` شامل `requests/notifications/conversations/favorites`؛
    `ChatProvider` از `conversations[]` جاسازی‌شده (با نگاشت `otherName→counterpartName`، `otherOwnerId→counterpartId`، پیام‌های `sender:'me'|'other'`) و
    `DashboardProvider` از `requests[]` با `roleView` (به‌جای renterId/ownerId). افزودن `POST /api/conversations/:id/read` و رفرش شمارنده.
11. **مدل RentalRequest کامل شود:** `rentalFee, days, roleView, counterpartyName/Verified/Rating, contractCode, guaranteeNote, lateFeePerDay, handoverPhotos/Note/ConfirmedBy*, return*, extensionRequestedDays/Status, reminderSent, renterReviewed`.
12. **آگهی‌های من از billing:** مصرف `listingsMeta` در `/api/me/billing` (شامل `pending_payment/pending_review/rejected/paused` و `rejectionReason`) در کنار بازار؛ پارامتر `ownerId` برای فهرست بازار.
13. **بازار سمت سرور:** پارامترسازی `getMarketplace({q,category,city,maxPrice,maxDeposit,verifiedOnly,condition,rentalUnit,sort,page,limit,showcase:0})` + صفحه‌بندی؛ علاقه‌مندی‌ها با `ids=...`.
14. **دسته‌ها از سرور:** ساخت ریل دسته از `categories[]` پاسخ بازار (id/name/shortName/iconName/count) با fallback ثابت؛ جایگزینی `camping→other` در enum اپ و نگاشت `other` (فعلاً به اشتباه روی لوازم خانگی می‌افتد).
15. **`unavailableDays` عددی:** تغییر مدل به `List<int>` و مسدودکردن روزهای با آفست ۰..۲۷ در تقویم جزئیات.
16. **جزئیات آگهی:** افزودن `getListingDetail(id)` → `{listing, similarListings}` برای رفرش/دیپ‌لینک و نظرات (حذف اتکا به GET reviews ناموجود).

### P2 — پرداخت نهایی و پولیش
17. پس از بازگشت از درگاه: رفرش خودکار `billing` (چون callback سرور به وب برمی‌گردد) + نمایش خطای `payment=failed` در صورت deep-link آینده.
18. اعلان‌های نوع `payment` (یادآوری پرداخت سایت): اکشن «پرداخت» → تب صورتحساب (مشابه دکمه پرداخت در کشوی اعلان وب)؛ نمایش `timeAgo`.
19. پیام تصویری/میان‌بر اجاره (`imageUrl`, `isRentalShortcut`) در چت؛ دو فیلد امتیاز مستأجر در فرم نظر.
20. `artType` متناسب دسته هنگام انتشار؛ تعرفه‌های `shortStayListingFee/longTermListingFee` در پیش‌نمایش هزینه ویزارد (فعلاً fallback ثابت ۵۰هزار تومانی در `feePreview`).
21. تست‌های قرارداد: نگاشت وضعیت معکوس، کلیدهای بدنه درخواست/KYC/extension، خواندن `sessionToken`، دسته `other`، آفست `unavailableDays` — و اجرای تست دودی دستی مقابل سرور seed‌شده سایت.
22. ساخت پوشه‌های `android/` و `ios/` (`flutter create`)، تنظیم نام/آیکون و intent درگاه؛ هماهنگی پورت پیش‌فرض مستندات با سرور سایت (۳۰۰۰).

### تنها شکاف سمت سرور (برای کامل‌شدن پازل)
- **`DELETE /api/me` وجود ندارد** — اپ آن را برای الزام کافه‌بازار صدا می‌زند. در سایت باید حذف حساب (نرم/ناشناس‌سازی با حفظ سوابق مالی) پیاده شود یا اپ پیام «از طریق پشتیبانی» نشان دهد.
- اختیاری: افزودن GETهای راحتی (`/api/conversations` و …) لازم نیست؛ الگوی رسمی سایت همین بسته `/api/me` است.

## ۶) چیزهایی که عمداً در اپ نیست و نباید اضافه شود
- **پنل مدیریت:** در سایت فقط وب است؛ اپ کاربرمحور است (تأیید آگهی/KYC/رسید از پنل وب انجام می‌شود). پورت‌کردن `/api/admin/*` به موبایل لازم نیست.
- **ورود گوگل/Firebase:** سرور Bearer فایربیس را قبول می‌کند ولی اپ فعلاً فقط OTP دارد (پرچم `kEnableGoogleLogin=false`). برای کافه‌بازار OTP کافی است؛ افزودن گوگل یک انتخاب محصولی جدا است، نه شرط تطبیق.
- **Express یا Next؟** هر دو پیاده‌سازی سایت اسکیماها و پاسخ‌های یکسان دارند؛ اپ به مسیر REST وصل می‌شود و انتخاب استقرار روی موبایل اثر ندارد.
