import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../core/app_config.dart';
import 'api_exception.dart';
import 'token_storage.dart';
import '../models/json_helpers.dart';

export '../core/app_config.dart' show kApiBaseUrl, kDemoMode;

class ApiClient {
  final String baseUrl;
  final TokenStorage _tokenStorage = TokenStorage();
  String? _token;
  Future<void> Function()? onUnauthorized; // برای خارج کردن کاربر پس از ۴۰۱

  ApiClient({this.baseUrl = kApiBaseUrl});

  String? get token => _token;

  Future<void> setToken(String? token) async {
    _token = token;
    if (token == null) {
      await _tokenStorage.clear();
    } else {
      await _tokenStorage.write(token);
    }
  }

  Future<void> bootstrap() async {
    _token = await _tokenStorage.read();
  }

  Map<String, String> _headers({bool auth = true}) {
    final h = <String, String>{
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    };
    h['x-requested-with'] = 'Ejareh-Web'; // سایت برای نوشتن این هدر را می‌خواهد
    if (auth && _token != null) {
      h['Authorization'] = 'Bearer $_token';
      h['Cookie'] = 'ejareh_session=$_token'; // نشست سایت با کوکی ejareh_session است
    }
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
            response = await http.get(uri, headers: _headers(auth: auth)).timeout(const Duration(seconds: 20));
            break;
          case 'POST':
            response = await http.post(uri, headers: _headers(auth: auth), body: encoded).timeout(const Duration(seconds: 30));
            break;
          case 'PATCH':
            response = await http.patch(uri, headers: _headers(auth: auth), body: encoded).timeout(const Duration(seconds: 30));
            break;
          case 'DELETE':
            response = await http.delete(uri, headers: _headers(auth: auth), body: encoded).timeout(const Duration(seconds: 30));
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

  /// آپلود تصویر به صورت multipart؛ در صورت موفقیت URL برمی‌گرداند.
  /// اگر سرور اندپوینت آپلود نداشته باشد null برمی‌گرداند (کلاینت تصمیم می‌گیرد).
  Future<String?> uploadImage(List<int> bytes, String filename) async {
    final uri = _uri('/api/uploads');
    final request = http.MultipartRequest('POST', uri);
    if (_token != null) {
      request.headers['Authorization'] = 'Bearer $_token';
      request.headers['Cookie'] = 'ejareh_session=$_token';
    }
    request.headers['x-requested-with'] = 'Ejareh-Web';
    request.files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename));
    http.StreamedResponse streamed;
    try {
      streamed = await request.send().timeout(const Duration(seconds: 45));
    } on SocketException {
      throw const ApiException(0, 'اتصال به اینترنت برقرار نیست.');
    } on TimeoutException {
      throw const ApiException(0, 'آپلود تصویر بیش از حد طول کشید.');
    }
    final body = await streamed.stream.bytesToString();
    dynamic decoded;
    try {
      decoded = body.isNotEmpty ? jsonDecode(body) : null;
    } catch (_) {
      decoded = null;
    }
    if (streamed.statusCode >= 200 && streamed.statusCode < 300) {
      if (decoded is Map) {
        return asStrOrNull(decoded['url']) ??
            asStrOrNull(decoded['location']) ??
            asStrOrNull(decoded['path']);
      }
      return null;
    }
    if (streamed.statusCode == 404) return null; // اندپوینت آپلود وجود ندارد
    throw ApiException(streamed.statusCode, 'آپلود تصویر ناموفق بود.', decoded);
  }
}
