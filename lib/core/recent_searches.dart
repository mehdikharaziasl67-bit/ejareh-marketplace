import 'package:shared_preferences/shared_preferences.dart';

const String _recentSearchesKey = 'ejareh.recentSearches';
const int _maxRecentSearches = 8;

/// جستجوهای اخیر متنی کاربر روی این دستگاه (تازه‌ترین اول، حداکثر ۸ مورد)
Future<List<String>> loadRecentSearches() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(_recentSearchesKey) ?? const [];
  } catch (_) {
    return const [];
  }
}

/// افزودن عبارت به ابتدای فهرست اخیرها (بدون تکرار) و برگرداندن فهرست تازه
Future<List<String>> addRecentSearch(String term) async {
  final t = term.trim();
  if (t.isEmpty) return loadRecentSearches();
  final items = List<String>.from(await loadRecentSearches());
  items.removeWhere((e) => e.trim().toLowerCase() == t.toLowerCase());
  items.insert(0, t);
  final trimmed = items.take(_maxRecentSearches).toList();
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_recentSearchesKey, trimmed);
  } catch (_) {
    // ذخیره در دسترس نیست: فهرست اخیرها اختیاری است
  }
  return trimmed;
}

/// پاک‌کردن همه جستجوهای اخیر
Future<List<String>> clearRecentSearches() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_recentSearchesKey);
  } catch (_) {
    // بدون تغییر قابل مشاهده
  }
  return const [];
}
