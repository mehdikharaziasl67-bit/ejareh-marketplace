import '../core/categories.dart';
import 'chat.dart';
import 'json_helpers.dart';

class Listing {
  final String id;
  final String? ownerId;
  final String ownerName;
  final bool ownerVerified;
  final double ownerRating;
  final int ownerRatingCount;
  final String title;
  final String description;
  final String categorySlug;
  final String? brand;
  final String? model;
  final String? condition;
  final Map<String, String> specs;
  final int? priceHourly; // اجاره ساعتی (مثل دوچرخه برای چند ساعت)
  final int? priceDaily;
  final int? priceWeekly;
  final int? priceMonthly;
  final int? priceYearly; // اجاره بلندمدت املاک
  final int? deposit;
  final int discountPct;
  final int minDays;
  final int maxDays;
  final List<String> images;
  final String city;
  final String? province;
  final String? neighborhood;
  final double? lat;
  final double? lng;
  final bool pickupAvailable;
  final bool deliveryAvailable;
  final int? deliveryCost;
  final String? cancellationPolicy;
  final String? guaranteeType;
  final double lateFeeMultiplier;
  final int? declaredValue;
  final List<String> requiredDocuments;
  final String status; // active | pending_review | paused | rejected | pending_payment
  final bool isUrgent;
  final bool isPelle;
  final bool isLadder;
  final int views;
  final int favoritesCount;
  final int reviewCount;
  final bool isLongTerm;
  final DateTime? createdAt;
  final DateTime? ladderedAt; // زمان آخرین نردبان (برای نشان «نردبان» ۲۴ ساعته)
  final List<String> unavailableDates; // روزهای رزروشده، فرمت ISO
  final List<int> unavailableDayOffsets; // unavailableDays سرور: آفست روز نسبت به امروز (۰..۲۷)
  final String? artType;
  final String? paymentStatus;
  final DateTime? expiresAt;
  final String? rejectionReason;
  final int ladderCount;
  final List<ListingReview> reviews;

  const Listing({
    required this.id,
    this.ownerId,
    this.ownerName = 'کاربر',
    this.ownerVerified = false,
    this.ownerRating = 0,
    this.ownerRatingCount = 0,
    required this.title,
    this.description = '',
    required this.categorySlug,
    this.brand,
    this.model,
    this.condition,
    this.specs = const {},
    this.priceHourly,
    this.priceDaily,
    this.priceWeekly,
    this.priceMonthly,
    this.priceYearly,
    this.deposit,
    this.discountPct = 0,
    this.minDays = 1,
    this.maxDays = 30,
    this.images = const [],
    this.city = '',
    this.province,
    this.neighborhood,
    this.lat,
    this.lng,
    this.pickupAvailable = true,
    this.deliveryAvailable = false,
    this.deliveryCost,
    this.cancellationPolicy,
    this.guaranteeType,
    this.lateFeeMultiplier = 1.0,
    this.declaredValue,
    this.requiredDocuments = const [],
    this.status = 'active',
    this.isUrgent = false,
    this.isPelle = false,
    this.isLadder = false,
    this.views = 0,
    this.favoritesCount = 0,
    this.reviewCount = 0,
    this.isLongTerm = false,
    this.createdAt,
    this.ladderedAt,
    this.unavailableDates = const [],
    this.unavailableDayOffsets = const [],
    this.artType,
    this.paymentStatus,
    this.expiresAt,
    this.rejectionReason,
    this.ladderCount = 0,
    this.reviews = const [],
  });

  bool get isPromoted => isPelle || isLadder;

  /// زیردسته انتخاب‌شده هنگام ثبت آگهی (در specs با کلید «زیردسته» ذخیره می‌شود)
  String? get subcategory {
    final v = specs[kSubcategorySpecKey]?.trim();
    return (v == null || v.isEmpty) ? null : v;
  }

