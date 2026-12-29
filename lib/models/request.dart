import 'json_helpers.dart';

class RentalRequest {
  final String id;
  final String listingId;
  final String? listingTitle;
  final String? listingImage;
  final String? renterId;
  final String? renterName;
  final String? ownerId;
  final String? ownerName;
  final String? startDate;
  final String? endDate;
  final int? totalPrice;
  final int? deposit;
  final String status; // pending | approved | active | completed | cancelled | rejected
  final String? createdAt;
  final int? lateFeeAmount;

  // ----- فیلدهای پاسخ واقعی سایت (GET /api/me → requests[]) -----
  final int? days;
  final int? rentalFee;
  final String? roleView; // 'owner' | 'renter' — از نگاه کاربر فعلی
  final String? counterpartyName;
  final bool counterpartyVerified;
  final String? contractCode;
  final String? guaranteeNote;
  final int? lateFeePerDay; // جریمه‌ی هر روز تأخیر (سرور محاسبه می‌کند)
  final List<String> handoverPhotos;
  final String? handoverNote;
  final bool handoverConfirmedByOwner;
  final bool handoverConfirmedByRenter;
  final List<String> returnPhotos;
  final String? returnNote;
  final bool returnConfirmedByOwner;
  final bool returnConfirmedByRenter;
  final int? extensionRequestedDays;
  final String extensionStatus; // none | pending | approved | rejected
  final bool reminderSent;
  final bool renterReviewed;
  // کارمزد تأیید اجاره ماهانه (سهمیه رایگان ماهانه به‌ازای هر مالک؛ مازاد با پرداخت کارمزد)
  final String? approvedAt;
  final int commissionAmount;
  final String commissionStatus; // none | pending_payment | paid | waived
  final String? commissionOrderCode;
  final int? monthlyApprovedCount; // فقط مالک (از GET /api/me)
  final int? freeMonthlyApprovedLimit; // فقط مالک (از GET /api/me)
  final double? commissionPercent; // فقط مالک
  // صورت‌حساب شفاف درخواست (از GET /api/me → requests) — همه additive و nullable
  final double? appliedCommissionPercent; // درصد اعمال‌شده کارمزد مالک
  final double? renterCommissionPercent; // سهم اجاره‌گیرنده (پیش‌فرض سرور ۰)
  final int? renterCommissionAmount; // مبلغ سهم اجاره‌گیرنده (تومان)

  const RentalRequest({
    required this.id,
    required this.listingId,
    this.listingTitle,
    this.listingImage,
    this.renterId,
    this.renterName,
    this.ownerId,
    this.ownerName,
    this.startDate,
    this.endDate,
    this.totalPrice,
    this.deposit,
    this.status = 'pending',
    this.createdAt,
    this.lateFeeAmount,
    this.days,
    this.rentalFee,
    this.roleView,
    this.counterpartyName,
    this.counterpartyVerified = false,
    this.contractCode,
    this.guaranteeNote,
    this.lateFeePerDay,
    this.handoverPhotos = const [],
    this.handoverNote,
    this.handoverConfirmedByOwner = false,
    this.handoverConfirmedByRenter = false,
    this.returnPhotos = const [],
    this.returnNote,
    this.returnConfirmedByOwner = false,
    this.returnConfirmedByRenter = false,
    this.extensionRequestedDays,
    this.extensionStatus = 'none',
    this.reminderSent = false,
    this.renterReviewed = false,
    this.approvedAt,
    this.commissionAmount = 0,
    this.commissionStatus = 'none',
    this.commissionOrderCode,
    this.monthlyApprovedCount,
    this.freeMonthlyApprovedLimit,
    this.commissionPercent,
    this.appliedCommissionPercent,
    this.renterCommissionPercent,
    this.renterCommissionAmount,
  });

  /// نقش کاربر فعلی در این درخواست: مالک است یا اجاره‌گیرنده؟
  /// (در پاسخ سایت `roleView` می‌آید؛ در حالت دمو از ownerId حدس زده می‌شود)
  bool isOwnerView(String? myUserId) {
    if (roleView == 'owner') return true;
    if (roleView == 'renter') return false;
    return myUserId != null && ownerId == myUserId;
  }

