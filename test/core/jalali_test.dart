import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/core/jalali.dart';

void main() {
  group('JalaliDate — تبدیل جلالی/میلادی', () {
    test('سال نو: ۱۴۰۴/۰۱/۰۱ معادل ۲۰۲۵-۰۳-۲۱ است', () {
      final j = JalaliDate.fromGregorian(DateTime(2025, 3, 21));
      expect(j.year, 1404);
      expect(j.month, 1);
      expect(j.day, 1);
    });

    test('۱۴۰۵/۱۰/۰۳ معادل ۲۰۲۶-۱۲-۲۴ است', () {
      final j = JalaliDate.fromGregorian(DateTime(2026, 12, 24));
      expect(j.year, 1405);
      expect(j.month, 10);
      expect(j.day, 3);
    });

    test('گردآوری: تبدیل دوطرفه برای بازه‌ای بزرگ سازگار است', () {
      var checked = 0;
      final start = DateTime(2020, 1, 1);
      for (var i = 0; i < 2000; i += 7) {
        final g = start.add(Duration(days: i));
        final back = JalaliDate.fromGregorian(g).toGregorian();
        expect(back.year, g.year);
        expect(back.month, g.month);
        expect(back.day, g.day);
        checked++;
      }
      expect(checked, greaterThan(250));
    });

    test('differenceInDays مثبت است', () {
      final a = JalaliDate.fromGregorian(DateTime(2026, 1, 1));
      final b = a.addDays(3);
      expect(b.differenceInDays(a), 3);
    });

    test('toIso و toMediumString فرمت درست دارند', () {
      final j = const JalaliDate(1405, 10, 3);
      expect(j.toIso(), '1405-10-03');
      expect(j.toMediumString(), contains('دی')); // نام ماه (ماه ۱۰ = دی)
      expect(j.toMediumString(), contains('1405')); // سال
    });

    test('مقایسه تاریخ‌ها', () {
      final a = const JalaliDate(1404, 5, 10);
      final b = const JalaliDate(1404, 5, 11);
      expect(a.isBefore(b), isTrue);
      expect(b.isAfter(a), isTrue);
      expect(a.isSameDay(const JalaliDate(1404, 5, 10)), isTrue);
      expect(a.isSameDay(b), isFalse);
      expect(a.compareTo(b), lessThan(0));
    });
  });
}
