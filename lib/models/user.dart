import 'json_helpers.dart';

class AppUser {
  final String id;
  final String phone;
  final String? fullName;
  final String? email;
  final String? city;
  final String? nationalCode; // کد ملی (پیش‌شرط صورت‌جلسه تحویل/بازگشت)
  final String? bankCardLast4; // ۴ رقم آخر کارت
  final String? lastSearchCity; // انتخاب شهر ذخیره‌شده (هم‌تراز سایت)
  final String? role;
  final bool smsOptIn;
  final String kycStatus; // none | pending | verified | rejected
  final bool isVerified;
  final bool isBlacklisted;
  final double rating;
  final int ratingCount;
  final int adCredits;
  final String? monetizationPlan;
  final String? avatarUrl;
  final int completedRentals;

  const AppUser({
    required this.id,
    required this.phone,
    this.fullName,
    this.email,
    this.city,
    this.nationalCode,
    this.bankCardLast4,
    this.lastSearchCity,
    this.role,
    this.smsOptIn = true,
    this.kycStatus = 'none',
    this.isVerified = false,
    this.isBlacklisted = false,
    this.rating = 0,
    this.ratingCount = 0,
    this.adCredits = 0,
    this.monetizationPlan,
    this.avatarUrl,
    this.completedRentals = 0,
  });

  bool get kycVerified => kycStatus == 'verified';

  factory AppUser.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['user'] ?? json); // بعضی اندپوینت‌ها {user:{...}} می‌دهند
    final kycRaw = m['kyc'];
    String kycStatus = asStr(m['kycStatus'] ?? m['kyc_status'], '');
    if (kycStatus == 'unverified') kycStatus = 'none'; // سایت: unverified ↔ اپ: none
    if (kycStatus.isEmpty) {
      if (kycRaw is Map) {
        kycStatus = asStr(kycRaw['status'], 'none');
      } else if (kycRaw == true) {
        kycStatus = 'verified';
      } else {
        kycStatus = 'none';
      }
    }
    return AppUser(
      id: asId(m),
      phone: asStr(m['phone']),
      fullName: asStrOrNull(m['fullName'] ?? m['full_name']),
      email: asStrOrNull(m['email']),
      city: asStrOrNull(m['city']),
      nationalCode: asStrOrNull(m['nationalCode']),
      bankCardLast4: asStrOrNull(m['bankCardLast4']),
      lastSearchCity: asStrOrNull(m['lastSearchCity']),
      role: asStrOrNull(m['role']),
      smsOptIn: asBool(m['smsOptIn'] ?? m['sms_opt_in'], true),
      kycStatus: kycStatus,
      isVerified: asBool(m['isVerified'] ?? m['verified']),
      isBlacklisted: asBool(m['isBlacklisted'] ?? m['blacklisted']),
      rating: asDouble(m['rating'] ?? m['avgRating'] ?? m['renterRating']) ?? 0,
      ratingCount: asInt(m['ratingCount'] ?? m['reviewCount'] ?? m['reviewsCount']) ?? 0,
      adCredits: asInt(m['adCredits'] ?? m['credits'] ?? m['ad_credits'] ?? m['adCreditBalance']) ?? 0,
      monetizationPlan: asStrOrNull(m['monetizationPlan'] ?? m['monetization_plan']),
      avatarUrl: asStrOrNull(m['avatarUrl'] ?? m['avatar']),
      completedRentals: asInt(m['completedRentals'] ?? m['rentalsCompleted']) ?? 0,
    );
  }

  AppUser copyWith({
    String? fullName,
    String? email,
    String? city,
    String? nationalCode,
    String? bankCardLast4,
    String? lastSearchCity,
    String? role,
    bool? smsOptIn,
    String? kycStatus,
    String? monetizationPlan,
    int? adCredits,
  }) {
    return AppUser(
      id: id,
      phone: phone,
      fullName: fullName ?? this.fullName,
      email: email ?? this.email,
      city: city ?? this.city,
      nationalCode: nationalCode ?? this.nationalCode,
      bankCardLast4: bankCardLast4 ?? this.bankCardLast4,
      lastSearchCity: lastSearchCity ?? this.lastSearchCity,
      role: role ?? this.role,
      smsOptIn: smsOptIn ?? this.smsOptIn,
      kycStatus: kycStatus ?? this.kycStatus,
      isVerified: isVerified,
      isBlacklisted: isBlacklisted,
      rating: rating,
      ratingCount: ratingCount,
      adCredits: adCredits ?? this.adCredits,
      monetizationPlan: monetizationPlan ?? this.monetizationPlan,
      avatarUrl: avatarUrl,
      completedRentals: completedRentals,
    );
  }
}
