# مهاجرت به Next.js — نقشه و وضعیت

تصمیم: مهاجرت کامل از معماری فعلی (Vite SPA ‏+ Express روی یک سرور) به
**Next.js ‏16 (App Router) + TypeScript**، با حفظ PostgreSQL و لایه
repositoryهای Drizzle به‌صورت مشترک.

در طول مهاجرت، اپ فعلی (Vite + Express در ریشه پروژه) بدون تغییر باقی
می‌ماند و قابل دیپلوی است؛ اپ Next در پوشه `next-app/` به‌صورت موازی
ساخته می‌شود و پس از رسیدن به برابری کامل جایگزین آن خواهد شد.

## معماری هدف

- صفحات عمومی (خانه، جستجو، دسته، شهر، آگهی، راهنما): **Server Component**
  با واکشی مستقیم از repositoryها + متادیتای اختصاصی هر صفحه/آگهی (SSR)
- صفحات لاگینی (داشبورد، پیام‌ها، ویزارد ثبت آگهی، جزئیات تعاملی، ادمین):
  **Client Component** روی همان API؛ استیت سراسری فعلی `App.tsx` به
  Providerها و layoutهای روت تبدیل می‌شود
- API: ‏Route Handlerهای Next به‌ازای هر اندپوینت Express، با همان
  repositoryها و همان منطق auth (سشن کوکی + JWT) و rate limiter دیتابیسی
- تایمرهای پس‌زمینه سرور فعلی (صف پیامک، یادآوری انقضا، sweep آگهی‌ها):
  انتقال به `instrumentation.ts`

## فازها

### فاز ۱ — اسکلت و صفحات عمومی (انجام‌شده)

- `next-app/` با Next ‏16.5، تایپ‌اسکریپت و Tailwind ‏v4 (همان CSS مشترک
  `src/index.css`)
- صفحات SSR: ‏`/`، ‏`/search`، ‏`/category/[id]`، ‏`/city/[city]`،
  ‏`/listing/[id]` (همراه `generateMetadata` و Open Graph اختصاصی هر آگهی)،
  ‏`/guides` و ‏`/guides/[slug]`
- سئو: ‏`app/sitemap.ts` و `app/robots.ts` داینامیک (برابر با نسخه Express)
- ‏`GET /api/health` پورت شده
- جاب CI ‏`next-build`: نصب روت + نصب next-app + بیلد Next
- مقاوم‌سازی چند نقطه تایپی در کد مشترک (`src/db/repository.ts` و
  `src/db/trustAndRevenueRepo.ts`) تا زیر تحمیل `esModuleInterop` توسط Next هم سالم بمانند

### فاز ۲ — API عمومی و احراز هویت (انجام‌شده)

- لایه auth سمت سرور در Next (`next-app/lib/auth.ts`، پورت
  `src/middleware/auth.ts` و `src/lib/session.ts`): Bearer (توکن opaque
  موبایل و Firebase ID token) و کوکی سشن با CSRF، با همان ترتیب،
 وضعیت‌ها و کدهای پاسخ و پیام‌های فارسی Express
- پورت اندپوینت‌های عمومی JSON: مارکت‌پلیس، جزئیات آگهی، CMS،
  پروموها و تنظیمات تعرفه (از `src/server/routes/public.ts`)
- پورت روت‌های auth: ‏OTP و نشست‌ها (از `auth.ts`) با همان limiterهای
  دیتابیسی (`next-app/lib/rate-limit.ts`)، شامل `GET/PATCH /api/me`
- گارد CI: جاب `next-build` سرور Next را هم بدون دیتابیس بالا می‌آورد و
  health، گارد ۴۰۱ و ولیدیشن OTP را چک می‌کند

### فاز ۳ — صفحات لاگینی (انجام‌شده)

- استخراج مکانیکی بدنه `App.tsx` به `next-app/components/app-frame.tsx`:
  هوک `useAppShellState` (همان state و هندلرها و افکت‌های لگاسی) +
  کانتکست `AppShellContext` + کامپوننت `AppFrame` که هدر، فوتر، دراور
  نوتیفیکیشن و مودال احراز را مثل قبل رندر می‌کند؛ اپ لگاسی Vite/Express
  دست‌نخورده ماند
