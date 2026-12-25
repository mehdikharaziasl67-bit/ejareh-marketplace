// تبدیل تاریخ میلادی ↔ شمسی (جلالی)
// الگوریتم بر پایه‌ی breaks-algorithm پیاده‌سازی شده در بسته‌ی shamsi_date
// (BSD-style license, copyright Amirreza Madani) — به صورت مستقل در این‌جا
// پیاده‌سازی و در برابر ICU (Intl) اعتبارسنجی شده است.
//
// برای نتایج دقیق‌تر تمام تاریخ‌ها به عدد روز ژولین (JDN) تبدیل می‌شوند.

class JalaliDate implements Comparable<JalaliDate> {
  final int year;
  final int month;
  final int day;

  const JalaliDate(this.year, this.month, this.day)
      : assert(month >= 1 && month <= 12),
        assert(day >= 1 && day <= 31);

  static const List<int> _monthDays = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 29, 29];

  static const List<String> monthNames = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
  ];

  static const List<String> weekdayNames = [
    'شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه',
  ];

  /// 0 = شنبه ... 6 = جمعه (تقویم ایرانی)
  int get weekday {
    final jdn = _toJulianDayNumber();
    return (jdn + 2) % 7; // JDN 0 بود یکشنبه؛ +2 تا شروع هفته شنبه شود
  }

  static bool isLeapYear(int jy) => _calculate(jy).leap == 0;

  static int daysInMonth(int jy, int jm) {
    if (jm < 12) return _monthDays[jm - 1];
    return isLeapYear(jy) ? 30 : 29;
  }

  int get dayOfYear {
    const r = [0, 31, 62, 93, 124, 155, 186, 216, 246, 276, 306, 336, 365];
    return r[month - 1] + day;
  }

  // ---------- الگوریتم اصلی ----------

  static const List<int> _breaks = [
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060,
    2097, 2192, 2262, 2324, 2394, 2456, 3178,
  ];

  static _JalaliCalc _calculate(int jy) {
    final bl = _breaks.length;
    final gy = jy + 621;
    int leapJ = -14;
    int jp = _breaks[0];
    int jump = 0;

    for (int i = 1; i < bl; i++) {
      final jm = _breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + (jump ~/ 33) * 8 + ((jump % 33) ~/ 4);
      jp = jm;
    }
    int n = jy - jp;
    leapJ = leapJ + (n ~/ 33) * 8 + (((n % 33) + 3) ~/ 4);
    if ((jump % 33) == 4 && jump - n == 4) leapJ += 1;

    final leapG = (gy ~/ 4) - (((gy ~/ 100) + 1) * 3) ~/ 4 - 150;
    final march = 20 + leapJ - leapG;

    if (jump - n < 6) {
      n = n - jump + ((jump + 4) ~/ 33) * 33;
    }
    int leap = ((n + 1) % 33 - 1) % 4;
    if (leap == -1) leap = 4;

    return _JalaliCalc(leap: leap, gy: gy, march: march);
  }

  static int _gregorianToJdn(int gy, int gm, int gd) {
    return (((gy + ((gm - 8) ~/ 6) + 100100) * 1461) ~/ 4) +
        ((153 * ((gm + 9) % 12) + 2) ~/ 5) +
        gd -
        34840408 -
        ((((gy + 100100 + ((gm - 8) ~/ 6)) ~/ 100) * 3) ~/ 4) +
        752;
  }

  static DateTime _jdnToGregorian(int jdn) {
    final int j = 4 * jdn +
        139361631 +
        ((((4 * jdn + 183187720) ~/ 146097) * 3) ~/ 4) * 4 -
        3908;
    final int i = ((j % 1461) ~/ 4) * 5 + 308;
    final int gd = ((i % 153) ~/ 5) + 1;
    final int gm = ((i ~/ 153) % 12) + 1;
    final int gy = (j ~/ 1461) - 100100 + ((8 - gm) ~/ 6);
    return DateTime(gy, gm, gd);
  }

  static JalaliDate fromGregorian(DateTime date) {
    final jdn = _gregorianToJdn(date.year, date.month, date.day);
    final gy = _jdnToGregorian(jdn).year;
    int jy = gy - 621;
    final r = _calculate(jy);
    bool isLeap = r.leap == 0;
    final jdn1f = _gregorianToJdn(gy, 3, r.march);
    int k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) {
        final jm = 1 + (k ~/ 31);
        final jd = (k % 31) + 1;
        return JalaliDate(jy, jm, jd);
      }
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (r.leap == 1) k += 1;
    }
    final jm = 7 + (k ~/ 30);
    final jd = (k % 30) + 1;
    return JalaliDate(jy, jm, jd);
  }

  int _toJulianDayNumber() {
    final r = _calculate(year);
    return _gregorianToJdn(r.gy, 3, r.march) +
        (month - 1) * 31 -
        (month ~/ 7) * (month - 7) +
        day -
        1;
  }

  DateTime toGregorian() => _jdnToGregorian(_toJulianDayNumber());

  JalaliDate addDays(int days) =>
      JalaliDate.fromGregorian(toGregorian().add(Duration(days: days)));

  int differenceInDays(JalaliDate other) =>
      toGregorian().difference(other.toGregorian()).inDays;

  bool isBefore(JalaliDate o) => _toJulianDayNumber() < o._toJulianDayNumber();
  bool isAfter(JalaliDate o) => _toJulianDayNumber() > o._toJulianDayNumber();
  bool isSameDay(JalaliDate o) => _toJulianDayNumber() == o._toJulianDayNumber();

  @override
  int compareTo(JalaliDate other) =>
      _toJulianDayNumber().compareTo(other._toJulianDayNumber());

  @override
  bool operator ==(Object other) =>
      other is JalaliDate && other._toJulianDayNumber() == _toJulianDayNumber();

  @override
  int get hashCode => _toJulianDayNumber();

  String toIso() =>
      '$year-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';

  /// «۱۴۰۵/۱۰/۰۳»
  String toShortString() => toPersian(toIso()).replaceAll('-', '/');

  /// «یکشنبه ۳ دی ۱۴۰۴»
  String toLongString() {
    final wd = weekdayNames[weekday];
    return '$wd $day ${monthNames[month - 1]} $year';
  }

  /// «۳ دی ۱۴۰۴»
  String toMediumString() => '$day ${monthNames[month - 1]} $year';

  static String toPersian(String input) => toPersianDigits(input);

  static String toPersianDigits(String input) {
    const latin = '0123456789';
    const persian = '۰۱۲۳۴۵۶۷۸۹';
    final sb = StringBuffer();
    for (final ch in input.runes) {
      final s = String.fromCharCode(ch);
      final idx = latin.indexOf(s);
      sb.write(idx >= 0 ? persian[idx] : s);
    }
    return sb.toString();
  }
}

class _JalaliCalc {
  final int leap;
  final int gy;
  final int march;
  const _JalaliCalc({required this.leap, required this.gy, required this.march});
}
