import 'json_helpers.dart';

/// یک روز از روند بازدید ۷ روز اخیر (تاریخ UTC به‌صورت YYYY-MM-DD)
class ListingDailyViews {
  final String date;
  final int count;

  const ListingDailyViews({this.date = '', this.count = 0});

  factory ListingDailyViews.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return ListingDailyViews(
      date: asStr(m['date']),
      count: asInt(m['count']) ?? 0,
    );
  }
}

/// آمار خصوصی هر آگهی مالک — پاسخ GET /api/me/listing-stats
/// همه فیلدها additive هستند و نبودنشان کرش نمی‌کند.
class MyListingStatsItem {
  final String id;
  final String title;
  final String status;
  final String? image;
  final int viewsTotal;
  final int viewsLast7Days;
  final List<ListingDailyViews> dailySeries;
  final int requestsCount;
  final int favoritesCount;
  final double avgRating;
  final int reviewCount;
  final double conversionRate;
  final String? expiresAt;

  const MyListingStatsItem({
    this.id = '',
    this.title = '',
    this.status = 'active',
    this.image,
    this.viewsTotal = 0,
    this.viewsLast7Days = 0,
    this.dailySeries = const [],
    this.requestsCount = 0,
    this.favoritesCount = 0,
    this.avgRating = 0,
    this.reviewCount = 0,
    this.conversionRate = 0,
    this.expiresAt,
  });

  factory MyListingStatsItem.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return MyListingStatsItem(
      id: asId(m),
      title: asStr(m['title']),
      status: asStr(m['status'], 'active'),
      image: asStrOrNull(m['image']),
      viewsTotal: asInt(m['viewsTotal']) ?? 0,
      viewsLast7Days: asInt(m['viewsLast7Days']) ?? 0,
      dailySeries: asList(m['dailySeries'])
          .map((e) => ListingDailyViews.fromJson(asMap(e)))
          .toList(),
      requestsCount: asInt(m['requestsCount']) ?? 0,
      favoritesCount: asInt(m['favoritesCount']) ?? 0,
      avgRating: asDouble(m['avgRating']) ?? 0,
      reviewCount: asInt(m['reviewCount']) ?? 0,
      conversionRate: asDouble(m['conversionRate']) ?? 0,
      expiresAt: asStrOrNull(m['expiresAt']),
    );
  }
}
