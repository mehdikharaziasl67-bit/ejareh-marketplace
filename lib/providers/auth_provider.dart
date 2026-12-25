import 'package:flutter/foundation.dart';

import '../api/api_client.dart';
import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/user.dart';

enum AuthStatus { unknown, unauthenticated, authenticated }

class AuthProvider extends ChangeNotifier {
  final ApiClient client;
  final EjarehApi api;

  AuthStatus _status = AuthStatus.unknown;
  AppUser? _user;
  bool _busy = false;
  String? _error;

  AuthProvider(this.client, this.api) {
    client.onUnauthorized = _handleUnauthorized;
  }

  AuthStatus get status => _status;
  AppUser? get user => _user;
  bool get busy => _busy;
  String? get error => _error;
  bool get isAdmin => _user?.isAdmin ?? false;
  bool get isAuthenticated => _status == AuthStatus.authenticated;

  Future<void> bootstrap() async {
    await client.bootstrap();
    if (client.token == null) {
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }
    try {
      _user = await api.me();
      _status = AuthStatus.authenticated;
    } catch (_) {
      await client.setToken(null);
      _status = AuthStatus.unauthenticated;
    }
    notifyListeners();
  }

  void _handleUnauthorized() {
    _user = null;
    _status = AuthStatus.unauthenticated;
    client.setToken(null);
    notifyListeners();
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
      final res = await api.verifyOtp(phone, code);
      final token = (res['token'] ?? res['accessToken'] ?? res['access_token'])?.toString();
      if (token == null || token.isEmpty) {
        throw const ApiException(0, 'پاسخ سرور فاقد توکن معتبر است.');
      }
      await client.setToken(token);
      final userJson = res['user'];
      _user = userJson is Map ? AppUser.fromJson(Map<String, dynamic>.from(userJson)) : await api.me();
      _status = AuthStatus.authenticated;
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
    notifyListeners();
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

  Future<void> submitKyc({required String nationalCode, required String bankCardLast4}) async {
    await api.submitKyc(nationalCode: nationalCode, bankCardLast4: bankCardLast4);
    _user = _user?.copyWith(kycStatus: 'pending');
    notifyListeners();
  }

  void _setBusy(bool v) {
    _busy = v;
    notifyListeners();
  }
}
