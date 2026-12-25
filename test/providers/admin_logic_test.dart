import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/models/listing.dart';
import 'package:ejareh_marketplace/providers/admin_provider.dart';

Listing _listing({
  String title = 'دوربین سونی آلفا با دو لنز و گارانتی معتبر شرکتی',
  String description = 'توضیحات کامل و مفصل آگهی برای کاهش ریسک؛ شامل مشخصات فنی کامل و شرایط اجاره به همراه ضمانت‌ها و نکات نگهداری دقیق کالا.',
  int? priceDaily = 120000,
  List<String> images = const ['https://example.com/1.jpg'],
  double ownerRating = 4.8,
  int ownerRatingCount = 12,
}) {
  return Listing(
    id: 'L1',
    title: title,
    description: description,
    categorySlug: 'cameras',
    priceDaily: priceDaily,
    images: images,
    ownerRating: ownerRating,
    ownerRatingCount: ownerRatingCount,
  );
}

void main() {
  group('listingRiskScore — امتیاز ریسک خودکار', () {
    test('آگهی کامل و معتبر ریسک پایین می‌گیرد', () {
      expect(listingRiskScore(_listing()), lessThanOrEqualTo(15));
    });

    test('کلیدواژه‌های ممنوعه +۲۵ ریسک اضافه می‌کند', () {
      final clean = listingRiskScore(_listing());
      final flagged = listingRiskScore(
        _listing(description: 'فروش مواد و دارو و دوربین دست دوم با توضیحات کامل و شرایط اجاره به همراه ضمانت‌ها و نکات نگهداری دقیق کالا برای ثبت آگهی.'),
        bannedKeywords: const ['مواد', 'دارو'],
      );
      expect(flagged - clean, greaterThanOrEqualTo(25));
    });

    test('توضیحات کوتاه و بدون عکس ریسک را بالا می‌برد', () {
      final risky = listingRiskScore(_listing(description: 'کوتاه', images: const [], title: 'دوربین'));
      final clean = listingRiskScore(_listing());
      expect(risky, greaterThan(clean));
      expect(risky, lessThanOrEqualTo(100));
    });

    test('همه‌ی کلیدواژه‌های ممنوعه با هم حساب می‌شوند', () {
      final r = listingRiskScore(
        _listing(description: 'مواد و سلاح و دارو — توضیحات کامل و مفصل آگهی برای کاهش ریسک؛ شامل مشخصات فنی کامل و شرایط اجاره به همراه ضمانت‌ها و نکات نگهداری دقیق کالا.'),
        bannedKeywords: const ['مواد', 'سلاح', 'دارو'],
      );
      expect(r, greaterThanOrEqualTo(75));
    });
  });
}
