@echo off
chcp 65001 >nul
echo ============================================================
echo   ساخت نسخه‌ی انتشار کافه‌بازار (AAB - مناسب رم ۸ گیگ)
echo ============================================================
echo.

if "%API_BASE_URL%"=="" (
    set /p API_BASE_URL="آدرس HTTPS بک‌اند را وارد کنید (مثلاً https://api.yourdomain.ir): "
)

if "%API_BASE_URL%"=="" (
    echo خطا: آدرس API_BASE_URL الزامی است.
    exit /b 1
)

echo.
echo [1/3] تحلیل کد (flutter analyze)...
call flutter analyze
if errorlevel 1 (
    echo خطا در تحلیل کد! ابتدا خطاها را برطرف کنید.
    exit /b 1
)

echo.
echo [2/3] اجرای تست‌های خودکار (flutter test)...
call flutter test
if errorlevel 1 (
    echo خطا در تست‌ها! ابتدا تست‌های ناموفق را برطرف کنید.
    exit /b 1
)

echo.
echo [3/3] ساخت خروجی AAB انتشار برای کافه‌بازار...
call flutter build appbundle --release --dart-define=API_BASE_URL=%API_BASE_URL%
if errorlevel 1 (
    echo خطا در ساخت فایل AAB! تنظیمات signing و Gradle را بررسی کنید.
    exit /b 1
)

echo.
echo ============================================================
echo   بیلد با موفقیت انجام شد!
echo   مسیر فایل انتشار برای پنل کافه‌بازار:
echo   build\app\outputs\bundle\release\app-release.aab
echo ============================================================
pause
