// ابزارهای تبدیل امن JSON — تمام پارس‌ها دفاعی هستند تا با شکل/نسخه‌ی متغیر بک‌اند سازگار بمانند

int? asInt(dynamic v) {
  if (v == null) return null;
  if (v is int) return v;
  if (v is double) return v.round();
  if (v is String) {
    final s = v.replaceAll(RegExp(r'[٬,\s]'), '').replaceAll('۰', '0').replaceAll('۱', '1').replaceAll('۲', '2').replaceAll('۳', '3').replaceAll('۴', '4').replaceAll('۵', '5').replaceAll('۶', '6').replaceAll('۷', '7').replaceAll('۸', '8').replaceAll('۹', '9');
    return int.tryParse(s);
  }
  return null;
}

double? asDouble(dynamic v) {
  if (v == null) return null;
  if (v is double) return v;
  if (v is int) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

String asStr(dynamic v, [String fallback = '']) {
  if (v == null) return fallback;
  return v.toString();
}

String? asStrOrNull(dynamic v) {
  if (v == null) return null;
  final s = v.toString();
  return s.isEmpty ? null : s;
}

bool asBool(dynamic v, [bool fallback = false]) {
  if (v == null) return fallback;
  if (v is bool) return v;
  if (v is num) return v != 0;
  final s = v.toString().toLowerCase();
  return s == 'true' || s == '1' || s == 'yes';
}

List<String> asStringList(dynamic v) {
  if (v is List) return v.map((e) => e.toString()).where((e) => e.isNotEmpty).toList();
  if (v is String && v.isNotEmpty) return [v];
  return [];
}

Map<String, String> asStringMap(dynamic v) {
  if (v is Map) {
    final out = <String, String>{};
    v.forEach((key, value) => out[key.toString()] = value?.toString() ?? '');
    return out;
  }
  return {};
}

DateTime? asDateTime(dynamic v) {
  if (v == null) return null;
  if (v is int) return DateTime.fromMillisecondsSinceEpoch(v > 9999999999 ? v : v * 1000);
  final s = v.toString();
  return DateTime.tryParse(s);
}

List<dynamic> asList(dynamic v) => v is List ? v : const [];
Map<String, dynamic> asMap(dynamic v) =>
    v is Map<String, dynamic> ? v : (v is Map ? Map<String, dynamic>.from(v) : <String, dynamic>{});

/// نام کلید اولیه: پاسخ‌ها ممکن است {id} یا {_id} بدهند
String asId(Map<String, dynamic> m) =>
    asStrOrNull(m['id']) ?? asStrOrNull(m['_id']) ?? '';
