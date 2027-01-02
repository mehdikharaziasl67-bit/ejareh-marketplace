/// تنظیمات زمان کامپایل (--dart-define) برای اجرا، تست و انتشار در کافه‌بازار.
///
/// نمونه‌های اجرا روی گوشی واقعی در VS Code / ترمینال:
///   1) تست آفلاین بدون بک‌اند:
///      flutter run --dart-define=DEMO_MODE=true
///   2) اتصال به بک‌اند لوکال روی Wi-Fi مشترک (پورت ۳۰۰۰ — آی‌پی LAN کامپیوتر
///      ممکن است عوض شود، پس همیشه با فلگ تزریق کنید، نه هاردکد):
///      flutter run --dart-define=API_BASE_URL=http://192.168.x.x:3000
///      قبلش با مرورگر گوشی تست کنید: GET http://192.168.x.x:3000/api/health
///      باید {"ok":true,"db":"connected"} برگرداند.
///   3) انتشار روی کافه‌بازار (AAB):
///      flutter build appbundle --release --dart-define=API_BASE_URL=https://api.yourdomain.ir
///
/// مقدار پیش‌فرض امن (بدون فلگ): فقط روی امولاتور اندروید کار می‌کند
/// (10.0.2.2 به میزبان لوکال اشاره دارد) و روی گوشی واقعی بدون فلگ
/// به سرور لوکال وصل نمی‌شود — برای گوشی واقعی حتماً --dart-define بدهید.
const String kApiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://10.0.2.2:3000',
);

/// حالت دمو / تست آفلاین (بدون نیاز به روشن کردن بک‌اند Node.js یا دیتابیس).
/// هنگام بیلد نهایی کافه‌بازار حتماً خاموش (پیش‌فرض false) باشد.
const bool kDemoMode = bool.fromEnvironment('DEMO_MODE', defaultValue: false);

/// فاصلهٔ مجاز ارسال مجدد کد تأیید ورود، سمت کاربر (ثانیه).
/// پیش‌فرض تولید: ۱۲۰ ثانیه. در دورهٔ توسعه (تست مکرر ورود با شمارهٔ خودتان)
/// با فلگ زیر کوتاه‌تر شود:
///   --dart-define=OTP_RESEND_COOLDOWN_SECONDS=15
/// سقف تعداد درخواست در ساعت و اعتبار کد سمت سرور اعمال می‌شود؛ مقادیر
/// توسعه/تولید سرور در RELEASE_PLAN_V1_FA.md (بخش ب۴) آمده است.
const int kOtpResendCooldownSeconds = int.fromEnvironment(
  'OTP_RESEND_COOLDOWN_SECONDS',
  defaultValue: 120,
);

/// آدرس سرور کاشی نقشه‌ی OSM (پیش‌فرض: سرور رسمی OSM؛ هاست قبلی tile.openstreetmap.ir
/// روی شبکه‌های فعلی DNS پاسخ نمی‌داد و کاشی‌ها لود نمی‌شدند. برای برگشت به آینه دیگر:
/// --dart-define=OSM_TILE_URL=https://…/{z}/{x}/{y}.png)
const String kOsmTileUrl = String.fromEnvironment(
  'OSM_TILE_URL',
  defaultValue: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
);

/// آدرس سرویس جستجوی خیابان/محله (Nominatim).
const String kNominatimBaseUrl = String.fromEnvironment(
  'NOMINATIM_BASE_URL',
  defaultValue: 'https://nominatim.openstreetmap.org/search',
);

/// آدرس صفحه‌ی وب سیاست حریم خصوصی (در صورت داشتن صفحه در سایت).
const String kPrivacyPolicyUrl = String.fromEnvironment(
  'PRIVACY_POLICY_URL',
  defaultValue: '',
);

/// ایمیل پشتیبانی نمایش‌داده‌شده در صفحه‌ی قوانین و حریم خصوصی.
const String kSupportEmail = String.fromEnvironment(
  'SUPPORT_EMAIL',
  defaultValue: 'support@ejareh.ir',
);
