import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/ejareh_api.dart';
import '../core/categories.dart';
import '../core/persian_format.dart';

/// تایید موقعیت GPS خارج از ایران یا VPN فعال
class GpsWarning {
  final String message;
  const GpsWarning(this.message);
}

class WizardProvider extends ChangeNotifier {
  final EjarehApi api;
  static const _draftKey = 'ejareh_wizard_draft_v1';

  int step = 0; // ۰..۶
  String? errorMessage;

  // مرحله ۱
  String? categorySlug;

  // مرحله ۲
  String title = '';
  String description = '';
  String brand = '';
  String model = '';
  String? condition;
  final Map<String, String> specs = {};

  // مرحله ۳
  final List<XFile> photos = [];
  static const int maxPhotos = 8;
  bool videoEnabled = false;

  // مرحله ۴
  bool isLongTerm = false; // اجاره بلندمدت (فقط دسته املاک)
  int? priceHourly;
  int? priceDaily;
  int? priceWeekly;
  int? priceMonthly;
  int? priceYearly;
  int? deposit;
  int? minDays = 1;
  int? maxDays = 30;
  int discountPct = 0;

  // مرحله ۵
  String? province;
  String? city;
  String neighborhood = '';
  double? latitude;
  double? longitude;
  bool pickupAvailable = true;
  bool deliveryAvailable = false;
  int? deliveryCost;
  String? gpsWarning;

  // مرحله ۶
  String? cancellationPolicy;
  String? guaranteeType;
  double lateFeeMultiplier = 1.0;
  int? declaredValue;
  final List<String> requiredDocuments = [];

  WizardProvider(this.api);

  AppCategory? get category => categoryFromSlug(categorySlug);
  CategoryInfo? get categoryInfo => categorySlug == null ? null : infoForSlug(categorySlug);

  void selectCategory(String slug) {
    categorySlug = slug;
    // پیش‌تنظیم قالب‌های مشخصات فنی دسته انتخابی
    specs.clear();
    specs[kSubcategorySpecKey] = '';
    for (final field in infoForSlug(slug).specFields) {
      specs[field.key] = '';
    }
    isLongTerm = slug == 'real-estate';
    errorMessage = null;
    notifyListeners();
  }

  void setStep(int s) {
    step = s;
    errorMessage = null;
    notifyListeners();
    saveDraft();
  }

  void next() { if (step < 6) setStep(step + 1); }
  void back() { if (step > 0) setStep(step - 1); }

  void setTitle(String v) { title = v; notifyListeners(); }
  void setDescription(String v) { description = v; notifyListeners(); }
  void setBrand(String v) { brand = v; notifyListeners(); }
  void setModel(String v) { model = v; notifyListeners(); }
  void setCondition(String? v) { condition = v; notifyListeners(); }
  void setSpec(String key, String value) { specs[key] = value; notifyListeners(); }
  void addCustomSpec(String key, String value) {
    if (key.trim().isEmpty) return;
    specs[key.trim()] = value;
    notifyListeners();
  }
  void removeSpec(String key) { specs.remove(key); notifyListeners(); }

  // ---------- مرحله ۳: تصاویر ----------
  bool addPhoto(XFile file) {
    if (photos.length >= maxPhotos) {
      errorMessage = 'حداکثر $maxPhotos تصویر مجاز است.';
      notifyListeners();
      return false;
    }
    photos.add(file);
    errorMessage = null;
    notifyListeners();
    return true;
  }

  void removePhotoAt(int index) {
    photos.removeAt(index);
    notifyListeners();
  }

  void setVideoEnabled(bool v) { videoEnabled = v; notifyListeners(); }

