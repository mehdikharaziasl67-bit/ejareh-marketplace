import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../core/demo_data.dart';
import '../models/user.dart';

enum AuthStatus { unknown, unauthenticated, authenticated }

class AuthProvider extends ChangeNotifier {
  final ApiClient client;
  final EjarehApi api;

  AuthStatus _status = AuthStatus.unknown;
  AppUser? _user;
  bool _busy = false;
  String? _error;
  bool _sessionExpired = false;
  bool? _ownerOverride;

  AuthProvider(this.client, this.api) {
    client.onUnauthorized = _handleUnauthorized;
  }

  AuthStatus get status => _status;
  AppUser? get user => _user;
  bool get busy => _busy;
  String? get error => _error;
  bool get isAuthenticated => _status == AuthStatus.authenticated;

  /// سشن قبلی وجود داشته ولی منقضی/باطل شده است (۴۰۱ یا ۴۰۳ هنگام بررسی
  /// شروع اپ، یا ۴۰۱ در میانه مسیر). در این حالت بعد از اسپلش کاربر مستقیم
  /// به صفحه ورود با موبایل می‌رود. مهمانِ بدون سشن و خروج دستی شامل این
  /// مورد نیستند. این رفتار مختص اپ موبایل است و عمداً با سایت متفاوت است.
  bool get sessionExpired => _sessionExpired;

  /// حالت نمایش اجاره‌دهنده (مالک)؛ از نقش پروفایل می‌آید و با سوییچ دستی کاربر عوض می‌شود
  bool get isOwnerMode => _ownerOverride ?? (_user?.role == 'owner');

  /// تغییر حالت اجاره‌گیرنده/اجاره‌دهنده و ذخیره در پروفایل (کاربر واردشده)
  Future<void> setOwnerMode(bool owner) async {
    _ownerOverride = owner;
    notifyListeners();
    if (isAuthenticated) {
      try {
        await updateProfile(role: owner ? 'owner' : 'renter');
      } catch (_) {/* تغییر محلی می‌ماند */}
    }
  }

  Future<void> bootstrap() async {
    await client.bootstrap();
    if (client.token == null) {
      // توکن بوده ولی مهلت نگهداری ۱۵ روزه (یا مهلت سرور) گذشته: سشن منقضی
      // است و کاربر مستقیم به صفحه ورود می‌رود، نه مرور مهمان.
      if (client.tokenExpiredOnBootstrap) _sessionExpired = true;
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }
    if (kDemoMode) {
      _user = DemoDataStore.instance.userFromToken(client.token);
      _status = AuthStatus.authenticated;
      notifyListeners();
      return;
    }
    try {
      _user = await api.me();
      _status = AuthStatus.authenticated;
    } on ApiException catch (e) {
      await client.setToken(null);
      _status = AuthStatus.unauthenticated;
      // توکن نامعتبر/منقضی (۴۰۱) یا حساب غیرفعال (۴۰۳): سشن منقضی است و
      // کاربر بعد از اسپلش مستقیم به صفحه ورود می‌رود، نه مرور مهمان
      if (e.statusCode == 401 || e.statusCode == 403) _sessionExpired = true;
      // حساب غیرفعال (۴۰۳ سرور): پیام دلیل را نگه می‌داریم تا در صفحه ورود دیده شود
      if (e.statusCode == 403) _error = e.message;
    } catch (_) {
      await client.setToken(null);
      _status = AuthStatus.unauthenticated;
    }
    notifyListeners();
  }

  Future<void> _handleUnauthorized() async {
    // فقط اگر سشنی برقرار بوده «منقضی» حساب می‌شود؛ مهمانِ بدون سشن، مهمان می‌ماند
    final hadSession =
        _user != null || _status == AuthStatus.authenticated || client.token != null;
    _user = null;
    _status = AuthStatus.unauthenticated;
    if (hadSession) _sessionExpired = true;
    await client.setToken(null);
    notifyListeners();
  }

