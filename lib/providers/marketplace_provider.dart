import 'dart:async';

import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../core/app_config.dart';
import '../core/categories.dart';
import '../core/search_city.dart';
import '../models/listing.dart';

enum MarketplaceSort { promoted, urgent, pelle, ladder, newest, cheapest, popular, topRated, mostExpensive }

String marketplaceSortLabel(MarketplaceSort s) {
  switch (s) {
    case MarketplaceSort.promoted:
      return 'پیش‌فرض (فوری، پله، نردبان)';
    case MarketplaceSort.urgent:
      return 'فوری';
    case MarketplaceSort.pelle:
      return 'پله';
    case MarketplaceSort.ladder:
      return 'نردبان‌شده';
    case MarketplaceSort.newest:
      return 'جدیدترین';
    case MarketplaceSort.cheapest:
      return 'ارزان‌ترین';
    case MarketplaceSort.popular:
      return 'محبوب‌ترین';
    case MarketplaceSort.topRated:
      return 'بیشترین امتیاز';
    case MarketplaceSort.mostExpensive:
      return 'گران‌ترین';
  }
}

/// نرمال‌سازی مقدار مشخصه برای مقایسه در فیلتر مشخصات فنی
String _normSpec(String s) {
  final buf = StringBuffer();
  for (final u in s.trim().toLowerCase().codeUnits) {
    if (u >= 0x06F0 && u <= 0x06F9) {
      buf.writeCharCode(0x30 + (u - 0x06F0));
    } else if (u >= 0x0660 && u <= 0x0669) {
      buf.writeCharCode(0x30 + (u - 0x0660));
    } else if (u == 0x20 || u == 0x200C || u == 0x200F || u == 0x2C || u == 0x60C || u == 0x2E) {
      // فاصله، نیم‌فاصله و علائم جداکننده نادیده گرفته می‌شوند
    } else {
      buf.writeCharCode(u);
    }
  }
  return buf.toString();
}

class MarketplaceFilters {
  String query = '';
  String? categorySlug;
  String? subcategory; // زیردسته (از specs آگهی؛ فیلتر سمت کلاینت)
  Map<String, String> specFilters = {}; // فیلتر مشخصات فنی دسته (کلید: نام مشخصه)
  List<String> cities = []; // شهرهای انتخابی (خالی = همه شهرها؛ همسایه تا ۱۰۰ کیلومتر سمت سرور)
  int? maxDeposit; // حداکثر ودیعه (پارامتر سرور)
  String? condition; // وضعیت کالا: نو | در حد نو | کارکرده تمیز | خوب
  RentalUnit unit = RentalUnit.daily;
  int? minPrice;
  int? maxPrice;
  bool verifiedOnly = false;
  bool instantOnly = false; // «ارسال فوری / تحویل فوری»
  bool hasImageOnly = false; // فقط آگهی‌های دارای تصویر (فیلتر سمت کلاینت)
  bool featuredOnly = false; // فقط آگهی‌های ویژه: فوری، پله یا نردبان (فیلتر سمت کلاینت)
  String? availableDate; // تاریخ شروع مدنظر (ISO میلادی) — فیلتر availableDate سرور
  MarketplaceSort sort = MarketplaceSort.promoted;

  bool get hasActiveFilters =>
      query.trim().isNotEmpty ||
      categorySlug != null ||
      subcategory != null ||
      specFilters.isNotEmpty ||
      cities.isNotEmpty ||
      maxDeposit != null ||
      condition != null ||
      minPrice != null ||
      maxPrice != null ||
      verifiedOnly ||
      instantOnly ||
      hasImageOnly ||
      featuredOnly ||
      availableDate != null;

  /// تعداد گروه‌های فیلتر فعال (برای بج دکمه فیلتر)
  int get activeFilterCount =>
      (categorySlug != null ? 1 : 0) +
      (subcategory != null ? 1 : 0) +
      (cities.isNotEmpty ? 1 : 0) +
      (maxDeposit != null ? 1 : 0) +
      (condition != null ? 1 : 0) +
      ((minPrice != null || maxPrice != null) ? 1 : 0) +
      (verifiedOnly ? 1 : 0) +
      (instantOnly ? 1 : 0) +
      (hasImageOnly ? 1 : 0) +
      (featuredOnly ? 1 : 0) +
      (availableDate != null ? 1 : 0) +
      specFilters.length;