  // ---------- مرحله ۴: قیمت ----------
  void setLongTerm(bool v) { isLongTerm = v; notifyListeners(); }
  void setPriceHourly(int? v) { priceHourly = v; notifyListeners(); }
  void setPriceDaily(int? v) { priceDaily = v; notifyListeners(); }
  void setPriceWeekly(int? v) { priceWeekly = v; notifyListeners(); }
  void setPriceMonthly(int? v) { priceMonthly = v; notifyListeners(); }
  void setPriceYearly(int? v) { priceYearly = v; notifyListeners(); }
  void setDeposit(int? v) { deposit = v; notifyListeners(); }
  void setMinDays(int? v) { minDays = v; notifyListeners(); }
  void setMaxDays(int? v) { maxDays = v; notifyListeners(); }
  void setDiscountPct(int v) { discountPct = v.clamp(0, 90); notifyListeners(); }

  // ---------- مرحله ۵: موقعیت ----------
  void setProvinceCity(String? p, String? c) {
    province = p;
    city = c;
    notifyListeners();
  }
  void setNeighborhood(String v) { neighborhood = v; notifyListeners(); }
  void setLatLng(double? lat, double? lng) {
    latitude = lat;
    longitude = lng;
    notifyListeners();
  }
  void setGpsWarning(String? v) { gpsWarning = v; notifyListeners(); }
  void setPickup(bool v) { pickupAvailable = v; notifyListeners(); }
  void setDelivery(bool v) { deliveryAvailable = v; notifyListeners(); }
  void setDeliveryCost(int? v) { deliveryCost = v; notifyListeners(); }

  // ---------- مرحله ۶ ----------
  void setCancellationPolicy(String? v) { cancellationPolicy = v; notifyListeners(); }
  void setGuaranteeType(String? v) { guaranteeType = v; notifyListeners(); }
  void setLateFeeMultiplier(double v) { lateFeeMultiplier = v; notifyListeners(); }
  void setDeclaredValue(int? v) { declaredValue = v; notifyListeners(); }
  void toggleRequiredDocument(String doc) {
    if (requiredDocuments.contains(doc)) {
      requiredDocuments.remove(doc);
    } else {
      requiredDocuments.add(doc);
    }
    notifyListeners();
  }

  // ---------- اعتبارسنجی ----------
  String? validateStep(int s) {
    switch (s) {
      case 0:
        if (categorySlug == null) return 'لطفاً دسته‌بندی آگهی را انتخاب کنید.';
        return null;
      case 1:
        if (title.trim().length < 4) return 'عنوان آگهی را وارد کنید (حداقل ۴ حرف).';
        if (description.trim().length < 20) return 'توضیحات را کامل‌تر بنویسید (حداقل ۲۰ حرف).';
        if (condition == null) return 'وضعیت کالا را انتخاب کنید.';
        return null;
      case 2:
        if (photos.isEmpty) return 'حداقل یک تصویر از کالا اضافه کنید.';
        return null;
      case 3:
        // سرور همیشه priceDaily مثبت می‌خواهد؛ در بلندمدت/هفتگی از تبدیل ماهانه/هفتگی پر می‌شود
        if (isLongTerm) {
          if ((priceMonthly ?? 0) <= 0) return 'قیمت اجاره ماهانه را وارد کنید.';
        } else if ((priceDaily ?? 0) <= 0 && (priceWeekly ?? 0) <= 0 && (priceMonthly ?? 0) <= 0 && (priceHourly ?? 0) <= 0) {
          return 'حداقل یکی از قیمت‌های ساعتی/روزانه/هفتگی/ماهانه را وارد کنید.';
        }
        if ((minDays ?? 1) < 1) return 'حداقل مدت اجاره نامعتبر است.';
        if ((maxDays ?? 30) < (minDays ?? 1)) return 'حداکثر مدت اجاره نمی‌تواند کمتر از حداقل باشد.';
        if (discountPct < 0 || discountPct > 90) return 'درصد تخفیف باید بین ۰ تا ۹۰ باشد.';
        return null;
      case 4:
        if (city == null || city!.isEmpty) return 'شهر را انتخاب کنید.';
        return null;
      case 5:
        if (cancellationPolicy == null) return 'سیاست لغو را انتخاب کنید.';
        if (guaranteeType == null) return 'نوع تضمین را انتخاب کنید.';
        return null;
      default:
        return null;
    }
  }

  bool get canPublish =>
      List.generate(6, validateStep).every((e) => e == null);

