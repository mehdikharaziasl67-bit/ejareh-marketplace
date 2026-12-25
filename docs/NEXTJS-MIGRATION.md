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

### فاز ۳ — صفحات لاگینی

- تبدیل state سراسری `App.tsx` ‏(روتینگ دستی، کش مارکت‌پلیس، نخ‌های
  گفتگو، نوتیفیکیشن‌ها) به layout/providerهای Next
- انتقال ویوهای `DashboardView`، ‏`MessagesView`، ‏`ListingWizardView`،
  `ProductDetailView` و `AdminConsoleView` به Client Component با
  `next/navigation` به‌جای `navigate()` دستی

### فاز ۴ — بقیه APIها

| ماژول Express | اندپوینت | وضعیت |
|---|---|---|
| `public.ts` | ۸ | انجام (health، سئو، هر ۵ اندپوینت JSON) |
| `auth.ts` | ۶ | انجام (OTP، خروج، خروج کامل، `GET/PATCH /api/me`) |
| `listings.ts` | ۷ | در انتظار فاز ۴ |
| `requests.ts` | ۱۴ | در انتظار فاز ۴ |
| `billing.ts` | ۶ | در انتظار فاز ۴ (شامل callback درگاه‌ها) |
| `admin.ts` | ۲۸ | در انتظار فاز ۴ |

### فاز ۵ — برابری و قطع نسخه قدیمی

- انتقال `scripts/smoke-test.ts` به سرور Next و سبز شدن کامل آن
- بازنویسی `Dockerfile` برای خروجی standalone ‏Next
- حذف `server.ts`، Vite و ورودی قدیمی پس از برابری کامل (۶۹ اندپوینت +
  همه ویوها)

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