  MarketplaceFilters copy() {
    final f = MarketplaceFilters();
    f
      ..query = query
      ..categorySlug = categorySlug
      ..subcategory = subcategory
      ..specFilters = Map<String, String>.from(specFilters)
      ..cities = List<String>.from(cities)
      ..maxDeposit = maxDeposit
      ..condition = condition
      ..unit = unit
      ..minPrice = minPrice
      ..maxPrice = maxPrice
      ..verifiedOnly = verifiedOnly
      ..instantOnly = instantOnly
      ..hasImageOnly = hasImageOnly
      ..featuredOnly = featuredOnly
      ..availableDate = availableDate
      ..sort = sort;
    return f;
  }
}

class MarketplaceProvider extends ChangeNotifier {
  final EjarehApi api;

  List<Listing> _all = [];
  bool _loading = false;
  String? _error;
  DateTime? _lastLoaded;
  Timer? _reloadTimer;

  /// دسته‌بندی‌های خام سرور از پاسخ marketplace (id/name/shortName/iconName/count)
  List<Map<String, dynamic>> serverCategories = [];

  final MarketplaceFilters filters = MarketplaceFilters();

  MarketplaceProvider(this.api);

  List<Listing> get all => List.unmodifiable(_all);
  bool get loading => _loading;
  String? get error => _error;

  @override
  void dispose() {
    _reloadTimer?.cancel();
    super.dispose();
  }

  String? get _serverSort {
    switch (filters.sort) {
      case MarketplaceSort.promoted:
        return null; // ترتیب پیش‌فرض سرور = priority (فوری، پله، نردبان)
      case MarketplaceSort.urgent:
        return 'urgent';
      case MarketplaceSort.pelle:
        return 'pelle';
      case MarketplaceSort.ladder:
        return 'ladder';
      case MarketplaceSort.newest:
        return 'newest';
      case MarketplaceSort.cheapest:
        return 'cheapest';
      case MarketplaceSort.popular:
        return 'popular';
      case MarketplaceSort.topRated:
        return 'highest-rated';
      case MarketplaceSort.mostExpensive:
        return null; // مرتب‌سازی نزولی قیمت سمت کلاینت روی داده‌های بارگذاری‌شده
    }
  }

  String get _serverRentalUnit {
    switch (filters.unit) {
      case RentalUnit.hourly:
        return 'hourly';
      case RentalUnit.daily:
        return 'daily';
      case RentalUnit.weekly:
        return 'weekly';
      case RentalUnit.monthly:
        return 'monthly';
    }
  }

  bool _reloadPending = false;
  bool _loadingMore = false;
  int _page = 1;
  int _totalPages = 1;

  bool get loadingMore => _loadingMore;
  bool get hasMorePages => _page < _totalPages;
  int get currentPage => _page;
  int get totalPages => _totalPages;

  /// بارگذاری از سرور با پارامترهای واقعی سایت (جستجو/فیلتر/مرتب‌سازی/صفحه‌بندی سمت سرور)
  Future<void> _loadFromServer({int page = 1, bool append = false}) async {
    if (append) {
      if (_loading || _loadingMore || page > _totalPages) return;
      _loadingMore = true;
      notifyListeners();
    } else {
      if (_loading) {
        // لود در جریان است؛ بعد از اتمام، با آخرین فیلتر دوباره بارگذاری شود
        _reloadPending = true;
        return;
      }
      _loading = true;
      _error = null;
      notifyListeners();
    }
    try {
      final q = filters.query.trim();
      final data = await api.getMarketplace(
        q: q.isEmpty ? null : q,
        category: filters.categorySlug,
        city: filters.cities.isEmpty ? null : filters.cities.join(','),
        maxPrice: (filters.unit == RentalUnit.daily && filters.maxPrice != null && filters.maxPrice! < 20000000) ? filters.maxPrice : null, // سرور روی قیمت روزانه است؛ مثل سایت فقط زیر سقف
        maxDeposit: (filters.maxDeposit != null && filters.maxDeposit! < 100000000) ? filters.maxDeposit : null, // مثل سایت: فقط زیر سقف اسلایدر
        verifiedOnly: filters.verifiedOnly,
        condition: filters.condition,
        rentalUnit: _serverRentalUnit,
        sort: _serverSort,
        availableDate: filters.availableDate,
        page: page,
        limit: 24,
      );
      final fetched =
          data.listings.where((l) => l.status == 'active' && !_isExpired(l)).toList();
      if (append) {
        final seen = _all.map((l) => l.id).toSet();
        _all = [..._all, ...fetched.where((l) => seen.add(l.id))];
      } else {
        serverCategories = data.categories;
        _all = fetched;
      }
      _page = data.page ?? page;
      _totalPages = data.totalPages ?? 1;
      _lastLoaded = DateTime.now();
    } on ApiException catch (e) {
      if (!append) _error = e.message;
    } catch (e) {
      if (!append) _error = 'خطای ناشناخته در بارگذاری آگهی‌ها.';
    } finally {
      if (append) {
        _loadingMore = false;
      } else {
        _loading = false;
      }
      notifyListeners();
      if (!append && _reloadPending) {
        _reloadPending = false;
        _loadFromServer();
      }
    }
  }