  factory Listing.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['listing'] ?? json);
    final owner = asMap(m['owner']);
    return Listing(
      id: asId(m),
      ownerId: asStrOrNull(m['ownerId'] ?? m['owner_id'] ?? owner['id']),
      ownerName: asStr(m['ownerName'] ?? m['owner_name'] ?? owner['fullName'] ?? owner['name'], 'کاربر'),
      ownerVerified: asBool(m['ownerVerified'] ?? owner['isVerified'] ?? owner['verified']),
      ownerRating: asDouble(m['ownerRating'] ?? owner['rating']) ?? 0,
      ownerRatingCount: asInt(m['ownerRatingCount'] ?? owner['ratingCount']) ?? 0,
      title: asStr(m['title']),
      description: asStr(m['description']),
      categorySlug: asStr(m['categoryId'] ?? m['category_id'] ?? m['category'] ?? m['categorySlug'], 'home-appliances'),
      brand: asStrOrNull(m['brand']),
      model: asStrOrNull(m['model']),
      condition: asStrOrNull(m['condition']),
      specs: _parseSpecs(m['specs'] ?? m['attributes'] ?? m['listingSpecs']),
      priceHourly: asInt(m['priceHourly'] ?? m['price_hourly'] ?? m['hourlyPrice']),
      priceDaily: asInt(m['priceDaily'] ?? m['price_daily'] ?? m['dailyPrice']),
      priceWeekly: asInt(m['priceWeekly'] ?? m['price_weekly'] ?? m['weeklyPrice']),
      priceMonthly: asInt(m['priceMonthly'] ?? m['price_monthly'] ?? m['monthlyPrice']),
      priceYearly: asInt(m['priceYearly'] ?? m['price_yearly'] ?? m['yearlyPrice']),
      deposit: asInt(m['deposit']),
      discountPct: asInt(m['discountPct'] ?? m['discount']) ?? 0,
      minDays: asInt(m['minDays'] ?? m['min_days']) ?? 1,
      maxDays: asInt(m['maxDays'] ?? m['max_days']) ?? 30,
      images: asStringList(m['images'] ?? m['photos']),
      city: asStr(m['city']),
      province: asStrOrNull(m['province']),
      neighborhood: asStrOrNull(m['neighborhood'] ?? m['district']),
      lat: asDouble(m['lat'] ?? m['latitude']),
      lng: asDouble(m['lng'] ?? m['longitude']),
      pickupAvailable: asBool(m['pickup'] ?? m['pickupAvailable'], true),
      deliveryAvailable: asBool(m['delivery'] ?? m['deliveryAvailable']),
      deliveryCost: asInt(m['deliveryCost'] ?? m['delivery_fee']),
      cancellationPolicy: asStrOrNull(m['cancellationPolicy'] ?? m['cancellation_policy']),
      guaranteeType: asStrOrNull(m['guaranteeType'] ?? m['guarantee_type']),
      lateFeeMultiplier: asDouble(m['lateFeeMultiplier'] ?? m['late_fee_multiplier']) ?? 1.0,
      declaredValue: asInt(m['declaredValue'] ?? m['declared_value'] ?? m['itemDeclaredValue']),
      requiredDocuments: asStringList(m['requiredDocuments'] ?? m['required_documents'] ?? m['requiredDocs']),
      status: asStr(m['status'], 'active'),
      isUrgent: asBool(m['isUrgent'] ?? m['urgent']),
      isPelle: asBool(m['isPelle'] ?? m['pelle'] ?? m['promoted']),
      isLadder: asBool(m['isLadder'] ?? m['ladder']),
      views: asInt(m['views'] ?? m['viewCount']) ?? 0,
      favoritesCount: asInt(m['favoritesCount'] ?? m['favoriteCount']) ?? 0,
      reviewCount: asInt(m['reviewCount'] ?? m['ratingCount']) ?? 0,
      isLongTerm: asBool(m['isLongTerm'] ?? m['long_term']),
      createdAt: asDateTime(m['createdAt'] ?? m['created_at']),
      ladderedAt: asDateTime(m['ladderedAt'] ?? m['ladder_at']),
      unavailableDates: _unavailableIsoDates(m['unavailableDates'] ?? m['booked_dates']),
      unavailableDayOffsets: _unavailableOffsets(m['unavailableDays']),
      artType: asStrOrNull(m['artType']),
      paymentStatus: asStrOrNull(m['paymentStatus']),
      expiresAt: asDateTime(m['expiresAt']),
      rejectionReason: asStrOrNull(m['rejectionReason']),
      ladderCount: asInt(m['ladderCount']) ?? 0,
      reviews: asList(m['reviews']).map((e) => ListingReview.fromJson(asMap(e))).toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'title': title,
        'description': description,
        'category': categorySlug,
        'brand': brand,
        'model': model,
        'condition': condition,
        'specs': specs,
        'priceHourly': priceHourly,
        'priceDaily': priceDaily,
        'priceWeekly': priceWeekly,
        'priceMonthly': priceMonthly,
        'priceYearly': priceYearly,
        'deposit': deposit,
        'discountPct': discountPct,
        'minDays': minDays,
        'maxDays': maxDays,
        'images': images,
        'city': city,
        'province': province,
        'neighborhood': neighborhood,
        'latitude': lat,
        'longitude': lng,
        'pickup': pickupAvailable,
        'delivery': deliveryAvailable,
        'deliveryCost': deliveryCost,
        'cancellationPolicy': cancellationPolicy,
        'guaranteeType': guaranteeType,
        'lateFeeMultiplier': lateFeeMultiplier,
        'declaredValue': declaredValue,
        'requiredDocuments': requiredDocuments,
        'isLongTerm': isLongTerm,
      };
}

String listingStatusLabel(String status) {
  switch (status) {
    case 'active':
      return 'فعال';
    case 'pending_review':
      return 'در انتظار بررسی';
    case 'pending_payment':
      return 'در انتظار پرداخت';
    case 'paused':
      return 'متوقف';
    case 'rejected':
      return 'رد شده';
    case 'expired':
      return 'منقضی';
    default:
      return status;
  }
}

/// آفست‌های عددی روزهای غیرفعال سایت (`unavailable_days`: عدد نسبت به امروز)
List<int> _unavailableOffsets(dynamic v) {
  if (v is! List) return const [];
  return v.map(asInt).whereType<int>().toList();
}

/// تاریخ‌های ISO روزهای غیرفعال (فقط حالت دمو/قالب قدیمی با رشته‌ی تاریخ)
List<String> _unavailableIsoDates(dynamic v) {
  if (v is! List) return const [];
  return v
      .whereType<String>()
      .where((e) => e.isNotEmpty)
      .toList();
}

/// specs در سایت آرایه‌ی {label, value} از جدول listing_specs است؛ نقشه‌ی قدیمی هم پشتیبانی می‌شود.
Map<String, String> _parseSpecs(dynamic v) {
  if (v is List) {
    final out = <String, String>{};
    for (final e in v) {
      final m = asMap(e);
      final label = asStr(m['label']);
      if (label.isNotEmpty) out[label] = asStr(m['value']);
    }
    return out;
  }
  return asStringMap(v);
}
