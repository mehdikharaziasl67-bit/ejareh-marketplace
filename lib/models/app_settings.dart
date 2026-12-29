import 'json_helpers.dart';

class MonetizationSettings {
  final Map<String, int> fees; // کلید: اسلاگ دسته یا 'default'
  final int shortStayListingFee; // تعرفه ثبت آگهی کوتاه‌مدت (سرور)
  final int longTermListingFee; // تعرفه ثبت آگهی بلندمدت (سرور)
  final int ladderPrice;
  final int pellePrice;
  final int urgentPrice;
  final int renewPrice;
  final int packageProPrice;   // قیمت بسته حرفه‌ای (از سرور)
  final int packageAgencyPrice; // قیمت بسته آژانسی (از سرور)
  final int proPackageListings; // تعداد آگهی بسته حرفه‌ای (پیش‌فرض سرور: ۱۰)
  final int agencyPackageListings; // تعداد آگهی بسته آژانسی (پیش‌فرض سرور: ۳۵)
  final int validityDays;
  final int pelleDays; // مدت پله (روز) — سرور (پیش‌فرض ۵)
  final int freeListingDays;
  final int freeListingMaxCount;
  final int freePelleDays;
  final int freePellePerListingCount;
  final int freeLadderDays;
  final int freeLadderCount;
  final int freeUrgentDays;
  final int freeUrgentCount;
  final int freeRenewDays;
  final int freeRenewCount;
  final int freeApprovedRentalsPerMonth;
  final double rentalCommissionPercent;
  final double renterCommissionPercent; // پیش‌فرض سرور: ۰
  /// درصد کارمزد حرفه‌ای؛ null یعنی همان درصد استاندارد (rentalCommissionPercent)
  final double? proCommissionPercent;
  /// درصد کارمزد آژانسی؛ null یعنی همان درصد استاندارد (rentalCommissionPercent)
  final double? agencyCommissionPercent;
  final bool autoApproveVerified;
  final int reportThreshold;
  final List<String> bannedKeywords;
  final String gatewayMode; // manual | zarinpal | zibal
  final String? cardNumber;
  final String? cardOwner;

  const MonetizationSettings({
    this.fees = const {},
    this.shortStayListingFee = 30000,
    this.longTermListingFee = 50000,
    this.ladderPrice = 50000,
    this.pellePrice = 40000,
    this.urgentPrice = 30000,
    this.renewPrice = 20000,
    this.packageProPrice = 150000,
    this.packageAgencyPrice = 400000,
    this.proPackageListings = 10,
    this.agencyPackageListings = 35,
    this.validityDays = 30,
    this.pelleDays = 5,
    this.freeListingDays = 30,
    this.freeListingMaxCount = 0,
    this.freePelleDays = 365,
    this.freePellePerListingCount = 1,
    this.freeLadderDays = 365,
    this.freeLadderCount = 0,
    this.freeUrgentDays = 365,
    this.freeUrgentCount = 0,
    this.freeRenewDays = 365,
    this.freeRenewCount = 0,
    this.freeApprovedRentalsPerMonth = 5,
    this.rentalCommissionPercent = 5,
    this.renterCommissionPercent = 0,
    this.proCommissionPercent,
    this.agencyCommissionPercent,
    this.autoApproveVerified = false,
    this.reportThreshold = 5,
    this.bannedKeywords = const [],
    this.gatewayMode = 'manual',
    this.cardNumber,
    this.cardOwner,
  });

  int feeFor(String categorySlug) =>
      fees[categorySlug] ?? fees['default'] ?? fees['listing_fee'] ?? shortStayListingFee;

  /// تعرفه ثبت آگهی بر اساس نوع مدت (کوتاه‌مدت/بلندمدت) — مطابق سرور
  int feeForTier({required bool longTerm}) =>
      longTerm ? longTermListingFee : shortStayListingFee;

  /// درصد مؤثر حرفه‌ای: اگر سرور null داده باشد، همان درصد استاندارد است
  double get effectiveProCommissionPercent =>
      proCommissionPercent ?? rentalCommissionPercent;

