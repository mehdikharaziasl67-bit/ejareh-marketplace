import 'dart:convert';

/// الگوی ارسال عکس در سایت اجاره: بک‌اند اندپوینت آپلود ندارد؛ عکس‌ها به‌صورت
/// dataURL از نوع JPEG فشرده داخل همان بدنه‌ی JSON ارسال می‌شوند
/// (محدودیت سرور: هر تصویر حداکثر ۴۵۰٬۰۰۰ کاراکتر، آگهی حداکثر ۸ عکس).
/// عکس‌هایی که از `image_picker` با imageQuality گرفته می‌شوند معمولاً JPEG هستند.

/// حداکثر طول مجاز dataURL در سرور برای عکس آگهی و پروتکل‌ها
const int kMaxImageDataUrlChars = 450000;

/// حداکثر طول مجاز dataURL رسید کارت‌به‌کارت در سرور
const int kMaxReceiptDataUrlChars = 600000;

/// تبدیل بایت‌های تصویر (JPEG فشرده‌شده هنگام انتخاب) به dataURL قابل ارسال به سرور.
String jpegDataUrl(List<int> bytes, {int maxChars = kMaxImageDataUrlChars}) {
  if (bytes.isEmpty) {
    throw const FormatException('تصویر خالی است؛ عکس دیگری انتخاب کنید.');
  }
  final url = 'data:image/jpeg;base64,${base64Encode(bytes)}';
  if (url.length > maxChars) {
    throw const FormatException(
        'حجم یکی از تصاویر زیاد است؛ لطفاً عکس سبک‌تری انتخاب کنید.');
  }
  return url;
}

/// آیا رشته‌ی داده‌شده یک dataURL تصویری معتبر است؟
bool isImageDataUrl(String? value) {
  if (value == null) return false;
  return value.startsWith('data:image/');
}

/// استخراج بایت‌های تصویر از یک dataURL (برای نمایش محلی)
List<int>? imageDataUrlBytes(String value) {
  final comma = value.indexOf(',');
  if (comma < 0) return null;
  try {
    return base64Decode(value.substring(comma + 1));
  } catch (_) {
    return null;
  }
}
