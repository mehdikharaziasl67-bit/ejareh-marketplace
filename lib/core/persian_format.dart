import 'package:flutter/services.dart';

/// تبدیل ارقام و جداکننده‌های هزارگان فارسی
const _persianDigits = '۰۱۲۳۴۵۶۷۸۹';
const _arabicIndicDigits = '٠١٢٣٤٥٦٧٨٩';

String toPersianDigits(String input) {
  final sb = StringBuffer();
  for (final ch in input.split('')) {
    final i = _latinIndexOf(ch);
    if (i >= 0) {
      sb.write(_persianDigits[i]);
    } else {
      sb.write(ch);
    }
  }
  return sb.toString();
}

String toLatinDigits(String input) {
  final sb = StringBuffer();
  for (final ch in input.split('')) {
    final i = _latinIndexOf(ch);
    sb.write(i >= 0 ? i.toString() : ch);
  }
  return sb.toString();
}

int _latinIndexOf(String ch) {
  final p = _persianDigits.indexOf(ch);
  if (p >= 0) return p;
  final a = _arabicIndicDigits.indexOf(ch);
  if (a >= 0) return a;
  if (ch.length == 1) {
    final c = ch.codeUnitAt(0);
    if (c >= 48 && c <= 57) return c - 48;
  }
  return -1;
}

bool isPersianDigit(String ch) =>
    ch.length == 1 && _persianDigits.contains(ch);

/// عدد صحیح با جداکننده هزارگان فارسی «۶۵۰٬۰۰۰»
String formatWithSeparator(int value) {
  final s = value.abs().toString();
  final buf = StringBuffer();
  for (int i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) buf.write('٬');
    buf.write(s[i]);
  }
  return toPersianDigits((value < 0 ? '-' : '') + buf.toString());
}

/// «۶۵۰٬۰۰۰ تومان»
String formatToman(int? value) => value == null ? '—' : '${formatWithSeparator(value)} تومان';

/// درصد فارسی: ۵ → «۵٪»، ۳٫۵ → «۳٫۵٪»، null → «—»
String formatPercent(double? value) {
  if (value == null) return '—';
  final s = value == value.truncateToDouble()
      ? value.toInt().toString()
      : value.toString();
  return '${toPersianDigits(s).replaceAll('.', '٫')}٪';
}

/// متن خام فیلد را به عدد صحیح تبدیل می‌کند (پذیرش کیبورد فارسی/عربی/انگلیسی)
int? parsePersianNumber(String input) {
  final latin = toLatinDigits(input).replaceAll(RegExp(r'[٬,\s]'), '');
  if (latin.isEmpty) return null;
  return int.tryParse(latin);
}

/// فیلد ورودی زنده: اعداد فارسی را با جداکننده ٬ نمایش می‌دهد
/// ولی مقدار واقعی همیشه در دسترس است: استفاده از parsePersianNumber.
class PersianNumberFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    if (newValue.text.isEmpty) return newValue;
    final latin = toLatinDigits(newValue.text);
    // فقط ارقام را نگه می‌داریم
    final digits = latin.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.isEmpty) {
      return const TextEditingValue(
        text: '',
        selection: TextSelection.collapsed(offset: 0),
      );
    }
    final value = int.parse(digits);
    final formatted = formatWithSeparator(value);
    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: formatted.length),
    );
  }
}

/// نرمال‌سازی کد رهگیری بانکی به ASCII خالص (ارقام + حروف بزرگ)
String normalizeTrackingRef(String input) {
  var s = toLatinDigits(input)
      .toUpperCase()
      .replaceAll(RegExp(r'[\s\-_]'), '');
  return s;
}

enum TrackingRefError { tooShort, tooLong, repeated, sequential, invalidChars }

/// اعتبارسنجی کد رهگیری پرداخت (۶ تا ۲۴ رقم/حرف) — الگوهای تکراری
/// (مثل 111111) و ترتیبی (مثل 123456) را رد می‌کند.
TrackingRefError? validateTrackingRef(String raw) {
  var s = normalizeTrackingRef(raw);
  if (s.length < 6) return TrackingRefError.tooShort;
  if (s.length > 24) return TrackingRefError.tooLong;
  if (!RegExp(r'^[0-9A-Z]+$').hasMatch(s)) return TrackingRefError.invalidChars;

  final digits = s.replaceAll(RegExp(r'[^0-9]'), '');
  if (digits.length == s.length) {
    // همه‌تکراری؟  111111111
    if (RegExp(r'^(\d)\1+$').hasMatch(digits)) return TrackingRefError.repeated;
    // ترتیبی صعودی/نزولی؟  123456 / 654321
    bool seqUp = true, seqDown = true;
    for (int i = 1; i < digits.length; i++) {
      if (int.parse(digits[i]) - int.parse(digits[i - 1]) != 1) seqUp = false;
      if (int.parse(digits[i - 1]) - int.parse(digits[i]) != 1) seqDown = false;
    }
    if (seqUp || seqDown) return TrackingRefError.sequential;
  }
  return null;
}

String trackingRefErrorMessage(TrackingRefError e) {
  switch (e) {
    case TrackingRefError.tooShort:
      return 'کد رهگیری باید حداقل ۶ رقم باشد.';
    case TrackingRefError.tooLong:
      return 'کد رهگیری نباید بیشتر از ۲۴ کاراکتر باشد.';
    case TrackingRefError.repeated:
      return 'کد رهگیری تکراری (مثل ۱۱۱۱۱۱) معتبر نیست.';
    case TrackingRefError.sequential:
      return 'کد رهگیری ترتیبی (مثل ۱۲۳۴۵۶) معتبر نیست.';
    case TrackingRefError.invalidChars:
      return 'کد رهگیری فقط می‌تواند شامل ارقام و حروف انگلیسی باشد.';
  }
}

/// اعتبارسنجی کد ملی ایران (۱۰ رقم با رقم کنترلی)
bool isValidNationalCode(String raw) {
  final s = toLatinDigits(raw.trim());
  if (!RegExp(r'^\d{10}$').hasMatch(s)) return false;
  if (RegExp(r'^(\d)\1{9}$').hasMatch(s)) return false; // همه یک رقم
  final check = int.parse(s[9]);
  int sum = 0;
  for (int i = 0; i < 9; i++) {
    sum += int.parse(s[i]) * (10 - i);
  }
  final r = sum % 11;
  final expected = r < 2 ? r : 11 - r;
  return check == expected;
}

/// اعتبارسنجی شماره موبایل ایران ۰۹xxxxxxxxx
bool isValidIranPhone(String raw) {
  final s = toLatinDigits(raw.trim()).replaceAll(RegExp(r'[\s\-]'), '');
  return RegExp(r'^09\d{9}$').hasMatch(s);
}

/// چهار رقم آخر کارت — نباید ۰۰۰۰ باشد
bool isValidCardLast4(String raw) {
  final s = toLatinDigits(raw.trim());
  return RegExp(r'^\d{4}$').hasMatch(s) && s != '0000';
}

/// نام و نام‌خانوادگی صاحب کارت: حداقل ۳ حرف، فقط حروف فارسی/لاتین و فاصله
bool isValidPayerName(String raw) {
  final s = raw.trim();
  if (s.length < 3) return false;
  return RegExp(r'^[آ-یA-Za-z\s\u200c]+$').hasMatch(s);
}

/// خلاصه مبلغ برای پیش‌نمایش (مثلاً «۱٬۲۵۰٬۰۰۰ تومان»)
String compactTomanPreview(int? amount) => formatToman(amount ?? 0);
