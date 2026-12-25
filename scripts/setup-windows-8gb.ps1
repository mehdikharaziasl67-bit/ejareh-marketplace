# اسکریپت راه‌اندازی سبک ویندوز (رم ۸ گیگ + بدون Android Studio و بدون شبیه‌ساز)
# اجرا در PowerShell داخل ریشه‌ی پروژه:
#   powershell -ExecutionPolicy Bypass -File .\scripts\setup-windows-8gb.ps1

$ErrorActionPreference = "Stop"

Write-Host "=== 1) بررسی نصب Flutter ===" -ForegroundColor Cyan
if (-not (Get-Command flutter -ErrorAction SilentlyContinue)) {
    Write-Host "خطا: دستور flutter در PATH پیدا نشد. ابتدا Flutter SDK را در C:\src\flutter نصب و به PATH اضافه کنید." -ForegroundColor Red
    exit 1
}
flutter --version

Write-Host "`n=== 2) تنظیم gradle.properties بهینه برای رم ۸ گیگ ===" -ForegroundColor Cyan
$gradleDir = Join-Path $env:USERPROFILE ".gradle"
$gradleFile = Join-Path $gradleDir "gradle.properties"
New-Item -ItemType Directory -Force -Path $gradleDir | Out-Null
if (Test-Path $gradleFile) {
    $backup = "$gradleFile.bak"
    Copy-Item $gradleFile $backup -Force
    Write-Host "نسخه‌ی پشتیبان فایل قبلی در $backup ذخیره شد." -ForegroundColor Yellow
}
Copy-Item ".\scripts\gradle.properties.8gb" $gradleFile -Force
Write-Host "فایل $gradleFile با موفقیت برای رم ۸ گیگ تنظیم شد." -ForegroundColor Green

Write-Host "`n=== 3) بررسی یا ساخت پوشه‌ی android در پروژه ===" -ForegroundColor Cyan
if (-not (Test-Path ".\android")) {
    Write-Host "پوشه‌ی android یافت نشد؛ در حال ساخت با flutter create..." -ForegroundColor Yellow
    flutter create --platforms=android --project-name ejareh_marketplace .
} else {
    Write-Host "پوشه‌ی android از قبل موجود است." -ForegroundColor Green
}

Write-Host "`n=== 4) دریافت وابستگی‌ها و تست‌های پایه ===" -ForegroundColor Cyan
flutter pub get
flutter analyze
flutter test

Write-Host "`n=== 5) بررسی وضعیت Flutter و گوشی متصل (USB Debugging) ===" -ForegroundColor Cyan
flutter doctor -v
Write-Host "`nدستگاه‌های متصل:" -ForegroundColor Cyan
flutter devices

Write-Host "`n=== راه‌اندازی اولیه کامل شد! ===" -ForegroundColor Green
Write-Host "برای اجرای فوری روی گوشی واقعی بدون نیاز به بک‌اند:" -ForegroundColor Yellow
Write-Host "  flutter run --dart-define=DEMO_MODE=true"