  /// درصد مؤثر آژانسی: اگر سرور null داده باشد، همان درصد استاندارد است
  double get effectiveAgencyCommissionPercent =>
      agencyCommissionPercent ?? rentalCommissionPercent;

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
      shortStayListingFee: asInt(m['shortStayListingFee'] ?? m['short_stay_listing_fee']) ?? 30000,
      longTermListingFee: asInt(m['longTermListingFee'] ?? m['long_term_listing_fee']) ?? 50000,
      ladderPrice: asInt(m['ladderPrice'] ?? m['ladder'] ?? m['ladderFee']) ?? 50000,
      pellePrice: asInt(m['pellePrice'] ?? m['pelle'] ?? m['pelleFee']) ?? 40000,
      urgentPrice: asInt(m['urgentPrice'] ?? m['urgent'] ?? m['urgentFee']) ?? 30000,
      renewPrice: asInt(m['renewPrice'] ?? m['renew'] ?? m['renewFee']) ?? 20000,
      packageProPrice: asInt(m['packageProPrice'] ?? m['package_pro'] ?? m['proPackagePrice']) ?? 150000,
      packageAgencyPrice: asInt(m['packageAgencyPrice'] ?? m['package_agency'] ?? m['agencyPackagePrice']) ?? 400000,
      proPackageListings: asInt(m['proPackageListings'] ?? m['pro_package_listings'] ?? m['packageProListings']) ?? 10,
      agencyPackageListings: asInt(m['agencyPackageListings'] ?? m['agency_package_listings'] ?? m['packageAgencyListings']) ?? 35,
      validityDays: asInt(m['validityDays'] ?? m['validity_days'] ?? m['listingValidityDays']) ?? 30,
      pelleDays: asInt(m['pelleDays'] ?? m['pelle_days']) ?? 5,
      freeListingDays: asInt(m['freeListingDays'] ?? m['free_listing_days']) ?? 30,
      freeListingMaxCount: asInt(m['freeListingMaxCount'] ?? m['free_listing_max_count']) ?? 0,
      freePelleDays: asInt(m['freePelleDays'] ?? m['free_pelle_days']) ?? 365,
      freePellePerListingCount: asInt(m['freePellePerListingCount'] ?? m['free_pelle_per_listing_count']) ?? 1,
      freeLadderDays: asInt(m['freeLadderDays'] ?? m['free_ladder_days']) ?? 365,
      freeLadderCount: asInt(m['freeLadderCount'] ?? m['free_ladder_count']) ?? 0,
      freeUrgentDays: asInt(m['freeUrgentDays'] ?? m['free_urgent_days']) ?? 365,
      freeUrgentCount: asInt(m['freeUrgentCount'] ?? m['free_urgent_count']) ?? 0,
      freeRenewDays: asInt(m['freeRenewDays'] ?? m['free_renew_days']) ?? 365,
      freeRenewCount: asInt(m['freeRenewCount'] ?? m['free_renew_count']) ?? 0,
      freeApprovedRentalsPerMonth: asInt(m['freeApprovedRentalsPerMonth'] ?? m['free_approved_rentals_per_month']) ?? 5,
      rentalCommissionPercent: asDouble(m['rentalCommissionPercent'] ?? m['rental_commission_percent']) ?? 5,
      renterCommissionPercent: asDouble(m['renterCommissionPercent'] ?? m['renter_commission_percent']) ?? 0,
      // nullable: نبودن فیلد = null = «همان درصد استاندارد» (بدون هاردکد درصد)
      proCommissionPercent: asDouble(m['proCommissionPercent'] ?? m['pro_commission_percent']),
      agencyCommissionPercent: asDouble(m['agencyCommissionPercent'] ?? m['agency_commission_percent']),
      autoApproveVerified: asBool(m['autoApproveVerified'] ?? m['auto_approve_verified'] ?? m['autoApproveVerifiedUsers']),
      reportThreshold: asInt(m['reportThreshold'] ?? m['report_threshold'] ?? m['autoPauseReportThreshold']) ?? 5,
      bannedKeywords: _splitKeywords(m['bannedKeywords'] ?? m['banned_keywords']),
      gatewayMode: asStr(m['gatewayMode'] ?? m['gateway_mode'] ?? m['gateway'], 'manual'),
      cardNumber: asStrOrNull(m['cardNumber'] ?? m['officialCardNumber'] ?? m['card_number'] ?? m['manualCardNumber']),
      cardOwner: asStrOrNull(m['cardOwner'] ?? m['officialCardOwner'] ?? m['card_owner'] ?? m['manualAccountOwner']),
    );
  }

  MonetizationSettings copyWith({
    int? ladderPrice,
    int? pellePrice,
    int? urgentPrice,
    int? renewPrice,
    int? packageProPrice,
    int? packageAgencyPrice,
    int? proPackageListings,
    int? agencyPackageListings,
    int? validityDays,
    bool? autoApproveVerified,
    int? reportThreshold,
    List<String>? bannedKeywords,
    String? gatewayMode,
    String? cardNumber,
    String? cardOwner,
    Map<String, int>? fees,
    int? shortStayListingFee,
    int? longTermListingFee,
    int? pelleDays,
    int? freeListingDays,
    int? freeListingMaxCount,
    int? freePelleDays,
    int? freePellePerListingCount,
    int? freeLadderDays,
    int? freeLadderCount,
    int? freeUrgentDays,
    int? freeUrgentCount,
    int? freeRenewDays,
    int? freeRenewCount,
    int? freeApprovedRentalsPerMonth,
    double? rentalCommissionPercent,
    double? renterCommissionPercent,
    double? proCommissionPercent,
    double? agencyCommissionPercent,
  }) {
    return MonetizationSettings(
      fees: fees ?? this.fees,
      shortStayListingFee: shortStayListingFee ?? this.shortStayListingFee,
      longTermListingFee: longTermListingFee ?? this.longTermListingFee,
      pelleDays: pelleDays ?? this.pelleDays,
      freeListingDays: freeListingDays ?? this.freeListingDays,
      freeListingMaxCount: freeListingMaxCount ?? this.freeListingMaxCount,
      freePelleDays: freePelleDays ?? this.freePelleDays,
      freePellePerListingCount: freePellePerListingCount ?? this.freePellePerListingCount,
      freeLadderDays: freeLadderDays ?? this.freeLadderDays,
      freeLadderCount: freeLadderCount ?? this.freeLadderCount,
      freeUrgentDays: freeUrgentDays ?? this.freeUrgentDays,
      freeUrgentCount: freeUrgentCount ?? this.freeUrgentCount,
      freeRenewDays: freeRenewDays ?? this.freeRenewDays,
      freeRenewCount: freeRenewCount ?? this.freeRenewCount,
      freeApprovedRentalsPerMonth: freeApprovedRentalsPerMonth ?? this.freeApprovedRentalsPerMonth,
      rentalCommissionPercent: rentalCommissionPercent ?? this.rentalCommissionPercent,
      renterCommissionPercent: renterCommissionPercent ?? this.renterCommissionPercent,
      proCommissionPercent: proCommissionPercent ?? this.proCommissionPercent,
      agencyCommissionPercent: agencyCommissionPercent ?? this.agencyCommissionPercent,
      ladderPrice: ladderPrice ?? this.ladderPrice,
      pellePrice: pellePrice ?? this.pellePrice,
      urgentPrice: urgentPrice ?? this.urgentPrice,
      renewPrice: renewPrice ?? this.renewPrice,
      packageProPrice: packageProPrice ?? this.packageProPrice,
      packageAgencyPrice: packageAgencyPrice ?? this.packageAgencyPrice,
      proPackageListings: proPackageListings ?? this.proPackageListings,
      agencyPackageListings: agencyPackageListings ?? this.agencyPackageListings,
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

/// banned_keywords در سایت یک متن است (جدا با خط جدید یا ویرگول).
List<String> _splitKeywords(dynamic v) {
  if (v is List) return asStringList(v);
  if (v is String) {
    return v.split(RegExp(r'[\n,،]')).map((e) => e.trim()).where((e) => e.isNotEmpty).toList();
  }
  return [];
}
