# راهنمای اجرای پروژه روی سیستم لوکال (ویندوز)

دو بخش روی سیستم شما اجرا می‌شود:

1. **بک‌اند سایت** (شاخه `arena/ejareh-site`) روی PostgreSQL — پورت ۴۰۰۰
2. **اپ فلاتر** (همین شاخه) روی شبیه‌ساز اندروید یا گوشی واقعی

> اگر فقط می‌خواهید سریع ظاهر اپ را ببینید، **بخش ۰ (حالت دمو)** را بزنید؛ نه دیتابیس لازم است نه بک‌اند.

---

## پیش‌نیازها

| ابزار | وضعیت |
|---|---|
| PostgreSQL + pgAdmin | ✅ دارید |
| VS Code + افزونه‌های Flutter و Dart | افزونه‌ها را از Marketplace نصب کنید |
| Flutter SDK | نصب نشده → از https://docs.flutter.dev/get-started/install/windows بگیرید و به PATH اضافه کنید، بعد `flutter doctor` |
| Node.js 18 به بالا | برای بک‌اند (از nodejs.org) |
| Android Studio | فقط اگر شبیه‌ساز اندروید می‌خواهید (SDK + AVD Manager)؛ با گوشی واقعی لازم نیست |

---

## بخش ۰ — اجرای سریع در حالت دمو (بدون بک‌اند)

```powershell
flutter pub get
flutter run --dart-define=DEMO_MODE=true
```

- کد ورود در حالت دمو: `123456`
- یا در VS Code از منوی Run and Debug پیکربندی «گوشی واقعی — حالت دمو / تست آفلاین (بدون بک‌اند)» را اجرا کنید (F5).

---

## بخش ۱ — ساخت دیتابیس با pgAdmin

1. مطمئن شوید سرویس PostgreSQL روشن است (در Services ویندوز: `postgresql-x64-*`).
2. pgAdmin را باز کنید → connect به سرور لوکال.
3. راست‌کلیک روی **Databases** → **Create Database…** → نام: `ejareh` → Save.
4. پسورد کاربر `postgres` را برای مرحله بعد نگه دارید.

---

## بخش ۲ — راه‌اندازی بک‌اند (شاخه سایت)

> ⚠️ شاخه سایت را در یک **پوشه جدا** کلون کنید؛ شاخه فعلی موبایل را عوض نکنید.

```powershell
mkdir C:\dev\ejareh-site
cd C:\dev\ejareh-site
git clone https://github.com/mehdikharaziasl67-bit/ejareh-marketplace.git .
git checkout arena/ejareh-site
npm install
copy .env.example .env
```

فایل `.env` را با ویرایشگر باز کنید و این مقادیر را بگذارید:

```ini
SQL_HOST=127.0.0.1
SQL_PORT=5432
SQL_USER=postgres
SQL_PASSWORD=<پسورد postgres در pgAdmin>
SQL_DB_NAME=ejareh
SQL_SSL=false
JWT_SECRET=<یک رشته تصادفی حداقل ۳۲ کاراکتری>
PORT=4000
```

> `PORT=4000` مهم است: پیش‌فرض سرور ۳۰۰۰ است ولی اپ موبایل روی ۴۰۰۰ تنظیم شده؛ با این خط هر دو منطبق می‌شوند.

بعد (ساخت جدول‌ها + داده نمونه + اجرای سرور):

```powershell
npm run db:push
npm run db:seed
npm run dev
```

سرور روی `http://localhost:4000` بالا می‌آید. تست سریع در مرورگر: `http://localhost:4000/api/marketplace`

---

## بخش ۲-ب — جایگزین: اجرای نسخه Next.js سایت (به‌جای Express)

بک‌اند Express (بخش ۲) و نسخه Next.js (`next-app/`) هر دو به **همان دیتابیس** وصل می‌شوند و قرارداد API یکسانی دارند؛ اپ موبایل روی هرکدام کار می‌کند. برای اجرای نسخه نکست:

```powershell
cd next-app
npm install
npm run build
# حالت production (standalone):
node .next/standalone/next-app/server.js
# حالت توسعه:
npm run dev        # روی پورت 3100
```

- نکات: متغیر `JWT_SECRET` (حداقل ۱۶ نویسه) **اجباری** است وگرنه سرور بالا نمی‌آید؛ خروجی production به‌صورت standalone است (`next start` کار نمی‌کند).
- برای اتصال اپ موبایل به نکست به‌جای Express: `--dart-define=API_BASE_URL=http://<IP>:3100` (یا در شبیه‌ساز `http://10.0.2.2:3100`).

---

## بخش ۳ — ورود به اپ در حالت لوکال (دستی، با pgAdmin)

سرویس پیامک (ملی‌پیامک) در لوکال تنظیم نشده، پس دکمه «دریافت کد» خطای ۵۰۳ می‌دهد. راه لوکال: کد را خودتان مستقیم در دیتابیس بسازید.

در pgAdmin روی دیتابیس `ejareh` راست‌کلیک → **Query Tool** و این کوئری را اجرا کنید
(`<JWT_SECRET>` دقیقاً همان مقدار داخل `.env` بک‌اند باشد):

```sql
INSERT INTO otp_codes (phone, code_hash, expires_at, attempts, consumed, created_at)
VALUES (
  '09123456789',
  encode(hmac('09123456789:123456', '<JWT_SECRET>', 'sha256'), 'hex'),
  now() + interval '10 minutes',
  0, false, now()
);
```

- اگر خطای `function hmac(...) does not exist` داد، اول این را اجرا کنید: `CREATE EXTENSION IF NOT EXISTS pgcrypto;`
- بعد در اپ با شماره `09123456789` و کد `123456` وارد شوید. هر بار که کد مصرف شد یا ۱۰ دقیقه گذشت، کوئری را دوباره اجرا کنید.

---

## بخش ۴ — اجرای اپ فلاتر متصل به بک‌اند

بار اول (ساخت پوشه‌های پلتفرم اندروید/iOS که در این شاخه نیستند):

```powershell
flutter create . --platforms=android,ios
flutter pub get
```

بعد برحسب دستگاه:

**الف) شبیه‌ساز اندروید** (آدرس پیش‌فرض اپ `10.0.2.2:4000` است و با `PORT=4000` بک‌اند جور درمی‌آید):

```powershell
flutter run
```

یا در VS Code پیکربندی «شبیه‌ساز اندروید — بک‌اند لوکال» و F5.

**ب) گوشی واقعی با USB** (پیشنهاد ساده):

```powershell
adb reverse tcp:4000 tcp:4000
flutter run
```

**ج) گوشی واقعی با Wi-Fi:**

```powershell
ipconfig   # آدرس IPv4 سیستم را بردارید، مثلاً 192.168.1.10
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:4000
```

در این حالت گوشی و سیستم باید روی **یک Wi-Fi** باشند و در فایروال ویندوز به Node.js اجازه عبور بدهید (وقتی برای اولین بار اجرا شد، پیام فایروال را Allow کنید).

---

## مشکلات رایج

| مشکل | راه‌حل |
|---|---|
| اپ به سرور وصل نمی‌شود (روی گوشی) | IP اشتباه، یا `PORT` بک‌اند ۴۰۰۰ نیست، یا فایروال Node را بلاک کرده |
| کد ورود رد می‌شود | کوئری بخش ۳ را زده‌اید؟ منقضی نشده (۱۰ دقیقه)؟ `JWT_SECRET` در pgAdmin با `.env` یکی است؟ |
| `flutter pub get` خطا می‌دهد | اینترنت/VPN را چک کنید؛ نسخه Dart باید ۳.x باشد (`sdk: '>=3.0.0 <4.0.0'`) |
| در شبیه‌ساز لیست خالی است | بک‌اند روشن است؟ `npm run db:seed` اجرا شده؟ `http://localhost:4000/api/marketplace` در مرورگر سیستم چک شود |
| خطای WebSocket در کنسول فلاتر | طبیعی است؛ Hot Restart با `R` بزنید |
