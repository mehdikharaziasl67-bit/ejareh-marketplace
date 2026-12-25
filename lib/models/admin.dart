import 'json_helpers.dart';

class MonetizationSettings {
  final Map<String, int> fees; // کلید: اسلاگ دسته یا 'default'
  final int ladderPrice;
  final int pellePrice;
  final int urgentPrice;
  final int renewPrice;
  final int packageProPrice;   // بسته ۱۰ آگهی
  final int packageAgencyPrice; // بسته ۳۵ آگهی
  final int validityDays;
  final bool autoApproveVerified;
  final int reportThreshold;
  final List<String> bannedKeywords;
  final String gatewayMode; // manual | zarinpal | zibal
  final String? cardNumber;
  final String? cardOwner;

  const MonetizationSettings({
    this.fees = const {},
    this.ladderPrice = 50000,
    this.pellePrice = 40000,
    this.urgentPrice = 30000,
    this.renewPrice = 20000,
    this.packageProPrice = 150000,
    this.packageAgencyPrice = 400000,
    this.validityDays = 30,
    this.autoApproveVerified = false,
    this.reportThreshold = 5,
    this.bannedKeywords = const [],
    this.gatewayMode = 'manual',
    this.cardNumber,
    this.cardOwner,
  });

  int feeFor(String categorySlug) =>
      fees[categorySlug] ?? fees['default'] ?? fees['listing_fee'] ?? 50000;

  factory MonetizationSettings.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['settings'] ?? json['monetization'] ?? json);
    final rawFees = m['fees'] ?? m['listingFees'] ?? m['listing_fees'];
    final fees = <String, int>{};
    if (rawFees is Map) {
      rawFees.forEach((k, v) {
        final val = asInt(v);
        if (val != null) fees[k.toString()] = val;
      });
    }
    return MonetizationSettings(
      fees: fees,
      ladderPrice: asInt(m['ladderPrice'] ?? m['ladder']) ?? 50000,
      pellePrice: asInt(m['pellePrice'] ?? m['pelle']) ?? 40000,
      urgentPrice: asInt(m['urgentPrice'] ?? m['urgent']) ?? 30000,
      renewPrice: asInt(m['renewPrice'] ?? m['renew']) ?? 20000,
      packageProPrice: asInt(m['packageProPrice'] ?? m['package_pro']) ?? 150000,
      packageAgencyPrice: asInt(m['packageAgencyPrice'] ?? m['package_agency']) ?? 400000,
      validityDays: asInt(m['validityDays'] ?? m['validity_days']) ?? 30,
      autoApproveVerified: asBool(m['autoApproveVerified'] ?? m['auto_approve_verified']),
      reportThreshold: asInt(m['reportThreshold'] ?? m['report_threshold']) ?? 5,
      bannedKeywords: asStringList(m['bannedKeywords'] ?? m['banned_keywords']),
      gatewayMode: asStr(m['gatewayMode'] ?? m['gateway_mode'] ?? m['gateway'], 'manual'),
      cardNumber: asStrOrNull(m['cardNumber'] ?? m['officialCardNumber'] ?? m['card_number']),
      cardOwner: asStrOrNull(m['cardOwner'] ?? m['officialCardOwner'] ?? m['card_owner']),
    );
  }

  MonetizationSettings copyWith({
    int? ladderPrice,
    int? pellePrice,
    int? urgentPrice,
    int? renewPrice,
    int? packageProPrice,
    int? packageAgencyPrice,
    int? validityDays,
    bool? autoApproveVerified,
    int? reportThreshold,
    List<String>? bannedKeywords,
    String? gatewayMode,
    String? cardNumber,
    String? cardOwner,
    Map<String, int>? fees,
  }) {
    return MonetizationSettings(
      fees: fees ?? this.fees,
      ladderPrice: ladderPrice ?? this.ladderPrice,
      pellePrice: pellePrice ?? this.pellePrice,
      urgentPrice: urgentPrice ?? this.urgentPrice,
      renewPrice: renewPrice ?? this.renewPrice,
      packageProPrice: packageProPrice ?? this.packageProPrice,
      packageAgencyPrice: packageAgencyPrice ?? this.packageAgencyPrice,
      validityDays: validityDays ?? this.validityDays,
      autoApproveVerified: autoApproveVerified ?? this.autoApproveVerified,
      reportThreshold: reportThreshold ?? this.reportThreshold,
      bannedKeywords: bannedKeywords ?? this.bannedKeywords,
      gatewayMode: gatewayMode ?? this.gatewayMode,
      cardNumber: cardNumber ?? this.cardNumber,
      cardOwner: cardOwner ?? this.cardOwner,
    );
  }
}

