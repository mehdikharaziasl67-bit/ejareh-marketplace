import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/core/persian_format.dart';

void main() {
  group('ارقام فارسی/لاتین', () {
    test('تبدیل لاتین به فارسی و برعکس', () {
      expect(toPersianDigits('1234567890'), '۱۲۳۴۵۶۷۸۹۰');
      expect(toLatinDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
      expect(toLatinDigits('٠١٢٣٤٥٦٧٨٩'), '0123456789'); // ارقام عربی-هندی
      expect(toPersianDigits('شماره 0912'), 'شماره ۰۹۱۲');
    });

    test('ترکیب ارقام فارسی با جداکننده هزارگان', () {
      expect(formatWithSeparator(1250000), '۱٬۲۵۰٬۰۰۰');
      expect(formatWithSeparator(0), '۰');
      expect(formatToman(null), '—');
      expect(formatToman(650000), '۶۵۰٬۰۰۰ تومان');
      expect(formatPercent(null), '—');
      expect(formatPercent(5), '۵٪');
      expect(formatPercent(0), '۰٪');
      expect(formatPercent(3.5), '۳٫۵٪');
    });

    test('parsePersianNumber کیبورد فارسی و عربی و لاتین را می‌خواند', () {
      expect(parsePersianNumber('۱۲۳٬۰۰۰'), 123000);
      expect(parsePersianNumber('123000'), 123000);
      expect(parsePersianNumber('۱۲۳۰۰۰'), 123000);
      expect(parsePersianNumber(''), isNull);
      expect(parsePersianNumber('abc'), isNull);
    });
  });

  group('اعتبارسنجی کد رهگیری بانکی', () {
    test('کدهای سالم پذیرفته می‌شوند', () {
      expect(validateTrackingRef('508732194065'), isNull); // غیرترتیبی و غیرتکراری
      expect(validateTrackingRef('999000111222'), isNull);
      expect(validateTrackingRef('abc123456'), isNull);
    });

    test('بیش از حد کوتاه/بلند رد می‌شود', () {
      expect(validateTrackingRef('12345'), TrackingRefError.tooShort);
      expect(validateTrackingRef('1' * 25), TrackingRefError.tooLong);
    });

    test('تکراری و ترتیبی رد می‌شود', () {
      expect(validateTrackingRef('1111111'), TrackingRefError.repeated);
      expect(validateTrackingRef('123456'), TrackingRefError.sequential);
      expect(validateTrackingRef('654321'), TrackingRefError.sequential);
    });

    test('کاراکترهای غیرمجاز رد می‌شود', () {
      expect(validateTrackingRef('12#45@67'), TrackingRefError.invalidChars);
      expect(validateTrackingRef('12 45 67'), isNull); // فاصله حذف می‌شود
    });
  });

  group('اعتبارسنجی کد ملی', () {
    test('کدهای معتبر با رقم کنترلی درست', () {
      expect(isValidNationalCode('0010497056'), isTrue);
      expect(isValidNationalCode('2120000018'), isTrue);
      expect(isValidNationalCode('3501234538'), isTrue);
    });

    test('رقم کنترلی غلط و الگوهای غیرمجاز رد می‌شود', () {
      expect(isValidNationalCode('0010497057'), isFalse); // رقم کنترلی اشتباه
      expect(isValidNationalCode('1111111111'), isFalse);
      expect(isValidNationalCode('123'), isFalse);
      expect(isValidNationalCode('۱۲۳۴۵۶۷۸۹۰'), isFalse); // طول ۹؟ بررسی: ۱۰ رقم فارسی است اما کنترلی اشتباه است
    });
  });

  group('اعتبارسنجی موبایل و کارت', () {
    test('موبایل ایران', () {
      expect(isValidIranPhone('09123456789'), isTrue);
      expect(isValidIranPhone('۰۹۱۲۳۴۵۶۷۸۹'), isTrue);
      expect(isValidIranPhone('08123456789'), isFalse);
      expect(isValidIranPhone('0912345678'), isFalse);
    });

    test('۴ رقم آخر کارت', () {
      expect(isValidCardLast4('1234'), isTrue);
      expect(isValidCardLast4('۰۰۰۰'), isFalse);
      expect(isValidCardLast4('0000'), isFalse);
      expect(isValidCardLast4('123'), isFalse);
    });

    test('نام صاحب کارت', () {
      expect(isValidPayerName('زهرا محمدی'), isTrue);
      expect(isValidPayerName('Ali Rezaei'), isTrue);
      expect(isValidPayerName('ا'), isFalse);
      expect(isValidPayerName('A1'), isFalse);
    });
  });
}