  /// صفحه بعدی نتایج (هم‌تراز صفحه‌بندی سایت)
  Future<void> loadMore() {
    if (!hasMorePages) return Future.value();
    return _loadFromServer(page: _page + 1, append: true);
  }

  void _scheduleServerReload() {
    if (kDemoMode) return;
    _reloadTimer?.cancel();
    _reloadTimer = Timer(const Duration(milliseconds: 250), _loadFromServer); // دیبانس ۲۵۰ms هم‌تراز سایت
  }

  Future<void> load({bool refresh = false}) async {
    if (_loading) return;
    // جلوگیری از بارگذاری مکرر در بازه‌ی کوتاه
    if (!refresh && _lastLoaded != null && DateTime.now().difference(_lastLoaded!).inSeconds < 15) {
      return;
    }
    await _loadFromServer();
  }

  /// آگهی منقضی (expiresAt گذشته) — هم‌رفتار سرور: در فید عمومی پنهان می‌شود
  bool _isExpired(Listing l) =>
      l.expiresAt != null && !l.expiresAt!.isAfter(DateTime.now());

  /// قیمت موثر برای واحد انتخاب‌شده (اگر قیمت آن واحد نبود از تبدیل تقریبی استفاده می‌کند؛ -1 یعنی نامشخص)
  int effectivePrice(Listing l, [RentalUnit? unit]) {
    switch (unit ?? filters.unit) {
      case RentalUnit.hourly:
        if (l.priceHourly != null) return l.priceHourly!;
        if (l.priceDaily != null) return (l.priceDaily! / 24).round();
        if (l.priceWeekly != null) return (l.priceWeekly! / (7 * 24)).round();
        if (l.priceMonthly != null) return (l.priceMonthly! / (30 * 24)).round();
        if (l.priceYearly != null) return (l.priceYearly! / (365 * 24)).round();
        return -1;
      case RentalUnit.daily:
        if (l.priceDaily != null) return l.priceDaily!;
        if (l.priceWeekly != null) return (l.priceWeekly! / 7).round();
        if (l.priceMonthly != null) return (l.priceMonthly! / 30).round();
        if (l.priceYearly != null) return (l.priceYearly! / 365).round();
        if (l.priceHourly != null) return l.priceHourly! * 24;
        return -1;
      case RentalUnit.weekly:
        if (l.priceWeekly != null) return l.priceWeekly!;
        if (l.priceDaily != null) return l.priceDaily! * 7;
        if (l.priceMonthly != null) return (l.priceMonthly! / 4.33).round();
        if (l.priceYearly != null) return (l.priceYearly! / 52).round();
        return -1;
      case RentalUnit.monthly:
        if (l.priceMonthly != null) return l.priceMonthly!;
        if (l.priceYearly != null) return (l.priceYearly! / 12).round();
        if (l.priceDaily != null) return l.priceDaily! * 30;
        if (l.priceWeekly != null) return (l.priceWeekly! * 4.33).round();
        return -1;
    }
  }

