# ============================================================================
#  خروجی گرفتن از ساختار دیتابیس «اجاره» (فقط ساختار، بدون داده و بدون رمز)
#  اجرا در PowerShell از ریشه‌ی پروژه:
#      .\scripts\dump-db-schema.ps1
#  خروجی: db-schema-export.sql
# ============================================================================
param(
  [string]$DatabaseUrl = $env:DATABASE_URL,
  [string]$OutFile = "db-schema-export.sql"
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($DatabaseUrl)) {
  Write-Host "DATABASE_URL تنظیم نشده است." -ForegroundColor Yellow
  Write-Host "مثال:" -ForegroundColor Yellow
  Write-Host '  $env:DATABASE_URL = "postgresql://ejareh_user:YOUR_PASSWORD@localhost:5432/ejareh_marketplace"' -ForegroundColor Cyan
  Write-Host "سپس دوباره اجرا کنید: .\scripts\dump-db-schema.ps1" -ForegroundColor Yellow
  exit 1
}

$psql = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psql) {
  Write-Host "دستور psql پیدا نشد." -ForegroundColor Yellow
  Write-Host "پوشه‌ی bin نصب PostgreSQL را به PATH اضافه کنید (مثلاً C:\Program Files\PostgreSQL\16\bin)." -ForegroundColor Yellow
  Write-Host "یا این کوئری را در pgAdmin / DBeaver اجرا و خروجی را ذخیره کنید:" -ForegroundColor Cyan
  Write-Host @"
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;
"@ -ForegroundColor Gray
  exit 1
}

Write-Host "در حال گرفتن ساختار دیتابیس..." -ForegroundColor Cyan
& psql $DatabaseUrl --schema-only --no-owner --no-privileges -f /dev/null 2>$null | Out-Null

# pg_dump امن‌ترین راه برای گرفتن ساختار است
$pgDump = Get-Command pg_dump -ErrorAction SilentlyContinue
if ($pgDump) {
  & pg_dump $DatabaseUrl --schema-only --no-owner --no-privileges --file $OutFile
} else {
  # اگر pg_dump نبود، فقط لیست جدول‌ها و ستون‌ها را می‌گیریم
  & psql $DatabaseUrl -A -F "|" -c "SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position;" | Out-File -Encoding utf8 $OutFile
}

if (Test-Path $OutFile) {
  $size = (Get-Item $OutFile).Length
  Write-Host "انجام شد: $OutFile ($size بایت)" -ForegroundColor Green
  Write-Host "این فایل فقط ساختار جدول‌ها را دارد (بدون داده و بدون رمز) و برای مقایسه با docs/db/WEBSITE_SCHEMA_FA.md مناسب است." -ForegroundColor Green
} else {
  Write-Host "خروجی ساخته نشد. مقدار DATABASE_URL و دسترسی دیتابیس را بررسی کنید." -ForegroundColor Red
  exit 1
}
