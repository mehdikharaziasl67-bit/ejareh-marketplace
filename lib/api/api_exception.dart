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