  List<Listing> _baseFiltered(MarketplaceFilters f) {
    var out = _all.where((l) => l.status == 'active' && !_isExpired(l)).toList();
    // جستجو و دسته در حالت واقعی سمت سرور اعمال می‌شوند (هم‌تراز سایت)؛
    // فیلتر کلاینتی فقط در حالت دمو (بدون بارگذاری سروری) باقی می‌ماند
    if (kDemoMode) {
      final q = f.query.trim();
      if (q.isNotEmpty) {
        out = out.where((l) =>
            l.title.contains(q) ||
            l.description.contains(q) ||
            l.city.contains(q) ||
            (l.neighborhood ?? '').contains(q) ||
            (l.brand ?? '').contains(q) ||
            (l.subcategory ?? '').contains(q) ||
            l.ownerName.contains(q)).toList();
      }
      if (f.categorySlug != null) {
        out = out.where((l) => l.categorySlug == f.categorySlug).toList();
      }
    }
    if (f.subcategory != null) {
      out = out.where((l) => l.subcategory == f.subcategory).toList();
    }
    if (f.specFilters.isNotEmpty) {
      out = out.where((l) => f.specFilters.entries.every((e) {
            final v = _normSpec(l.specs[e.key] ?? '');
            final q = _normSpec(e.value);
            if (v.isEmpty || q.isEmpty) return false;
            return v.contains(q) || q.contains(v);
          })).toList();
    }
    // شهر سمت سرور فیلتر می‌شود (فقط شهرهای انتخاب‌شده)؛ این‌جا فیلتر دقیق شهری اعمال نمی‌کنیم
    if (f.maxDeposit != null) {
      out = out.where((l) => (l.deposit ?? 0) <= f.maxDeposit!).toList();
    }
    if (f.condition != null) {
      out = out.where((l) => l.condition == f.condition).toList();
    }
    if (f.minPrice != null || f.maxPrice != null) {
      out = out.where((l) {
        final p = effectivePrice(l, f.unit);
        if (p < 0) return false;
        if (f.minPrice != null && p < f.minPrice!) return false;
        if (f.maxPrice != null && p > f.maxPrice!) return false;
        return true;
      }).toList();
    }
    if (f.verifiedOnly) {
      out = out.where((l) => l.ownerVerified).toList();
    }
    if (f.availableDate != null) {
      final iso = f.availableDate!;
      final target = DateTime.tryParse(iso);
      int? dayIndex;
      if (target != null) {
        final now = DateTime.now();
        final todayUtc = DateTime.utc(now.year, now.month, now.day);
        final targetUtc = DateTime.utc(target.year, target.month, target.day);
        dayIndex = targetUtc.difference(todayUtc).inDays;
      }
      out = out.where((l) {
        if (l.unavailableDates.contains(iso)) return false;
        if (dayIndex != null && dayIndex >= 0 && dayIndex <= 27 && l.unavailableDayOffsets.contains(dayIndex)) return false;
        return true;
      }).toList();
    }
    if (f.instantOnly) {
      out = out.where((l) => l.deliveryAvailable).toList();
    }
    if (f.hasImageOnly) {
      out = out.where((l) => l.images.isNotEmpty).toList();
    }
    if (f.featuredOnly) {
      out = out.where((l) => l.isPelle || l.isLadder || l.isUrgent).toList();
    }
    return out;
  }

  /// تعداد نتایج منطبق با فیلتر داده‌شده روی داده‌های بارگذاری‌شده (فوتر شیت فیلتر)
  int countFor(MarketplaceFilters f) => _baseFiltered(f).length;