class AdminOverview {
  final int totalListings;
  final int pendingListings;
  final int activeListings;
  final int totalUsers;
  final int kycPending;
  final int blacklistedUsers;
  final int pendingOrders;
  final int paidOrders;
  final int rejectedOrders;
  final int revenueToman;
  final int totalRequests;
  final int activeRequests;
  final int openReports;
  final Map<String, bool> gatewayReady; // sms / zarinpal / zibal

  const AdminOverview({
    this.totalListings = 0,
    this.pendingListings = 0,
    this.activeListings = 0,
    this.totalUsers = 0,
    this.kycPending = 0,
    this.blacklistedUsers = 0,
    this.pendingOrders = 0,
    this.paidOrders = 0,
    this.rejectedOrders = 0,
    this.revenueToman = 0,
    this.totalRequests = 0,
    this.activeRequests = 0,
    this.openReports = 0,
    this.gatewayReady = const {'sms': false, 'zarinpal': false, 'zibal': false},
  });

  factory AdminOverview.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['overview'] ?? json);
    final listings = asMap(m['listings']);
    final users = asMap(m['users']);
    final orders = asMap(m['orders']);
    final requests = asMap(m['requests']);
    final reports = asMap(m['reports']);
    final revenue = asMap(m['revenue']);
    final gateway = asMap(m['gateway'] ?? m['gateways'] ?? m['readiness']);
    Map<String, bool> ready = const {'sms': false, 'zarinpal': false, 'zibal': false};
    if (gateway.isNotEmpty) {
      ready = {
        'sms': asBool(gateway['sms'] ?? gateway['smsReady']),
        'zarinpal': asBool(gateway['zarinpal'] ?? gateway['zarinPal']),
        'zibal': asBool(gateway['zibal']),
      };
    }
    return AdminOverview(
      totalListings: asInt(listings['total'] ?? m['totalListings']) ?? 0,
      pendingListings: asInt(listings['pending'] ?? m['pendingListings'] ?? m['pendingReview']) ?? 0,
      activeListings: asInt(listings['active'] ?? m['activeListings']) ?? 0,
      totalUsers: asInt(users['total'] ?? m['totalUsers']) ?? 0,
      kycPending: asInt(users['kycPending'] ?? users['pendingKyc'] ?? m['kycPending']) ?? 0,
      blacklistedUsers: asInt(users['blacklisted'] ?? m['blacklistedUsers']) ?? 0,
      pendingOrders: asInt(orders['pending'] ?? m['pendingOrders']) ?? 0,
      paidOrders: asInt(orders['paid'] ?? m['paidOrders']) ?? 0,
      rejectedOrders: asInt(orders['rejected'] ?? m['rejectedOrders']) ?? 0,
      revenueToman: asInt(revenue['total'] ?? m['revenue'] ?? m['revenueToman']) ?? 0,
      totalRequests: asInt(requests['total'] ?? m['totalRequests']) ?? 0,
      activeRequests: asInt(requests['active'] ?? m['activeRequests']) ?? 0,
      openReports: asInt(reports['open'] ?? m['openReports']) ?? 0,
      gatewayReady: ready,
    );
  }
}

class DiscountCode {
  final String id;
  final String code;
  final String orderType;
  final int? percent;
  final int? amount;
  final int? maxUses;
  final int usedCount;
  final bool active;
  final String? expiresAt;

