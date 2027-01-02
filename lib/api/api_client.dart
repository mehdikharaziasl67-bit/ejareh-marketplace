import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';

import '../core/app_config.dart';
import 'api_exception.dart';
import 'token_storage.dart';
import '../models/json_helpers.dart';

export '../core/app_config.dart' show kApiBaseUrl, kDemoMode;

class ApiClient {
  final String baseUrl;
  final TokenStorage _tokenStorage = TokenStorage();

  bool get hasToken => _token != null && _token!.isNotEmpty;
  String? _token;
  Future<void> Function()? onUnauthorized; // برای خارج کردن کاربر پس از ۴۰۱

  ApiClient({this.baseUrl = kApiBaseUrl, http.Client? httpClient})
      : _http = httpClient ?? _createHttpClient();

  final http.Client _http;

  /// پین‌های SHA-256 گواهی سرور (base64 از DER)، با کاما جدا شده.
  /// فقط در بیلد انتشار با --dart-define=API_CERT_PINS=... فعال می‌شود؛
  /// در توسعه (IP لوکال) خالی است و اعتبارسنجی عادی سیستم انجام می‌شود.
  /// وقتی پین تعریف شده باشد، گواهی‌ای که هشش در فهرست نباشد — حتی اگر
  /// برای مرورگر معتبر به نظر برسد — رد می‌شود (دفاع در برابر MITM و
  /// فیلترشکن‌های واسطه‌ای).
  static const String _certPinsRaw = String.fromEnvironment('API_CERT_PINS', defaultValue: '');

  static http.Client _createHttpClient() {
    final io = HttpClient();
    if (_certPinsRaw.trim().isNotEmpty) {
      io.badCertificateCallback = (cert, host, port) => _isPinnedCertificateOk(cert);
    }
    return IOClient(io);
  }

  static bool _isPinnedCertificateOk(X509Certificate cert) {
    final pins = _certPinsRaw
        .split(',')
        .map((e) => e.trim())
        .where((e) => e.isNotEmpty)
        .toSet();
    if (pins.isEmpty) return true;
    final pin = base64Encode(sha256.convert(cert.der).bytes);
    return pins.contains(pin);
  }

  String? get token => _token;

  bool _tokenExpiredOnBootstrap = false;

  /// در آخرین bootstrap، توکن ذخیره‌شده به‌علت گذشتن مهلت نگهداری (۱۵ روز)
  /// یا مهلت سرور پاک شده است — یعنی سشن قبلی منقضی بوده، نه اینکه مهمان باشیم.
  bool get tokenExpiredOnBootstrap => _tokenExpiredOnBootstrap;

  Future<void> setToken(String? token, {DateTime? expiresAt}) async {
    _token = token;
    if (token == null) {
      await _tokenStorage.clear();
    } else {
      await _tokenStorage.write(token, expiresAt: expiresAt);
    }
  }

  Future<void> bootstrap() async {
    _token = await _tokenStorage.read();
    _tokenExpiredOnBootstrap = _tokenStorage.expiredOnLastRead;
  }

  /// هدرها: روی همه‌ی درخواست‌ها (به‌ویژه POST/PATCH/DELETE احرازشده)
  /// هدر `x-requested-with: Ejareh-Web` فرستاده می‌شود؛ سرور برای
  /// درخواست‌های کوکی‌محور بدون این هدر پاسخ ۴۰۳ می‌دهد.
  static const mutatingMethods = {'POST', 'PATCH', 'DELETE'};

