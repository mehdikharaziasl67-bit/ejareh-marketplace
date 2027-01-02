import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// ذخیره امن توکن نشست کاربر.
/// توکن در حالت عادی داخل Keystore اندروید (flutter_secure_storage) رمزنگاری‌شده
/// نگه داشته می‌شود تا با استخراج فایل‌های داخلی اپ یا بکاپ، قابل خواندن مستقیم نباشد.
/// مهاجرت خودکار از نسخه قبلی (SharedPreferences متن ساده) انجام می‌شود و
/// در صورت خطای Keystore روی دستگاه خاص، به ذخیره قبلی برمی‌گردد تا کاربر قفل نشود.
class TokenStorage {
  static const _tokenKey = 'ejareh_auth_token';
  static const _savedAtKey = 'ejareh_auth_token_saved_at';
  static const _expiresAtKey = 'ejareh_auth_token_expires_at';

  /// نشان «سشن منقضی شده» — بین اجرای بک‌گراند (چک پیام‌ها) و اجرای اصلی اپ
  /// مشترک می‌ماند تا اگر توکن منقضی اول در بک‌گراند پاک شد هم، اپ اصلی
  /// کاربر را به صفحه ورود ببرد نه مرور مهمان. با ورود موفق بعدی پاک می‌شود.
  static const _expiredMarkerKey = 'ejareh_session_expired_marker';

  /// مدت نگهداری سشن کاربر در اپ: ۱۵ روز از زمان ورود (ثابت؛ با باز شدن
  /// اپ تمدید نمی‌شود). اگر سرور مهلت زودتری بدهد (`expiresAt` هنگام ورود)،
  /// همان مهلت زودتر ملاک است.
  static const Duration sessionRetention = Duration(days: 15);

  bool _expiredOnLastRead = false;

  /// آیا آخرین خواندن، توکنی را پیدا کرد که مهلتش (۱۵ روز/expiresAt سرور) گذشته بود؟
  /// تا لایه بالاتر (AuthProvider) سشن را «منقضی» بداند و کاربر به ورود برود.
  bool get expiredOnLastRead => _expiredOnLastRead;

  static const FlutterSecureStorage _secure = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  Future<String?> read() async {
    _expiredOnLastRead = false;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_expiredMarkerKey) == true) _expiredOnLastRead = true;
    } catch (_) {}
    String? token;
    try {
      final secure = await _secure.read(key: _tokenKey);
      if (secure != null && secure.isNotEmpty) token = secure;
    } catch (_) {
      // Keystore در دسترس نبود؛ به مسیر قدیمی برمی‌گردیم.
    }
    if (token == null) {
      try {
        final prefs = await SharedPreferences.getInstance();
        final legacy = prefs.getString(_tokenKey);
        if (legacy != null && legacy.isNotEmpty) {
          // مهاجرت شفاف به ذخیره امن (در write نسخه ساده حذف می‌شود)
          await write(legacy);
          token = legacy;
        }
      } catch (_) {}
    }
    if (token == null) return null;
    // سقف نگهداری ۱۵ روزه (و مهلت سرور اگر زودتر باشد): توکن گذشته پاک می‌شود
    if (await _isExpired()) {
      await clear(); // clear نشان منقضی را هم پاک می‌کند؛ پس بعد از آن ست می‌شود
      _expiredOnLastRead = true;
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setBool(_expiredMarkerKey, true);
      } catch (_) {}
      return null;
    }
    return token;
  }

  /// بررسی انقضای محلی سشن: بیش از [sessionRetention] از ورود گذشته باشد، یا
  /// مهلت اعلام‌شده از سرور (`expiresAt`) رسیده باشد.
  Future<bool> _isExpired() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final now = DateTime.now();
      final savedAtMs = prefs.getInt(_savedAtKey);
      if (savedAtMs == null) {
        // کاربر نسخه قدیمی بدون زمان ورود ثبت‌شده (مهاجرت): از همین اجرا
        // ۱۵ روز مهلت می‌گیرد تا با به‌روزرسانی اپ از سیستم خارج نشود.
        await prefs.setInt(_savedAtKey, now.millisecondsSinceEpoch);
      } else if (now.difference(DateTime.fromMillisecondsSinceEpoch(savedAtMs)) > sessionRetention) {
        return true;
      }
      final expiresAtMs = prefs.getInt(_expiresAtKey);
      if (expiresAtMs != null &&
          !now.isBefore(DateTime.fromMillisecondsSinceEpoch(expiresAtMs))) {
        return true;
      }
      return false;
    } catch (_) {
      return false; // در خطای ذخیره‌سازی، سشن را بی‌دلیل از دست نمی‌دهیم
    }
  }

  Future<void> write(String token, {DateTime? expiresAt}) async {
    var storedSecurely = false;
    try {
      await _secure.write(key: _tokenKey, value: token);
      storedSecurely = true;
    } catch (_) {
      storedSecurely = false;
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      if (storedSecurely) {
        await prefs.remove(_tokenKey);
      } else {
        // آخرین راه: ذخیره ساده قبلی تا نشست کاربر از دست نرود
        await prefs.setString(_tokenKey, token);
      }
    } catch (_) {}
    // زمان ورود و مهلت سرور ثبت می‌شود تا سقف نگهداری ۱۵ روزه اعمال شود
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt(_savedAtKey, DateTime.now().millisecondsSinceEpoch);
      await prefs.remove(_expiredMarkerKey); // ورود موفق تازه: دیگر «منقضی‌شده» نیستیم
      if (expiresAt != null) {
        await prefs.setInt(_expiresAtKey, expiresAt.millisecondsSinceEpoch);
      } else {
        await prefs.remove(_expiresAtKey);
      }
    } catch (_) {}
  }

  Future<void> clear() async {
    try {
      await _secure.delete(key: _tokenKey);
    } catch (_) {}
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
      await prefs.remove(_savedAtKey);
      await prefs.remove(_expiresAtKey);
      await prefs.remove(_expiredMarkerKey);
    } catch (_) {}
  }
}