- ناوبری Next: ‏`navigate()` به‌جای `pushState` از `router.push` استفاده
  می‌کند و همگام‌سازی روت روی `usePathname` انجام می‌شود (جایگزین
  رویداد `popstate`)؛ URLها دقیقاً همان‌های لگاسی‌اند (`/dashboard`
  ‏`/messages`، ‏`/wizard`، ‏`/admin`، ‏`/safety` و
  ‏`/terms`/`privacy`/`contact`)
- ویوهای لاگینی به‌صورت Client Component با لود داینامیک
  ‏(`next-app/components/views/dynamic.tsx`، معادل lazyهای لگاسی) در گروه
  روت `(shell)` سوار شدند و یک نمونه `AppFrame` در ناوبری نرم حفظ می‌شود
- URLهای عمومی مشترک (`/`، ‏`/search`، ‏`/category/[id]`، ‏`/city/[city]`
  ‏`/listing/[id]`، ‏`/guides` و ‏`/guides/[slug]`) با `ShellGate` پل زده
  شدند: مهمان و کراولر نسخه SSR فاز ۱ را می‌بینند و کاربر لاگین‌شده
  (کوکی سشن OTP، سشن Firebase یا توکن Bearer) شل کامل اپ را می‌گیرد
- مقاوم‌سازی تایپی برای TypeScript نسخه Next: آیدی رشته‌ای در
  `ListingShellPage` و narrowing با `'error' in check` در
  `BillingAndPromotionPanel`
- گارد CI: اسموک Next علاوه بر API، صفحات شل و محتوای SSR مهمان در
  `/` را هم چک می‌کند

نکات باز برای فاز ۵: حذف `ShellGate` و یکپارچه‌سازی `AppFrame` در layout
سراسری همراه با داده اولیه سمت سرور (حذف فلش کوتاه محتوای SSR پیش از
تعویض با شل)؛ ویوی مقایسه کانسپت مسیر جدا ندارد (در لگاسی هم روی `/`
بود) و فعلاً داخل `HomeShellPage` هندل می‌شود.

### فاز ۴ — بقیه APIها (انجام‌شده)

هر ۵۵ اندپوینت باقی‌مانده از چهار ماژول Express به Route Handlerهای Next
پورت شدند (۶۰ فایل روت در مجموع با فاز ۲) با رفتار، کد وضعیت و پیام‌های
فارسی دقیقاً برابر:

| ماژول Express | اندپوینت | وضعیت |
|---|---|---|
| `public.ts` | ۸ | انجام (health، سئو، هر ۵ اندپوینت JSON) |
| `auth.ts` | ۶ | انجام (OTP، خروج، خروج کامل، `GET/PATCH /api/me`) |
| `listings.ts` | ۷ | انجام (ثبت/ویرایش/حذف آگهی، نظر، نشان‌شده، گزارش ایمنی و گزارش‌های من) |
| `requests.ts` | ۱۴ | انجام (چرخه درخواست اجاره، اعلان‌ها، گفتگو/پیام و خواندن، KYC، صورت‌جلسه تحویل/بازگشت، تمدید، یادآوری، امتیاز مستأجر) |
| `billing.ts` | ۶ | انجام (صورت‌حساب و کوپن، سفارش ارتقا/بسته، ثبت کد پیگیری کارت‌به‌کارت، اتصال و callback درگاه زرین‌پال/زیبال با ریدایرکت به داشبورد) |
| `admin.ts` | ۲۸ | انجام (داشبورد، تعرفه، تخفیف‌ها، پیامک، بررسی سفارش/KYC/آگهی، لیست سیاه، گزارش‌ها، کنترل کاربر و CMS) |

جزئیات پیاده‌سازی:

- گارد ادمین Next (`requireAdminUser` در `next-app/lib/auth.ts`) ترکیب
  `requireAuth` و `isUserAdmin` مشترک با همان ترتیب ۴۰۱ ← ۴۰۳ ← ۵۰۰ و
  پیام‌های Express است
