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
  });

  factory RentalRequest.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['request'] ?? json);
    final listing = asMap(m['listing']);
    return RentalRequest(
      id: asId(m),
      listingId: asStr(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(m['listingTitle'] ?? listing['title']),
      listingImage: asStrOrNull(m['listingImage'] ?? (asList(listing['images']).isNotEmpty ? asList(listing['images']).first : null)),
      renterId: asStrOrNull(m['renterId'] ?? m['renter_id']),
      renterName: asStrOrNull(m['renterName'] ?? m['renter_name']),
      ownerId: asStrOrNull(m['ownerId'] ?? m['owner_id']),
      ownerName: asStrOrNull(m['ownerName'] ?? m['owner_name']),
      startDate: asStrOrNull(m['startDate'] ?? m['startDateLabel'] ?? m['start_date_label'] ?? m['start_date'] ?? m['rentalStart']),
      endDate: asStrOrNull(m['endDate'] ?? m['endDateLabel'] ?? m['end_date_label'] ?? m['end_date'] ?? m['rentalEnd']),
      totalPrice: asInt(m['totalPrice'] ?? m['totalEstimated'] ?? m['total_estimated'] ?? m['total_price'] ?? m['total']),
      deposit: asInt(m['deposit']),
      status: normalizeRequestStatus(asStr(m['status'], 'pending')),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      lateFeeAmount: asInt(m['lateFeeAmount'] ?? m['late_fee']),
    );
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
  final String status; // pending_payment | paid | rejected | waived
  final String? listingId;
  final String? listingTitle;
  final String? trackingRef;
  final String? payerCardLast4;
  final String? payerName;
  final String? receiptImageUrl;
  final String? adminNote;
  final String? createdAt;
  final int trackingAttempts; // تعداد تلاش‌های ثبت کد رهگیری (سمت کلاینت هم پیگیری می‌شود)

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
  });

  bool get isPendingPayment => status == 'pending_payment';

  factory Order.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['order'] ?? json);
    final listing = asMap(m['listing']);
    return Order(
      id: asId(m),
      orderType: asStr(m['orderType'] ?? m['order_type'] ?? m['type'], 'listing_fee'),
      amount: asInt(m['amount'] ?? m['price'] ?? m['fee']),
      status: normalizeOrderStatus(asStr(m['status'], 'pending_payment')),
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(listing['title']),
      trackingRef: asStrOrNull(m['trackingRef'] ?? m['tracking_ref'] ?? m['trackingCode']),
      payerCardLast4: asStrOrNull(m['payerCardLast4'] ?? m['payer_card_last4']),
      payerName: asStrOrNull(m['payerName'] ?? m['payer_name']),
      receiptImageUrl: asStrOrNull(m['receiptImageUrl'] ?? m['receipt_image_url'] ?? m['receiptImage']),
      adminNote: asStrOrNull(m['adminNote'] ?? m['admin_note'] ?? m['reviewNote']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      trackingAttempts: asInt(m['trackingAttempts'] ?? m['tracking_attempts']) ?? 0,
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
/// وضعیت‌های «در حال اجاره»، «پایان‌یافته» و «لغو شده» باید با کد سرور تطبیق داده شوند.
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
