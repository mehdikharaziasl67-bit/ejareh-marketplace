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

/// باکت یک ماه شمسی از روند درآمد اجاره (۱۲ ماه اخیر)
class IncomeTrendBucket {
  final String key; // مثل "1404-02"
  final String label; // نام ماه شمسی از سرور
  final int amount;
  final int requests;

  const IncomeTrendBucket({
    this.key = '',
    this.label = '',
    this.amount = 0,
    this.requests = 0,
  });

  factory IncomeTrendBucket.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return IncomeTrendBucket(
      key: asStr(m['key']),
      label: asStr(m['label']),
      amount: asInt(m['amount']) ?? 0,
      requests: asInt(m['requests']) ?? 0,
    );
  }
}

/// روند درآمد اجاره مالک — فیلد `income` در پاسخ GET /api/me/listing-stats
class MyIncomeTrend {
  final List<IncomeTrendBucket> series;
  final int totalAllTime;
  final int thisMonthAmount;
  final int previousMonthAmount;
  final double? growthPercent;
  final int months;

  const MyIncomeTrend({
    this.series = const [],
    this.totalAllTime = 0,
    this.thisMonthAmount = 0,
    this.previousMonthAmount = 0,
    this.growthPercent,
    this.months = 12,
  });

  factory MyIncomeTrend.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return MyIncomeTrend(
      series: asList(m['series'])
          .map((e) => IncomeTrendBucket.fromJson(asMap(e)))
          .toList(),
      totalAllTime: asInt(m['totalAllTime']) ?? 0,
      thisMonthAmount: asInt(m['thisMonthAmount']) ?? 0,
      previousMonthAmount: asInt(m['previousMonthAmount']) ?? 0,
      growthPercent: asDouble(m['growthPercent']),
      months: asInt(m['months']) ?? 12,
    );
  }
}

/// پاسخ کامل آمار مالک: فهرست آگهی‌ها + روند درآمد (income ممکن است در سرورهای قدیمی نباشد)
class MyListingStatsPayload {
  final List<MyListingStatsItem> listings;
  final MyIncomeTrend? income;

  const MyListingStatsPayload({this.listings = const [], this.income});

  factory MyListingStatsPayload.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    final incomeRaw = m['income'];
    return MyListingStatsPayload(
      listings: asList(m['listings'])
          .map((e) => MyListingStatsItem.fromJson(asMap(e)))
          .toList(),
      income: incomeRaw is Map ? MyIncomeTrend.fromJson(asMap(incomeRaw)) : null,
    );
  }
}

/// مجموع درآمد یک سال شمسی از سری ماهانه (کلید هر باکت مثل «1404-02» است)
int incomeForJalaliYear(MyIncomeTrend? income, int jalaliYear) {
  final series = income?.series ?? const <IncomeTrendBucket>[];
  return series.where((b) => b.key.startsWith('$jalaliYear-')).fold<int>(0, (sum, b) => sum + b.amount);
}
