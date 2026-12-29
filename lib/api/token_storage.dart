import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// ذخیره امن توکن نشست کاربر.
/// توکن در حالت عادی داخل Keystore اندروید (flutter_secure_storage) رمزنگاری‌شده
/// نگه داشته می‌شود تا با استخراج فایل‌های داخلی اپ یا بکاپ، قابل خواندن مستقیم نباشد.
/// مهاجرت خودکار از نسخه قبلی (SharedPreferences متن ساده) انجام می‌شود و
/// در صورت خطای Keystore روی دستگاه خاص، به ذخیره قبلی برمی‌گردد تا کاربر قفل نشود.
class TokenStorage {
  static const _tokenKey = 'ejareh_auth_token';

  static const FlutterSecureStorage _secure = FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  Future<String?> read() async {
    try {
      final secure = await _secure.read(key: _tokenKey);
      if (secure != null && secure.isNotEmpty) return secure;
    } catch (_) {
      // Keystore در دسترس نبود؛ به مسیر قدیمی برمی‌گردیم.
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      final legacy = prefs.getString(_tokenKey);
      if (legacy != null && legacy.isNotEmpty) {
        // مهاجرت شفاف به ذخیره امن (در write نسخه ساده حذف می‌شود)
        await write(legacy);
        return legacy;
      }
    } catch (_) {}
    return null;
  }

  Future<void> write(String token) async {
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
  }

  Future<void> clear() async {
    try {
      await _secure.delete(key: _tokenKey);
    } catch (_) {}
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
    } catch (_) {}
  }
}