- لیمیترهای دیتابیسی گزارش، ثبت کد پیگیری و اتصال درگاه با همان نام،
  سقف و پنجره زمانی به `checkDbRateLimit` منتقل شدند (fail-open روی
  خطای دیتابیس مثل Express)
- callback درگاه بدون احراز، با `Response.redirect` به
  ‏`/dashboard?tab=billing&payment=...` ختم می‌شود؛ URL بازگشت از هدرهای
  پراکسی یا `APP_URL` ساخته می‌شود (نسخه Next در `lib/http.ts`)
- گارد CI: اسموک Next علاوه بر صفحات شل، گارد ۴۰۱ اندپوینت‌های
  محافظت‌شده فاز ۴ و ریدایرکت ۳۰۲ callback درگاه را هم چک می‌کند

### فاز ۵ — برابری و آماده‌سازی قطع نسخه (در حال انجام)

- اسموک یکپارچه‌سازی (`scripts/smoke-test.ts`) روی هر دو سرور اجرا می‌شود:
  جاب CI ‏`smoke` علیه Express و جاب `next-smoke` علیه Next، هر دو با همان
  دیتابیس seed‌شده PostgreSQL — سبز شدن هر دو یعنی برابری رفتاری کامل
  (چک HTML صفحه اصلی برای هر دو پوسته Express و Next معتبر است)
- گیت سمت سرور: صفحات عمومی مشترک (`ShellGate`) حالا کوکی سشن
  (`ejareh_session`) را روی سرور تشخیص می‌دهند تا کاربر لاگین‌شده از همان
  پاسخ اول شل اپ را ببیند؛ مسیر ارتقای سمت کلاینت برای سشن Firebase
  حفظ شده است
- خروجی standalone ‏Next فعال شد و `Dockerfile.next` تصویر نهایی را
  می‌سازد (اجرای standalone به‌صورت محلی با هلس‌چک، صفحات SSR مهمان و
  شل لاگینی تأیید شد). متغیرهای محیطی ران‌تایم همان `.env.example` است و
  پیش از اولین بوت باید `npm run db:push` روی دیتابیس production اجرا شود
- اصلاح نمایش در تست میدانی روی سیستم واقعی: (۱) اسکن خودکار Tailwind v4
  در بیلد Next فقط `next-app/**` بود و کلاس‌های کامپوننت‌های مشترک
  `src/**` (واریانت‌های ریسپانسیو مانند `lg:hidden` و `md:block`) تولید
  نمی‌شدند — با `@source "./"` در `src/index.css` حل شد (حالا CSS نسخه Next
  ‏۱۰۲KB در برابر ‏۹۹KB لگاسی)؛ (۲) assetهای با مسیر `/src/assets/...`
  مخصوص Vite به `next-app/public/src/assets/` کپی شدند تا بدون تغییر
  هیچ کامپوننت/داده‌ای در Next هم سرو شوند
- گام پایانی قطع نسخه (پس از سبز شدن `next-smoke` در CI): حذف
  `server.ts` و ورودی Vite/SPA لگاسی و جایگزینی `Dockerfile` روت با نسخه
  Next؛ تا آن زمان مسیر انتشار همان اپ لگاسی روت است و دست‌نخورده می‌ماند

## نکات فنی دوره مهاجرت

- کد مشترک در `../src` زندگی می‌کند؛ بیلد Next نیاز دارد که
  `node_modules` روت هم نصب باشد (در CI هر دو نصب انجام می‌شود)
- برای یکسان‌سازی هویت تایپی `drizzle-orm` بین دو نسخه نصب‌شده، در
  `next-app/tsconfig.json` مسیر آن به کپی روت نگاشت شده است
- Next هنگام بیلد `esModuleInterop=true` را تحمیل می‌کند؛ کد مشترک باید
  زیر هر دو کانفیگ تایپ‌چک شود (`npm run lint` در روت و در `next-app`)
- `APP_URL` در ران‌تایم خوانده می‌شود (robots/sitemap داینامیک‌اند)
- اجرای توسعه Next: ‏`npm --prefix next-app run dev` روی پورت ۳۱۰۰؛
  دیتابیس از همان متغیرهای محیطی روت (`DATABASE_URL` یا `SQL_*`) خوانده می‌شود