  factory RentalRequest.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['request'] ?? json);
    final listing = asMap(m['listing']);
    final roleView = asStrOrNull(m['roleView']);
    final counterpartyName = asStrOrNull(m['counterpartyName']);
    // سایت به‌جای renter_name/owner_name، طرف مقابل را می‌فرستد؛ بر اساس roleView نام‌گذاری می‌شود
    final renterName = asStrOrNull(m['renterName'] ?? m['renter_name']) ??
        (roleView == 'owner' ? counterpartyName : null);
    final ownerName = asStrOrNull(m['ownerName'] ?? m['owner_name']) ??
        (roleView == 'renter' ? counterpartyName : null);
    return RentalRequest(
      id: asId(m),
      listingId: asStr(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(m['listingTitle'] ?? listing['title']),
      listingImage: asStrOrNull(
          m['listingImage'] ?? (asList(listing['images']).isNotEmpty ? asList(listing['images']).first : null)),
      renterId: asStrOrNull(m['renterId'] ?? m['renter_id']),
      renterName: renterName,
      ownerId: asStrOrNull(m['ownerId'] ?? m['owner_id']),
      ownerName: ownerName,
      startDate: asStrOrNull(
          m['startDate'] ?? m['startDateLabel'] ?? m['start_date_label'] ?? m['start_date'] ?? m['rentalStart']),
      endDate: asStrOrNull(
          m['endDate'] ?? m['endDateLabel'] ?? m['end_date_label'] ?? m['end_date'] ?? m['rentalEnd']),
      totalPrice: asInt(m['totalPrice'] ?? m['totalEstimated'] ?? m['total_estimated'] ?? m['total_price'] ?? m['total']),
      deposit: asInt(m['deposit']),
      status: normalizeRequestStatus(asStr(m['status'], 'pending')),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      lateFeeAmount: asInt(m['lateFeeAmount'] ?? m['late_fee'] ?? m['lateFeePerDay']),
      days: asInt(m['days']),
      rentalFee: asInt(m['rentalFee'] ?? m['rental_fee']),
      roleView: roleView,
      counterpartyName: counterpartyName,
      counterpartyVerified: asBool(m['counterpartyVerified']),
      contractCode: asStrOrNull(m['contractCode'] ?? m['contract_code']),
      guaranteeNote: asStrOrNull(m['guaranteeNote'] ?? m['guarantee_note']),
      lateFeePerDay: asInt(m['lateFeePerDay'] ?? m['late_fee_per_day']),
      handoverPhotos: asStringList(m['handoverPhotos']),
      handoverNote: asStrOrNull(m['handoverNote']),
      handoverConfirmedByOwner: asBool(m['handoverConfirmedByOwner']),
      handoverConfirmedByRenter: asBool(m['handoverConfirmedByRenter']),
      returnPhotos: asStringList(m['returnPhotos']),
      returnNote: asStrOrNull(m['returnNote']),
      returnConfirmedByOwner: asBool(m['returnConfirmedByOwner']),
      returnConfirmedByRenter: asBool(m['returnConfirmedByRenter']),
      extensionRequestedDays: asInt(m['extensionRequestedDays']),
      extensionStatus: asStr(m['extensionStatus'], 'none'),
      reminderSent: asBool(m['reminderSent']),
      renterReviewed: asBool(m['renterReviewed']),
      approvedAt: asStrOrNull(m['approvedAt']),
      commissionAmount: asInt(m['commissionAmount']) ?? 0,
      commissionStatus: asStr(m['commissionStatus'], 'none'),
      commissionOrderCode: asStrOrNull(m['commissionOrderCode']),
      monthlyApprovedCount: asInt(m['monthlyApprovedCount']),
      freeMonthlyApprovedLimit: asInt(m['freeMonthlyApprovedLimit']),
      commissionPercent: asDouble(m['commissionPercent'] ?? m['appliedCommissionPercent']),
      appliedCommissionPercent:
          asDouble(m['appliedCommissionPercent'] ?? m['commissionPercent']),
      renterCommissionPercent:
          asDouble(m['renterCommissionPercent'] ?? m['renter_commission_percent']),
      renterCommissionAmount:
          asInt(m['renterCommissionAmount'] ?? m['renter_commission_amount']),
    );
  }
}

String commissionStatusLabel(String status) {
  switch (status) {
    case 'pending_payment':
      return 'در انتظار پرداخت';
    case 'paid':
      return 'پرداخت شده';
    case 'waived':
      return 'معاف';
    case 'none':
      return '—';
    default:
      return status;
  }
}