  // ---------- پیش‌نویس ----------
  Future<void> saveDraft() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final draft = {
        'categorySlug': categorySlug,
        'title': title,
        'description': description,
        'brand': brand,
        'model': model,
        'condition': condition,
        'specs': specs,
        'isLongTerm': isLongTerm,
        'priceHourly': priceHourly,
        'priceDaily': priceDaily,
        'priceWeekly': priceWeekly,
        'priceMonthly': priceMonthly,
        'priceYearly': priceYearly,
        'deposit': deposit,
        'minDays': minDays,
        'maxDays': maxDays,
        'discountPct': discountPct,
        'province': province,
        'city': city,
        'neighborhood': neighborhood,
        'latitude': latitude,
        'longitude': longitude,
        'pickupAvailable': pickupAvailable,
        'deliveryAvailable': deliveryAvailable,
        'deliveryCost': deliveryCost,
        'cancellationPolicy': cancellationPolicy,
        'guaranteeType': guaranteeType,
        'lateFeeMultiplier': lateFeeMultiplier,
        'declaredValue': declaredValue,
        'requiredDocuments': requiredDocuments,
        'videoEnabled': videoEnabled,
      };
      await prefs.setString(_draftKey, jsonEncode(draft));
    } catch (_) {/* پیش‌نویس اختیاری است */}
  }

  Future<bool> loadDraft() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_draftKey);
      if (raw == null) return false;
      final d = jsonDecode(raw) as Map<String, dynamic>;
      categorySlug = d['categorySlug'] as String?;
      title = d['title'] as String? ?? '';
      description = d['description'] as String? ?? '';
      brand = d['brand'] as String? ?? '';
      model = d['model'] as String? ?? '';
      condition = d['condition'] as String?;
      specs.clear();
      (d['specs'] as Map?)?.forEach((k, v) => specs[k.toString()] = v?.toString() ?? '');
      isLongTerm = d['isLongTerm'] as bool? ?? false;
      priceHourly = d['priceHourly'] as int?;
      priceDaily = d['priceDaily'] as int?;
      priceWeekly = d['priceWeekly'] as int?;
      priceMonthly = d['priceMonthly'] as int?;
      priceYearly = d['priceYearly'] as int?;
      deposit = d['deposit'] as int?;
      minDays = d['minDays'] as int? ?? 1;
      maxDays = d['maxDays'] as int? ?? 30;
      discountPct = d['discountPct'] as int? ?? 0;
      province = d['province'] as String?;
      city = d['city'] as String?;
      neighborhood = d['neighborhood'] as String? ?? '';
      latitude = (d['latitude'] as num?)?.toDouble();
      longitude = (d['longitude'] as num?)?.toDouble();
      pickupAvailable = d['pickupAvailable'] as bool? ?? true;
      deliveryAvailable = d['deliveryAvailable'] as bool? ?? false;
      deliveryCost = d['deliveryCost'] as int?;
      cancellationPolicy = d['cancellationPolicy'] as String?;
      guaranteeType = d['guaranteeType'] as String?;
      lateFeeMultiplier = (d['lateFeeMultiplier'] as num?)?.toDouble() ?? 1.0;
      declaredValue = d['declaredValue'] as int?;
      requiredDocuments
        ..clear()
        ..addAll((d['requiredDocuments'] as List?)?.map((e) => e.toString()) ?? []);
      videoEnabled = d['videoEnabled'] as bool? ?? false;
      notifyListeners();
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> clearDraft() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_draftKey);
  }

  void reset() {
    step = 0;
    errorMessage = null;
    categorySlug = null;
    title = '';
    description = '';
    brand = '';
    model = '';
    condition = null;
    specs.clear();
    photos.clear();
    videoEnabled = false;
    isLongTerm = false;
    priceHourly = null;
    priceDaily = null;
    priceWeekly = null;
    priceMonthly = null;
    priceYearly = null;
    deposit = null;
    minDays = 1;
    maxDays = 30;
    discountPct = 0;
    province = null;
    city = null;
    neighborhood = '';
    latitude = null;
    longitude = null;
    pickupAvailable = true;
    deliveryAvailable = false;
    deliveryCost = null;
    gpsWarning = null;
    cancellationPolicy = null;
    guaranteeType = null;
    lateFeeMultiplier = 1.0;
    declaredValue = null;
    requiredDocuments.clear();
    notifyListeners();
  }

  // ---------- انتشار ----------
  Map<String, dynamic> buildPayload() {
    // کلیدها دقیقاً مطابق اسکیمای سرور (createListingSchema) هستند.
    // specs برای سایت آرایه‌ی {label, value} است (جدول listing_specs).
    final specList = [
      for (final e in specs.entries)
        if (e.value.trim().isNotEmpty) {'label': e.key, 'value': e.value.trim()},
    ];
    // بلندمدت در سرور با اسپک «مدل قیمت‌گذاری»=«ماهانه» تشخیص داده می‌شود (تعرفه و محاسبه‌ی اجاره)
    if (isLongTerm &&
        !specList.any((s) => s['label'] == 'مدل قیمت‌گذاری')) {
      specList.add({'label': 'مدل قیمت‌گذاری', 'value': 'ماهانه'});
    }
    // priceDaily در سرور همیشه الزامی و مثبت است؛ از هفتگی/ماهانه مشتق می‌شود
    final daily = priceDaily ??
        (priceWeekly != null && priceWeekly! > 0
            ? (priceWeekly! / 7).round()
            : priceMonthly != null && priceMonthly! > 0
                ? (priceMonthly! / 30).round()
                : priceHourly != null && priceHourly! > 0
                    ? priceHourly! * 24
                    : null);
    final payload = <String, dynamic>{
      'title': title.trim(),
      'description': description.trim(),
      'categoryId': categorySlug,
      'brand': brand.trim().isEmpty ? null : brand.trim(),
      'model': model.trim().isEmpty ? null : model.trim(),
      'condition': condition,
      'specs': specList,
      'priceDaily': daily,
      'priceHourly': priceHourly,
      'priceWeekly': priceWeekly,
      'priceMonthly': priceMonthly,
      'deposit': deposit ?? 0,
      'minDays': minDays,
      'maxDays': maxDays,
      'city': city ?? '',
      'neighborhood': neighborhood.trim(),
      'latitude': latitude,
      'longitude': longitude,
      'pickupAvailable': pickupAvailable,
      'deliveryAvailable': deliveryAvailable,
      'artType': artTypeForCategory(categorySlug),
      'rules': <String>[],
      'cancellationPolicy': cancellationPolicy,
      'guaranteeType': guaranteeType,
      'lateFeeMultiplier': lateFeeMultiplier,
      'itemDeclaredValue': declaredValue ?? 0,
      'requiredDocs': requiredDocuments.join('، '),
      'hasVideo': videoEnabled,
    };
    // فیلدهای خالی ارسال نمی‌شوند (سرور با null برای optionalها سازگار نیست)
    payload.removeWhere((_, v) => v == null);
    return payload;
  }

  /// انتشار آگهی؛ خروجی پاسخ خام سرور شامل {id, status, order, listing}
  Future<Map<String, dynamic>> publish() async {
    for (var i = 0; i <= 5; i++) {
      final err = validateStep(i);
      if (err != null) {
        errorMessage = err;
        step = i;
        notifyListeners();
        throw Exception(err);
      }
    }
    final images = <({List<int> bytes, String filename})>[];
    for (final photo in photos) {
      images.add((bytes: await photo.readAsBytes(), filename: photo.name));
    }
    final result = await api.createListing(buildPayload(), images: images);
    await clearDraft();
    return result;
  }

  int feePreview({int fallback = 50000}) {
    // اگر تنظیمات مانکتیزیشن در دسترس بود، همان استفاده می‌شود؛
    // در غیر این صورت مبلغ پیش‌فرض نمایش داده می‌شود.
    return fallback;
  }

  String depositNote() => deposit == null || deposit == 0
      ? 'بدون ودیعه'
      : 'ودیعه ${formatToman(deposit)} (قابل استرداد)';
}
