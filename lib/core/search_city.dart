import 'package:shared_preferences/shared_preferences.dart';

import 'iran_locations.dart';

/// برچسب «همه شهرها»؛ انتخاب خالی یعنی همه شهرها (هم‌تراز سایت)
const String kAllCitiesLabel = 'همه شهرها';

const String _selectedCitiesPrefKey = 'ejareh_selected_cities_v1';
const String _recentCitiesPrefKey = 'ejareh.recentSearchCities';
const int _maxRecentCities = 6;

/// همه نام‌های شهر به ترتیب ثابت فهرست (بدون تکرار)
List<String> get allCityNamesInOrder {
  final seen = <String>{};
  final out = <String>[];
  for (final p in iranProvinces) {
    for (final c in p.cities) {
      if (seen.add(c)) out.add(c);
    }
  }
  return out;
}

final Set<String> _knownCitySet = allCityNamesInOrder.toSet();

/// تجزیه فهرست شهر («مشهد,دهدشت»)؛ «همه شهرها» یا خالی یعنی []
List<String> splitCityList(String? value) {
  if (value == null) return const [];
  return value
      .split(',')
      .map((s) => s.trim())
      .where((s) => s.isNotEmpty && s != kAllCitiesLabel)
      .toList();
}

/// فقط شهرهای شناخته‌شده، بدون تکرار، به ترتیب ثابت فهرست
List<String> parseCityList(String? value) {
  final wanted = splitCityList(value).where(_knownCitySet.contains).toSet();
  return allCityNamesInOrder.where(wanted.contains).toList();
}

/// سریال‌سازی برای API/پروفایل: نام‌های متصل با کاما، یا برچسب «همه شهرها» (هم‌تراز سایت)
String formatCityList(List<String> cities) =>
    cities.isEmpty ? kAllCitiesLabel : cities.join(',');

/// برچسب دکمه شهر در هدر/خانه (هم‌تراز سایت)
String citySelectionLabel(List<String> cities) {
  if (cities.isEmpty) return kAllCitiesLabel;
  if (cities.length == 1) return cities.first;
  return '${cities.length} شهر';
}

/// انتخاب پیش‌فرض کاربر واردشده: ۱) آخرین انتخاب ذخیره‌شده ۲) شهر پروفایل ۳) همه شهرها
List<String> resolveDefaultSearchCities({String? lastSearchCity, String? profileCity}) {
  if (lastSearchCity == kAllCitiesLabel) return const [];
  final parsed = parseCityList(lastSearchCity);
  if (parsed.isNotEmpty) return parsed;
  if (profileCity != null && _knownCitySet.contains(profileCity)) return [profileCity];
  return const [];
}

/// نرمال‌سازی انتخاب: مرتب بر اساس فهرست ثابت؛ تیک‌خوردن همه شهرها یعنی [] (همه)
List<String> normalizeCitySelection(Iterable<String> cities) {
  final set = cities.toSet();
  final ordered = allCityNamesInOrder.where(set.contains).toList();
  return ordered.length == allCityNamesInOrder.length ? const [] : ordered;
}

// ---------- ذخیره‌سازی محلی (روی دستگاه) ----------

Future<List<String>> loadStoredCities() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(_selectedCitiesPrefKey) ?? const [];
  } catch (_) {
    return const [];
  }
}

Future<void> saveStoredCities(List<String> cities) async {
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_selectedCitiesPrefKey, cities);
  } catch (_) {
    // ذخیره محلی اختیاری است
  }
}

/// شهرهای اخیراً اعمال‌شده روی این دستگاه (تازه‌ترین اول، حداکثر ۶ تا) — هم‌تراز سایت
Future<List<String>> readRecentCities() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getStringList(_recentCitiesPrefKey) ?? const [];
  } catch (_) {
    return const [];
  }
}

Future<void> pushRecentCities(List<String> cities) async {
  if (cities.isEmpty) return;
  try {
    final prefs = await SharedPreferences.getInstance();
    final existing = prefs.getStringList(_recentCitiesPrefKey) ?? const [];
    final merged = [...cities, ...existing.where((c) => !cities.contains(c))];
    await prefs.setStringList(_recentCitiesPrefKey, merged.take(_maxRecentCities).toList());
  } catch (_) {
    // ذخیره در دسترس نیست: فهرست اخیرها اختیاری است
  }
}