String rentalRequestStatusLabel(String status) {
  switch (status) {
    case 'pending':
      return 'در انتظار تایید';
    case 'approved':
      return 'تایید شده';
    case 'active':
      return 'در حال اجاره';
    case 'completed':
      return 'پایان‌یافته';
    case 'cancelled':
      return 'لغو شده';
    case 'rejected':
      return 'رد شده';
    default:
      return status;
  }
}

class Order {
  final String id;
  final String orderType;
  final int? amount;
  final String status; // pending_payment | paid | rejected | waived | pending_review
  final String? listingId;
  final String? listingTitle;
  final String? trackingRef;
  final String? payerCardLast4;
  final String? payerName;
  final String? receiptImageUrl;
  final String? adminNote;
  final String? createdAt;
  final int trackingAttempts; // تعداد تلاش‌های ثبت کد رهگیری (از سرور)

  // فیلدهای تکمیلی سایت (payment_orders)
  final String? orderCode;
  final int? discountAmount;
  final String? couponCode;
  final String? paymentMethod;
  final String? paidAt;

  const Order({
    required this.id,
    required this.orderType,
    this.amount,
    this.status = 'pending_payment',
    this.listingId,
    this.listingTitle,
    this.trackingRef,
    this.payerCardLast4,
    this.payerName,
    this.receiptImageUrl,
    this.adminNote,
    this.createdAt,
    this.trackingAttempts = 0,
    this.orderCode,
    this.discountAmount,
    this.couponCode,
    this.paymentMethod,
    this.paidAt,
  });

  bool get isPendingPayment => status == 'pending_payment';
  bool get isSettled => status == 'paid' || status == 'waived';

  factory Order.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['order'] ?? json);
    final listing = asMap(m['listing']);
    return Order(
      id: asId(m),
      orderType: asStr(m['orderType'] ?? m['order_type'] ?? m['type'], 'listing_fee'),
      amount: asInt(m['amount'] ?? m['price'] ?? m['fee']),
      status: normalizeOrderStatus(asStr(m['status'], 'pending_payment')),
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(m['listingTitle'] ?? listing['title']),
      trackingRef: asStrOrNull(m['trackingRef'] ?? m['tracking_ref'] ?? m['trackingCode']),
      payerCardLast4: asStrOrNull(m['payerCardLast4'] ?? m['payer_card_last4']),
      payerName: asStrOrNull(m['payerName'] ?? m['payer_name']),
      receiptImageUrl: asStrOrNull(m['receiptImageUrl'] ?? m['receipt_image_url'] ?? m['receiptImage']),
      adminNote: asStrOrNull(m['adminNote'] ?? m['admin_note'] ?? m['reviewNote']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      trackingAttempts: asInt(m['trackingAttempts'] ?? m['tracking_attempts']) ?? 0,
      orderCode: asStrOrNull(m['orderCode'] ?? m['order_code']),
      discountAmount: asInt(m['discountAmount'] ?? m['discount_amount']),
      couponCode: asStrOrNull(m['couponCode'] ?? m['coupon_code']),
      paymentMethod: asStrOrNull(m['paymentMethod'] ?? m['payment_method']),
      paidAt: asStrOrNull(m['paidAt'] ?? m['paid_at']),
    );
  }
}

String orderStatusLabel(String status) {
  switch (status) {
    case 'pending_payment':
      return 'در انتظار پرداخت';
    case 'paid':
      return 'پرداخت‌شده';
    case 'approved':
      return 'تایید شده';
    case 'rejected':
      return 'رد شده';
    case 'waived':
      return 'بخشیده شده';
    case 'pending_review':
      return 'در انتظار بررسی';
    default:
      return status;
  }
}

/// سایت وضعیت درخواست را فارسی ذخیره می‌کند؛ اپ داخلی با مقادیر انگلیسی کار می‌کند.
/// وضعیت «رد شده» در سرور وجود ندارد (رد مالک = «لغو شده» از وضعیت در انتظار تایید).
String normalizeRequestStatus(String s) {
  switch (s.trim()) {
    case 'در انتظار تایید':
      return 'pending';
    case 'تایید شده':
      return 'approved';
    case 'در حال اجاره':
      return 'active';
    case 'پایان‌یافته':
    case 'پایان یافته':
      return 'completed';
    case 'لغو شده':
      return 'cancelled';
    case 'رد شده':
      return 'rejected';
    default:
      return s;
  }
}

