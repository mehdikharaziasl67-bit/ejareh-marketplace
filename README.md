# اجاره — بازار آنلاین اجاره وسایل، خودرو و املاک (Flutter)

اپلیکیشن موبایل «اجاره»: یک بازارچه‌ي همتا‌به‌همتا (P2P) برای اجاره **تجهیزات، دوربین، ابزار، خودرو، املاک، وسایل کمپینگ و رویدادها** در ایران.

- ۱۰۰٪ فارسی (fa-IR) و راست‌به‌چپ با فونت **Vazirmatn**
- اعداد فارسی + تومان در کل رابط، تبدیل خودکار کیبوردهای فارسی/عربی/لاتین
- تاریخ **جلالی** واقعی (تبدیل جی.دی.ان‌محور) برای همه‌ی تاریخ‌ها
- طراحی Material 3 با **تم روشن/تیره پایدار**
- اتصال به **REST API بک‌اند موجود** (Node.js + Express + PostgreSQL)

> این ریپو فقط کد منبع اپ Flutter است؛ بک‌اند جداگانه مستقر می‌شود.

---

## امکانات کلیدی

### برای اجاره‌گیرنده / مالک عادی (۵ تب)

| تب | امکانات |
|---|---|
| **خانه** | جستجوی سریع با نام شهر/محله، ۱۰ دسته‌بندی، ریل آگهی‌های پله/نردبان، تازه‌ترین‌ها، شهرهای پرطرفدار، راهنماهای CMS، نشان «۰٪ کمیسیون اجاره‌گیرنده» |
| **جستجو** | فیلتر کامل: واحد (روزانه/هفتگی/ماهانه)، دسته، استان/شهر، بازه‌ی قیمت، مالک احرازشده، تحویل فوری + مرتب‌سازی «پله اول / جدیدترین / ارزان‌ترین / بیشترین امتیاز» |
| **ثبت آگهی** | ویزارد ۷ مرحله‌ای با ذخیره‌ی پیش‌نویس: دسته → مشخصات فنی تطبیقی → عکس (تا ۸ تصویر، فشرده‌سازی JPEG) → قیمت + پیش‌نمایش هزینه → موقعیت (۳۱ استان/۱۴۳ شهر، چیپ محله‌های تهران، GPS با هشدار VPN/خارج‌ازکشور، نقشه‌ی OSM، تحویل) → قوانین (لغو، تضمین، جریمه دیرکرد ۱×–۳×) → پیش‌نمایش و انتشار |
| **پیام‌ها** | گفتگوی مستقیم در بستر هر آگهی با نشان خوانده‌نشده |
| **حساب من** | نمای کلی آماری، آگهی‌های من (توقف/فعال، تمدید، پله، فوری، ارسال مجدد، حذف)، درخواست‌های دریافتی/ارسالی، تاریخچه، صورت‌حساب، علاقه‌مندی‌ها، اعلان‌ها، پروفایل + **احراز هویت (KYC)** |

### ۵ لایه‌ی اعتماد اجاره

1. **KYC** — کد ملی با رقم کنترلی + ۴ رقم آخر کارت بانکی (`POST /api/me/kyc`)
2. **درخواست اجاره** با تاریخ و مبلغ دقیق (`POST /api/requests`)
3. **تایید مالک** و تغییر وضعیت: در انتظار → تایید شده → در حال اجاره → پایان‌یافته/لغو شده (`PATCH /api/requests/:id/status`)
4. **پروتکل تحویل** — چک‌لیست + عکس قبل از تحویل + کد قرارداد (وضعیت آگهی به «در حال اجاره» می‌رود)
5. **پروتکل بازگشت** — چک‌لیست + عکس + وضعیت کالا + **محاسبه‌ی خودکار جریمه دیرکرد**؛ سپس امتیازدهی دوطرفه

### پرداخت‌ها و درآمد سامانه

- هزینه‌ی ثبت آگهی، نردبان، پله، آگهی فوری، تمدید، بسته‌های پرو (۱۰ آگهی) و آژانسی (۳۵ آگهی)
- کدهای تخفیف و پروموشن‌های عمومی (`GET /api/promos/active`، `POST /api/billing/validate-coupon`)
- اگر درگاه آنلاین (زرین‌پال/زیبال) در تنظیمات فعال باشد: هدایت به درگاه و بازگشت با deep-link (`?payment=success|failed|cancelled&order=...`)؛ در غیر این صورت فاکتور در «صورت‌حساب» با شمارهٔ کارت رسمی + دکمه‌ی کپی نمایش داده می‌شود
- **ضدفاک کارت‌به‌کارت**: کد رهگیری ۶–۲۴ کاراکتر ASCII (تکراری/ترتیبی رد می‌شود)، ۴ رقم آخر ≠ ۰۰۰۰، نام صاحب کارت ≥ ۳ حرف، رسید ≤ ۴۰۰KB (JPEG/PNG/WebP)، حداکثر ۳ تلاش، هرگز خودکار فعال نمی‌شود؛ تایید فقط از طریق پنل مدیریت سایت

