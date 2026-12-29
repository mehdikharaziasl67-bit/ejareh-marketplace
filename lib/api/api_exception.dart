class ApiException implements Exception {
  final int statusCode;
  final String message; // پیام فارسی مناسب نمایش به کاربر
  final dynamic details;

  const ApiException(this.statusCode, this.message, [this.details]);

  bool get isOffline => statusCode == 0;
  bool get isUnauthorized => statusCode == 401;
  bool get isNotFound => statusCode == 404;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// پرداخت کارمزد تأیید اجاره لازم است (۴۰۲) — RentalCommissionPaymentError در وب:
/// سرور برای تأیید این درخواست، سفارش کارمزد ساخته و پرداخت آن شرط نهایی شدن تأیید است.
class RentalCommissionRequiredException extends ApiException {
  final String orderId;
  final String orderCode;
  final int commissionAmount;

  /// درصد کارمزد؛ اگر سرور نفرستاده باشد null می‌ماند (در اپ هاردکد نمی‌شود)
  final double? commissionPercent;
  final int monthlyApprovedCount;
  final int freeMonthlyLimit;

  const RentalCommissionRequiredException({
    required String message,
    required this.orderId,
    required this.orderCode,
    required this.commissionAmount,
    this.commissionPercent,
    required this.monthlyApprovedCount,
    required this.freeMonthlyLimit,
  }) : super(402, message);

  bool get requiresCommissionPayment => true;
}