/// تبدیل کلید داخلی اپ به مقدار فارسی مورد انتظار سرور (بدنه‌ی PATCH status).
/// توجه: `rejected` در سرور وجود ندارد و معادلش برای مالک «لغو شده» است.
String requestStatusToSite(String s) {
  switch (s.trim()) {
    case 'pending':
      return 'در انتظار تایید';
    case 'approved':
      return 'تایید شده';
    case 'active':
      return 'در حال اجاره';
    case 'completed':
      return 'پایان‌یافته';
    case 'cancelled':
    case 'rejected':
      return 'لغو شده';
    default:
      // اگر از قبل فارسیِ معتبر سرور بود دست نخورده می‌ماند
      return s.trim();
  }
}

/// جدول payment_orders سایت وضعیت «pending» و «awaiting_review» دارد.
String normalizeOrderStatus(String s) {
  switch (s) {
    case 'pending':
      return 'pending_payment';
    case 'awaiting_review':
      return 'pending_review';
    default:
      return s;
  }
}

/// خلاصه‌ی یک آگهیِ کاربر در صورتحساب سایت (`listingsMeta` در GET /api/me/billing).
/// این‌ها آگهی‌های در انتظار پرداخت/بررسی/ردشده را هم شامل می‌شوند که در بازار عمومی نیستند.
class ListingMeta {
  final String id;
  final String title;
  final String description;
  final String city;
  final String neighborhood;
  final int? priceDaily;
  final int? deposit;
  final String status;
  final String? paymentStatus;
  final bool isUrgent;
  final bool isPelle;
  final String? pelleUntil;
  final int ladderCount;
  final String? ladderedAt;
  final String? expiresAt;
  final int? listingFeeAmount;
  final String? rejectionReason;
  final String? reviewedAt;
  // سهمیه‌های ارتقای رایگان و امکان ارتقا (از listingsMeta سرور)
  final bool canPromoteActive;
  final bool freePelleAvailable;
  final int? freePelleRemaining;
  final int? freeLadderRemaining;
  final int? freeUrgentRemaining;
  final int? freeRenewRemaining;

  const ListingMeta({
    required this.id,
    this.title = '',
    this.description = '',
    this.city = '',
    this.neighborhood = '',
    this.priceDaily,
    this.deposit,
    this.status = 'active',
    this.paymentStatus,
    this.isUrgent = false,
    this.isPelle = false,
    this.pelleUntil,
    this.ladderCount = 0,
    this.ladderedAt,
    this.expiresAt,
    this.listingFeeAmount,
    this.rejectionReason,
    this.reviewedAt,
    this.canPromoteActive = false,
    this.freePelleAvailable = false,
    this.freePelleRemaining,
    this.freeLadderRemaining,
    this.freeUrgentRemaining,
    this.freeRenewRemaining,
  });

  bool get isLadder => ladderCount > 0;

  factory ListingMeta.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return ListingMeta(
      id: asId(m),
      title: asStr(m['title']),
      description: asStr(m['description']),
      city: asStr(m['city']),
      neighborhood: asStr(m['neighborhood']),
      priceDaily: asInt(m['priceDaily']),
      deposit: asInt(m['deposit']),
      status: asStr(m['status'], 'active'),
      paymentStatus: asStrOrNull(m['paymentStatus']),
      isUrgent: asBool(m['isUrgent']),
      isPelle: asBool(m['isPelle']),
      pelleUntil: asStrOrNull(m['pelleUntil']),
      ladderCount: asInt(m['ladderCount']) ?? 0,
      ladderedAt: asStrOrNull(m['ladderedAt']),
      expiresAt: asStrOrNull(m['expiresAt']),
      listingFeeAmount: asInt(m['listingFeeAmount']),
      rejectionReason: asStrOrNull(m['rejectionReason']),
      reviewedAt: asStrOrNull(m['reviewedAt']),
      canPromoteActive: asBool(m['canPromoteActive']),
      freePelleAvailable: asBool(m['freePelleAvailable']),
      freePelleRemaining: asInt(m['freePelleRemaining']),
      freeLadderRemaining: asInt(m['freeLadderRemaining']),
      freeUrgentRemaining: asInt(m['freeUrgentRemaining']),
      freeRenewRemaining: asInt(m['freeRenewRemaining']),
    );
  }

  /// تبدیل به JSON سازگار با Listing.fromJson برای ادغام در فهرست «آگهی‌های من»
  Map<String, dynamic> toListingJson() => {
        'id': id,
        'title': title,
        'description': description,
        'city': city,
        'neighborhood': neighborhood,
        'priceDaily': priceDaily,
        'deposit': deposit,
        'status': status,
        'paymentStatus': paymentStatus,
        'isUrgent': isUrgent,
        'isPelle': isPelle,
        'pelleUntil': pelleUntil,
        'ladderCount': ladderCount,
        'ladderedAt': ladderedAt,
        'expiresAt': expiresAt,
        'listingFeeAmount': listingFeeAmount,
        'rejectionReason': rejectionReason,
        'reviewedAt': reviewedAt,
      };
}

