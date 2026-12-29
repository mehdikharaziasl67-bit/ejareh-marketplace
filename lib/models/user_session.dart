import 'json_helpers.dart';

/// یک نشست فعال کاربر — پاسخ GET /api/me/sessions
/// (مدیریت نشست‌ها: مشاهده و لغو نشست‌های دیگر دستگاه‌ها)
class UserSessionItem {
  final String id;
  final String? ipAddress;
  final String? userAgent;
  final String? deviceLabel;
  final String? createdAt;
  final String? lastSeenAt;
  final bool isCurrent;

  const UserSessionItem({
    this.id = '',
    this.ipAddress,
    this.userAgent,
    this.deviceLabel,
    this.createdAt,
    this.lastSeenAt,
    this.isCurrent = false,
  });

  factory UserSessionItem.fromJson(Map<String, dynamic> json) {
    final m = asMap(json);
    return UserSessionItem(
      id: asId(m),
      ipAddress: asStrOrNull(m['ipAddress']),
      userAgent: asStrOrNull(m['userAgent']),
      deviceLabel: asStrOrNull(m['deviceLabel']),
      createdAt: asStrOrNull(m['createdAt']),
      lastSeenAt: asStrOrNull(m['lastSeenAt']),
      isCurrent: asBool(m['isCurrent']),
    );
  }
}