### مدیریت سامانه (پنل ادمین سایت)

این اپلیکیشن **۱۰۰٪ کاربرمحور** (مناسب انتشار عمومی در کافه‌بازار) است و به یک دیتابیس مشترک با سایت «اجاره» متصل می‌شود. تمامی امور مدیریتی (تایید/رد آگهی‌ها، بررسی رسیدها، تایید KYC، لیست سیاه، تعرفه‌ها، پیامک و محتوای CMS) از طریق **پنل ادمین سایت** مدیریت شده و بدون تأخیر در اپلیکیشن کاربران اعمال می‌شود.

---

## پیش‌نیازها

- **Flutter SDK ≥ 3.0** (Dart ≥ 3) — [Flutter docs](https://docs.flutter.dev/get-started/install)
- Android: Android Studio / SDK 34 + JDK 17
- iOS: macOS + Xcode 15+ (برای گواهی امضا و دیپلوی)
- (اختیاری) بک‌اند Node.js محلی روی پورت ۴۰۰۰

## اجرا و بیلد

```bash
# 1) پوشه‌ی پلتفرم را یک‌بار بسازید (فایل‌های اندروید/iOS این ریپو هنوز ثبت نشده‌اند)
flutter create --platforms=android,ios --project-name ejareh_marketplace .

# 2) وابستگی‌ها
flutter pub get

# 3) تحلیل استاتیک + تست‌ها
flutter analyze
flutter test

# 4) اجرا (روی امولاتور Android، localhost به‌صورت خودکار 10.0.2.2 است)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000
# روی گوشی واقعی با وای‌فای مشترک:
# flutter run -d <device> --dart-define=API_BASE_URL=http://192.168.x.x:3000

# 5) بیلد APK انتشار
flutter build apk --release --dart-define=API_BASE_URL=https://api.example.com
# خروجی: build/app/outputs/flutter-apk/app-release.apk

# 6) بیلد iOS (روی macOS)
flutter build ios --release --dart-define=API_BASE_URL=https://api.example.com
# سپس با Xcode آرشیو کنید: Product → Archive
```

**نکته‌ی اندروید:** مجوز اینترنت در `android/app/src/main/AndroidManifest.xml` اضافه شده است:
```xml
<uses-permission android:name="android.permission.INTERNET"/>
```
برای نقشه‌ی OSM و deep-link درگاه به `AndroidManifest` بخش‌های intent-filter و برای iOS به `Info.plist` هم‌تراز `CFBundleURLSchemes` (مثلاً `ejareh`) نیاز خواهید داشت.

## اتصال به بک‌اند

آدرس پایه‌ی API با `--dart-define=API_BASE_URL=...` تزریق می‌شود؛ مقدار پیش‌فرض `http://10.0.2.2:4000` (امولاتور اندروید به میزبان محلی) است. همه‌ی پاسخ‌ها دفاعی پارس می‌شوند تا در برابر تغییرات کوچک بک‌اند مقاوم باشند (snake_case ↔ camelCase، اعداد با ارقام فارسی و جداکننده «٬»).

خطاهای شبکه به فارسی نگاشت می‌شوند و یک‌بار با تأخیر ۴۰۰ms تلاش مجدد انجام می‌شود (`lib/api/api_client.dart`). توکن JWT در `shared_preferences` نگهداری می‌شود و برای همه‌ی درخواست‌های غیرعمومی با هدر `Authorization: Bearer` ارسال می‌گردد.

### خلاصه‌ی قرارداد REST

```
GET  /api/health                         GET  /api/marketplace
GET  /api/monetization/settings          GET  /api/promos/active
GET  /api/cms                            POST /api/auth/otp/request   POST /api/auth/otp/verify
POST /api/auth/google                    POST /api/auth/logout         POST /api/auth/logout-all
GET  /api/me                             PATCH /api/me                 POST /api/me/kyc
GET  /api/notifications                  PATCH /api/notifications/:id/read   POST /api/notifications/read-all
GET  /api/conversations                  POST /api/conversations       GET/POST .../messages
GET  /api/favorites                      POST /api/favorites/toggle
GET  /api/listings/:id/reviews           POST /api/listings/:id/reviews
POST /api/listings                       PATCH /api/listings/:id       DELETE /api/listings/:id
POST /api/requests                       PATCH /api/requests/:id/status
POST /api/requests/:id/handover|return|extension|reminder
GET  /api/billing                        POST /api/orders              POST /api/billing/validate-coupon
POST /api/orders/:id/tracking            POST /api/payments/initiate   (درگاه آنلاین)
```

### دیتابیس مشترک با وب‌سایت

اپلیکیشن موبایل هرگز مستقیماً به PostgreSQL وصل نمی‌شود (قرار دادن رمز دیتابیس در APK، کل داده‌های کاربران را در معرض خطر قرار می‌دهد)؛ همه‌ی ارتباط از طریق HTTPS با API وب‌سایت انجام می‌شود و هم‌خوانی داده‌ها با «یکسان بودن جداول + یکسان بودن پاسخ JSON» تضمین می‌گردد.

- [`docs/db/CONTRACT_FA.md`](docs/db/CONTRACT_FA.md) — نقشه‌ی کامل «اندپوینت ← جدول ← فیلد» برای تطبیق دیتابیس سایت با اپ
- [`docs/db/WEBSITE_SCHEMA_FA.md`](docs/db/WEBSITE_SCHEMA_FA.md) — نقشه‌ی ۲۳ جدول سایت (از `src/db/schema.ts`) به اپ و تصمیم‌های باز
- [`scripts/dump-db-schema.ps1`](scripts/dump-db-schema.ps1) — گرفتن خروجی ساختار دیتابیس فعلی (بدون داده و بدون رمز) برای مقایسه

## ساختار کد

```
lib/
├── api/            # ApiClient (توکن، retry، خطای فارسی) + EjarehApi (کل قرارداد کاربر)
├── app/            # EjarehTheme (Material 3 روشن/تیره، RTL)
├── core/           # app_config، demo_data، jalali، persian_format، iran_locations، categories
├── models/         # json_helpers (پارس دفاعی) + مدل‌های تایپ‌شده
├── providers/      # state management با provider: auth، marketplace، wizard، billing، chat، ...
├── screens/        # home، search، listing_detail، wizard (۷ مرحله)، messages، billing،
│                   # dashboard (۸ تب حساب من)، requests (پروتکل‌های تحویل/بازگشت)، legal (حریم خصوصی)
├── widgets/        # ListingCard، JalaliRangePicker، OsmMapPicker، VerifiedBadge، ...
└── main.dart       # MultiProvider + AuthGate (ورود → MainShell کاربرمحور)
test/               # تست‌های واحد (جلالی، فرمت اعداد، پارس مدل) + ویجت
```

## تست‌ها

```bash
flutter test
```

- `test/core/jalali_test.dart` — تبدیل دوطرفه در بازه‌ای ۲۵۰+ روزه، مبنای جی.دی.ان، سال نو ۱۴۰۴
- `test/core/persian_format_test.dart` — ارقام فارسی/عربی/لاتین، جداکننده هزارگان، کد رهگیری ضدفاک، کد ملی با رقم کنترلی، موبایل و ۴ رقم کارت
- `test/models/models_test.dart` — پارس دفاعی Listing/Request/Order/AppUser/MarketplaceData/CmsContent/Settings
- `test/widgets/widgets_test.dart` — رندر RTL ویجت‌های کلیدی

## محدودیت‌ها و نکات شناخته‌شده

- این ریپو برای `flutter create` اولیه (فایل‌های `android/` و `ios/`) منتظر ماشین شماست؛ آیکون و نام نمایشی اپ را از `android/app/src/main/AndroidManifest.xml` و `ios/Runner/Info.plist` تنظیم کنید (نام نمایشی پیشنهادی: «اجاره»).
- پنل مدیریت به‌طور کامل از اپلیکیشن موبایل حذف شده است؛ مدیریت آگهی‌ها، کاربران، KYC، مالی و تنظیمات از طریق پنل ادمین سایت انجام می‌شود.
- عمق خطایابی پرداخت: کد رهگیری هرگز دوباره فعال‌سازی خودکار انجام نمی‌دهد؛ امنیت فاکتورها فقط با تایید انسانی در پنل مدیریت سایت تضمین می‌شود.

## اجرا روی گوشی واقعی، سیستم ۸ گیگ رم و انتشار در کافه‌بازار

- راهنمای کامل گام‌به‌گام (بدون Android Studio و بدون شبیه‌ساز، با VS Code و گوشی واقعی): [`GUIDE_CAFEBAZAAR_FA.md`](GUIDE_CAFEBAZAAR_FA.md)
- اجرای فوری در حالت دمو / آفلاین روی گوشی واقعی (بدون نیاز به بک‌اند):
  ```bash
  flutter run --dart-define=DEMO_MODE=true
  ```
- تنظیمات بهینه‌ی Gradle برای سیستم ۸ گیگ رم و اسکریپت ساخت خروجی AAB کافه‌بازار در پوشه‌ی `scripts/` قرار دارند.