  /// ورود سریع در حالت دمو (فقط وقتی DEMO_MODE=true باشد در دسترس است)
  Future<void> loginDemo() async {
    if (!kDemoMode) return;
    _setBusy(true);
    try {
      final res = await api.verifyOtp(DemoDataStore.demoUserPhone, DemoDataStore.demoOtpCode);
      final token = (res['token'] ?? '').toString();
      await client.setToken(token);
      final u = res['user'];
      _user = u is AppUser ? u : await api.me();
      _status = AuthStatus.authenticated;
      _ownerOverride = null;
      _sessionExpired = false;
      _error = null;
      notifyListeners();
    } finally {
      _setBusy(false);
    }
  }

  /// مرحله ۱: درخواست کد یک‌بارمصرف
  Future<void> requestOtp(String phone) async {
    _setBusy(true);
    try {
      await api.requestOtp(phone);
    } finally {
      _setBusy(false);
    }
  }

  /// مرحله ۲: تایید کد و ورود
  Future<void> verifyOtp(String phone, String code) async {
    _setBusy(true);
    try {
      if (kDemoMode && code != DemoDataStore.demoOtpCode) {
        throw const ApiException(422, 'در حالت دمو کد تایید 123456 است.');
      }
      final res = await api.verifyOtp(phone, code);
      final token = (res['sessionToken'] ?? res['token'] ?? res['accessToken'] ?? res['access_token'])?.toString();
      if (token == null || token.isEmpty) {
        throw const ApiException(0, 'پاسخ سرور فاقد توکن معتبر است.');
      }
      // مهلت سشن از سرور (اگر اعلام شده باشد) کنار سقف نگهداری ۱۵ روزهٔ اپ ثبت می‌شود
      final expiresAtRaw = res['expiresAt'];
      final expiresAt = expiresAtRaw is String ? DateTime.tryParse(expiresAtRaw) : null;
      await client.setToken(token, expiresAt: expiresAt);
      final userJson = res['user'];
      _user = userJson is AppUser
          ? userJson
          : (userJson is Map ? AppUser.fromJson(Map<String, dynamic>.from(userJson)) : await api.me());
      _status = AuthStatus.authenticated;
      _ownerOverride = null;
      _sessionExpired = false;
      _error = null;
      notifyListeners();
    } finally {
      _setBusy(false);
    }
  }

  Future<void> logout({bool allDevices = false}) async {
    try {
      if (allDevices) {
        await api.logoutAll();
      } else {
        await api.logout();
      }
    } catch (_) {/* حتی در خطای شبکه هم کاربر را خارج می‌کنیم */}
    await client.setToken(null);
    _user = null;
    _status = AuthStatus.unauthenticated;
    _ownerOverride = null;
    _sessionExpired = false;
    notifyListeners();
  }

  /// حذف حساب کاربری (الزامی برای کافه‌بازار)
  Future<void> deleteAccount() async {
    _setBusy(true);
    try {
      await api.deleteAccount();
      await client.setToken(null);
      _user = null;
      _status = AuthStatus.unauthenticated;
      _ownerOverride = null;
      _sessionExpired = false;
      notifyListeners();
    } finally {
      _setBusy(false);
    }
  }

  Future<void> refreshMe() async {
    try {
      _user = await api.me();
      notifyListeners();
    } catch (_) {/* سکوت */}
  }

  Future<void> updateProfile({String? fullName, String? city, String? email, String? role, bool? smsOptIn}) async {
    final updated = await api.updateMe(
      fullName: fullName,
      city: city,
      email: email,
      role: role,
      smsOptIn: smsOptIn,
    );
    _user = updated;
    notifyListeners();
  }

  Future<void> submitKyc(
      {required String fullName, required String nationalCode, required String bankCardLast4}) async {
    await api.submitKyc(fullName: fullName, nationalCode: nationalCode, bankCardLast4: bankCardLast4);
    _user = _user?.copyWith(kycStatus: 'pending');
    notifyListeners();
  }

  void _setBusy(bool v) {
    _busy = v;
    notifyListeners();
  }
}