  Map<String, String> _headers({bool auth = true, String method = 'GET'}) {
    final h = <String, String>{
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'x-requested-with': 'Ejareh-Web',
    };
    h['x-client-platform'] = 'mobile'; // سرور سایت با این هدر توکن موبایل برمی‌گرداند
    if (auth && _token != null) {
      h['Authorization'] = 'Bearer $_token';
      h['Cookie'] = 'ejareh_session=$_token'; // نشست سایت با کوکی ejareh_session است
    }
    // اطمینان صریح: متدهای تغییر‌دهنده حتماً هدر اجباری سرور را دارند
    assert(mutatingMethods.contains(method) || method == 'GET');
    return h;
  }

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = Uri.parse(baseUrl);
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    return base.replace(
      path: '${base.path}$normalizedPath'.replaceAll('//', '/'),
      queryParameters: query,
    );
  }

  Future<dynamic> get(String path, {Map<String, String>? query, bool auth = true}) =>
      _send('GET', path, query: query, auth: auth);

  Future<dynamic> post(String path, {Object? body, bool auth = true}) =>
      _send('POST', path, body: body, auth: auth);

  Future<dynamic> patch(String path, {Object? body, bool auth = true}) =>
      _send('PATCH', path, body: body, auth: auth);

  Future<dynamic> delete(String path, {Object? body, bool auth = true}) =>
      _send('DELETE', path, body: body, auth: auth);

  Future<dynamic> _send(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
    bool auth = true,
    int retries = 1,
  }) async {
    final uri = _uri(path, query);
    late http.Response response;
    var attempt = 0;
    while (true) {
      try {
        final encoded = body == null ? null : jsonEncode(body);
        switch (method) {
          case 'GET':
            response = await _http.get(uri, headers: _headers(auth: auth, method: method)).timeout(const Duration(seconds: 20));
            break;
          case 'POST':
            response = await _http.post(uri, headers: _headers(auth: auth, method: method), body: encoded).timeout(const Duration(seconds: 30));
            break;
          case 'PATCH':
            response = await _http.patch(uri, headers: _headers(auth: auth, method: method), body: encoded).timeout(const Duration(seconds: 30));
            break;
          case 'DELETE':
            response = await _http.delete(uri, headers: _headers(auth: auth, method: method), body: encoded).timeout(const Duration(seconds: 30));
            break;
          default:
            throw const ApiException(0, 'متد غیرمجاز');
        }
        break; // موفقیت در پاسخ HTTP
      } on SocketException {
        if (attempt >= retries) {
          throw const ApiException(0, 'اتصال به اینترنت برقرار نیست. لطفاً اتصال خود را بررسی کنید.');
        }
      } on HttpException {
        if (attempt >= retries) {
          throw const ApiException(0, 'خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.');
        }
      } on TimeoutException {
        if (attempt >= retries) {
          throw const ApiException(0, 'پاسخ سرور بیش از حد طول کشید. دوباره تلاش کنید.');
        }
      } on TlsException {
        // گواهی سرور رد شد (پینینگ یا MITM) — پیام امن و بدون جزئیات فنی
        throw const ApiException(0, 'اتصال امن با سرور برقرار نشد. لطفاً دوباره تلاش کنید.');
      } on FormatException {
        throw const ApiException(0, 'پاسخ نامعتبر از سرور دریافت شد.');
      }
      attempt++;
      await Future.delayed(Duration(milliseconds: 400 * attempt));
    }
    return _decode(response);
  }

  dynamic _decode(http.Response response) {
    final code = response.statusCode;
    dynamic decoded;
    if (response.body.isNotEmpty) {
      try {
        decoded = jsonDecode(response.body);
      } catch (_) {
        decoded = null;
      }
    }
    if (code >= 200 && code < 300) return decoded ?? <String, dynamic>{};

    // استخراج پیام خطا از بدنه‌ی سرور در صورت وجود
    String? serverMessage;
    if (decoded is Map) {
      final m = Map<String, dynamic>.from(decoded);
      serverMessage = asStrOrNull(m['message']) ??
          asStrOrNull(m['error']) ??
          asStrOrNull(m['detail']) ??
          (asList(m['errors']).isNotEmpty ? m['errors'].first.toString() : null);
    }

    switch (code) {
      case 400:
        throw ApiException(code, serverMessage ?? 'اطلاعات ارسالی نامعتبر است.', decoded);
      case 401:
        onUnauthorized?.call();
        throw ApiException(code, serverMessage ?? 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.', decoded);
      case 403:
        throw ApiException(code, serverMessage ?? 'شما اجازه انجام این عملیات را ندارید.', decoded);
      case 404:
        throw ApiException(code, serverMessage ?? 'اطلاعات مورد نظر یافت نشد.', decoded);
      case 409:
        throw ApiException(code, serverMessage ?? 'این مورد قبلاً ثبت شده است.', decoded);
      case 422:
        throw ApiException(code, serverMessage ?? 'اطلاعات واردشده نامعتبر است.', decoded);
      case 429:
        throw ApiException(code, serverMessage ?? 'تعداد درخواست‌ها بیش از حد مجاز است؛ کمی صبر کنید.', decoded);
      default:
        if (code >= 500) {
          throw ApiException(code, serverMessage ?? 'خطای سرور رخ داد. لطفاً بعداً تلاش کنید.', decoded);
        }
        throw ApiException(code, serverMessage ?? 'خطای ناشناخته رخ داد ($code).', decoded);
    }
  }

}