  List<Listing> get filtered {
    var out = _baseFiltered(filters);
    switch (filters.sort) {
      case MarketplaceSort.promoted:
        out.sort((a, b) {
          final pa = (a.isPelle ? 2 : 0) + (a.isLadder ? 1 : 0);
          final pb = (b.isPelle ? 2 : 0) + (b.isLadder ? 1 : 0);
          if (pa != pb) return pb.compareTo(pa);
          return (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000));
        });
        break;
      case MarketplaceSort.newest:
        out.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
        break;
      case MarketplaceSort.cheapest:
        out.sort((a, b) {
          final pa = effectivePrice(a);
          final pb = effectivePrice(b);
          return (pa < 0 ? 1 << 30 : pa).compareTo(pb < 0 ? 1 << 30 : pb);
        });
        break;
      case MarketplaceSort.mostExpensive:
        out.sort((a, b) {
          final pa = effectivePrice(a);
          final pb = effectivePrice(b);
          return (pb < 0 ? -1 : pb).compareTo(pa < 0 ? -1 : pa);
        });
        break;
      case MarketplaceSort.topRated:
        out.sort((a, b) => b.ownerRating.compareTo(a.ownerRating));
        break;
      case MarketplaceSort.urgent:
        out = out.where((l) => l.isUrgent).toList();
        out.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
        break;
      case MarketplaceSort.pelle:
        out = out.where((l) => l.isPelle).toList();
        out.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
        break;
      case MarketplaceSort.ladder:
        out = out.where((l) => l.isLadder).toList();
        out.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
        break;
      case MarketplaceSort.popular:
        out.sort((a, b) {
          final pa = a.views + a.favoritesCount;
          final pb = b.views + b.favoritesCount;
          if (pa != pb) return pb.compareTo(pa);
          return (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000));
        });
        break;
    }
    return out;
  }

  List<Listing> get featured {
    final promoted = _all.where((l) => l.isPromoted && l.status == 'active').toList();
    promoted.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
    return promoted.take(10).toList();
  }

  List<Listing> get newest {
    final list = _all.where((l) => l.status == 'active').toList();
    list.sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));
    return list.take(10).toList();
  }

  List<Listing> byCity(String city, {int limit = 10}) {
    final list = _all.where((l) => l.city == city && l.status == 'active').toList();
    list.sort((a, b) => b.views.compareTo(a.views));
    return list.take(limit).toList();
  }

  List<Listing> get myListingsCache => _all;

  bool _citiesDeviceInitDone = false;
  bool _citiesProfileInitDone = false;

  void _applyInitCities(List<String> resolved) {
    if (resolved.isNotEmpty && filters.cities.isEmpty) {
      filters.cities = resolved;
      notifyListeners();
      _scheduleServerReload();
    }
  }

  /// مقداردهی اولیه شهرهای انتخابی: اول پروفایل (هم‌تراز سایت)، وگرنه حافظه دستگاه.
  /// فراخوانی مکرر بعد از لاگین هم پشتیبانی می‌شود (با پرچم جداگانه).
  Future<void> initCities({String? lastSearchCity, String? profileCity}) async {
    if (lastSearchCity != null || profileCity != null) {
      if (_citiesProfileInitDone) return;
      _citiesProfileInitDone = true;
      _applyInitCities(resolveDefaultSearchCities(
        lastSearchCity: lastSearchCity,
        profileCity: profileCity,
      ));
      return;
    }
    if (_citiesDeviceInitDone) return;
    _citiesDeviceInitDone = true;
    _applyInitCities(parseCityList((await loadStoredCities()).join(',')));
  }

  // ---------- جهنده‌های فیلتر ----------
  void setQuery(String v) { filters.query = v; notifyListeners(); _scheduleServerReload(); }
  void setCategory(String? slug) { filters.categorySlug = slug; filters.subcategory = null; filters.specFilters.clear(); notifyListeners(); _scheduleServerReload(); }
  void setSubcategory(String? sub) { filters.subcategory = sub; notifyListeners(); }
  void setSpecFilters(Map<String, String> specs) { filters.specFilters = Map<String, String>.from(specs); notifyListeners(); }
  void removeSpecFilter(String key) { filters.specFilters.remove(key); notifyListeners(); }
  /// انتخاب شهرها (خالی = همه شهرها)؛ روی دستگاه و پروفایل هم ذخیره می‌شود (هم‌تراز سایت)
  void setCities(List<String> cities) {
    filters.cities = parseCityList(cities.join(','));
    saveStoredCities(filters.cities);
    unawaited(_saveCitiesToProfile());
    notifyListeners();
    _scheduleServerReload();
  }

  Future<void> _saveCitiesToProfile() async {
    try {
      await api.updateMe(lastSearchCity: formatCityList(filters.cities));
    } catch (_) {
      // مهمان یا خطای شبکه: انتخاب فقط روی دستگاه می‌ماند (هم‌تراز سایت)
    }
  }

  void setMaxDeposit(int? v) { filters.maxDeposit = v; notifyListeners(); _scheduleServerReload(); }
  void setCondition(String? v) { filters.condition = (v == null || v == 'all') ? null : v; notifyListeners(); _scheduleServerReload(); }
  void setUnit(RentalUnit u) { filters.unit = u; notifyListeners(); _scheduleServerReload(); }
  void setPriceRange(int? min, int? max) { filters.minPrice = min; filters.maxPrice = max; notifyListeners(); _scheduleServerReload(); }
  void setVerifiedOnly(bool v) { filters.verifiedOnly = v; notifyListeners(); _scheduleServerReload(); }
  void setInstantOnly(bool v) { filters.instantOnly = v; notifyListeners(); }
  void setHasImageOnly(bool v) { filters.hasImageOnly = v; notifyListeners(); }
  void setFeaturedOnly(bool v) { filters.featuredOnly = v; notifyListeners(); }
  void setAvailableDate(String? iso) { filters.availableDate = iso; notifyListeners(); _scheduleServerReload(); }
  void setSort(MarketplaceSort s) { filters.sort = s; notifyListeners(); _scheduleServerReload(); }
  void clearFilters() {
    final unit = filters.unit;
    filters
      ..query = ''
      ..categorySlug = null
      ..subcategory = null
      ..specFilters = <String, String>{}
      // شهر انتخاب‌شده سراسری است و با پاک‌کردن فیلترهای جستجو پاک نمی‌شود
      ..maxDeposit = null
      ..condition = null
      ..unit = unit
      ..minPrice = null
      ..maxPrice = null
      ..verifiedOnly = false
      ..instantOnly = false
      ..hasImageOnly = false
      ..featuredOnly = false
      ..availableDate = null
      ..sort = MarketplaceSort.promoted;
    notifyListeners();
    _scheduleServerReload();
  }
}