  const DiscountCode({
    required this.id,
    required this.code,
    this.orderType = 'listing_fee',
    this.percent,
    this.amount,
    this.maxUses,
    this.usedCount = 0,
    this.active = true,
    this.expiresAt,
  });

  factory DiscountCode.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['discount'] ?? json);
    return DiscountCode(
      id: asId(m),
      code: asStr(m['code']),
      orderType: asStr(m['orderType'] ?? m['order_type'], 'listing_fee'),
      percent: asInt(m['percent'] ?? m['discountPct']),
      amount: asInt(m['amount']),
      maxUses: asInt(m['maxUses'] ?? m['max_uses']),
      usedCount: asInt(m['usedCount'] ?? m['used_count']) ?? 0,
      active: asBool(m['active'] ?? m['isActive'], true),
      expiresAt: asStrOrNull(m['expiresAt'] ?? m['expires_at']),
    );
  }
}

class CmsRule {
  final String id;
  final String title;
  final String? body;
  final bool active;

  const CmsRule({required this.id, required this.title, this.body, this.active = true});

  factory CmsRule.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['rule'] ?? json);
    return CmsRule(
      id: asId(m),
      title: asStr(m['title']),
      body: asStrOrNull(m['body'] ?? m['content'] ?? m['text']),
      active: asBool(m['active'] ?? m['isActive'], true),
    );
  }

  Map<String, dynamic> toJson() => {'title': title, 'body': body, 'active': active};
}

class CmsGuide {
  final String id;
  final String title;
  final String? summary;
  final String? body;

  const CmsGuide({required this.id, required this.title, this.summary, this.body});

  factory CmsGuide.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['guide'] ?? json);
    return CmsGuide(
      id: asId(m),
      title: asStr(m['title']),
      summary: asStrOrNull(m['summary'] ?? m['excerpt']),
      body: asStrOrNull(m['body'] ?? m['content']),
    );
  }

  Map<String, dynamic> toJson() => {'title': title, 'summary': summary, 'body': body};
}

class CmsContent {
  final Map<String, dynamic> siteSettings;
  final List<CmsRule> rules;
  final List<CmsGuide> guides;

  const CmsContent({
    this.siteSettings = const {},
    this.rules = const [],
    this.guides = const [],
  });

  factory CmsContent.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['cms'] ?? json);
    return CmsContent(
      siteSettings: asMap(m['siteSettings'] ?? m['site_settings'] ?? m['settings']),
      rules: asList(m['rules']).map((e) => CmsRule.fromJson(asMap(e))).toList(),
      guides: asList(m['guides']).map((e) => CmsGuide.fromJson(asMap(e))).toList(),
    );
  }
}

class BlacklistEntry {
  final String id;
  final String? phone;
  final String? nationalCode;
  final String? reason;
  final String? createdAt;

  const BlacklistEntry({
    required this.id,
    this.phone,
    this.nationalCode,
    this.reason,
    this.createdAt,
  });

  factory BlacklistEntry.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['blacklist'] ?? json);
    return BlacklistEntry(
      id: asId(m),
      phone: asStrOrNull(m['phone']),
      nationalCode: asStrOrNull(m['nationalCode'] ?? m['national_code']),
      reason: asStrOrNull(m['reason']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
    );
  }
}

class AdminUserControls {
  final String userId;
  final bool? isVerified;
  final bool? isBlacklisted;
  final int? adCreditsDelta;

  const AdminUserControls({
    required this.userId,
    this.isVerified,
    this.isBlacklisted,
    this.adCreditsDelta,
  });

  Map<String, dynamic> toJson() {
    final m = <String, dynamic>{};
    if (isVerified != null) m['isVerified'] = isVerified;
    if (isBlacklisted != null) m['isBlacklisted'] = isBlacklisted;
    if (adCreditsDelta != null) m['adCreditsDelta'] = adCreditsDelta;
    return m;
  }
}