/// پاسخ کامل GET /api/me/billing سایت
class BillingOverview {
  final List<Order> orders;
  final List<ListingMeta> listingsMeta;
  final String monetizationPlan; // free | pro | agency
  final int adCreditBalance;
  final int walletBalance; // موجودی کیف پول (تومان) — additive از سرور
  final bool smsOptIn;
  final String kycStatus;
  final String? nationalCodeMasked;
  final String? bankCardLast4;
  final double renterRating;
  final int renterReviewCount;
  final bool isBlacklisted;
  // سهمیه‌های ثبت و پله رایگان (سرور)
  final bool freeListingEligible;
  final String? freeListingUntil;
  final int? freeListingRemaining;
  final bool freePelleWindowActive;
  final int? freePelleUserRemaining;
  final int? freePelleUsedCount;
  final String? freePelleUntil;

  const BillingOverview({
    this.orders = const [],
    this.listingsMeta = const [],
    this.monetizationPlan = 'free',
    this.adCreditBalance = 0,
    this.walletBalance = 0,
    this.smsOptIn = true,
    this.kycStatus = 'unverified',
    this.nationalCodeMasked,
    this.bankCardLast4,
    this.renterRating = 5,
    this.renterReviewCount = 0,
    this.isBlacklisted = false,
    this.freeListingEligible = false,
    this.freeListingUntil,
    this.freeListingRemaining,
    this.freePelleWindowActive = false,
    this.freePelleUserRemaining,
    this.freePelleUsedCount,
    this.freePelleUntil,
  });

  factory BillingOverview.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['billing'] ?? json);
    return BillingOverview(
      orders: asList(m['orders'] ?? m['invoices'] ?? m['items'])
          .map((e) => Order.fromJson(asMap(e)))
          .toList(),
      listingsMeta: asList(m['listingsMeta'])
          .map((e) => ListingMeta.fromJson(asMap(e)))
          .toList(),
      monetizationPlan: asStr(m['monetizationPlan'], 'free'),
      adCreditBalance: asInt(m['adCreditBalance']) ?? 0,
      walletBalance: asInt(m['walletBalance'] ??
              m['wallet_balance'] ??
              asMap(m['wallet'])['balance'] ??
              m['balance']) ??
          0,
      smsOptIn: asBool(m['smsOptIn'], true),
      kycStatus: asStr(m['kycStatus'], 'unverified'),
      nationalCodeMasked: asStrOrNull(m['nationalCodeMasked']),
      bankCardLast4: asStrOrNull(m['bankCardLast4']),
      renterRating: asDouble(m['renterRating']) ?? 5,
      renterReviewCount: asInt(m['renterReviewCount']) ?? 0,
      isBlacklisted: asBool(m['isBlacklisted']),
      freeListingEligible: asBool(m['freeListingEligible']),
      freeListingUntil: asStrOrNull(m['freeListingUntil']),
      freeListingRemaining: asInt(m['freeListingRemaining']),
      freePelleWindowActive: asBool(m['freePelleWindowActive']),
      freePelleUserRemaining: asInt(m['freePelleUserRemaining']),
      freePelleUsedCount: asInt(m['freePelleUsedCount']),
      freePelleUntil: asStrOrNull(m['freePelleUntil']),
    );
  }
}
