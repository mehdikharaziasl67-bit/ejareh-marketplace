import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/api_exception.dart';
import '../core/image_data_url.dart';
import '../core/persian_format.dart';
import '../api/ejareh_api.dart';
import '../models/app_settings.dart';
import '../models/request.dart';

class BillingProvider extends ChangeNotifier {
  final EjarehApi api;

  List<Order> orders = [];
  MonetizationSettings? settings;
  String? monetizationPlan;
  int adCreditBalance = 0;
  int walletBalance = 0; // موجودی کیف پول از GET /api/me/billing
  bool freeListingEligible = false; // سهمیه ثبت آگهی رایگان کاربر (از سرور)
  int? listingFeePreview;
  int? shortStayFee;
  int? longTermFee;
  bool loading = false;
  String? error;
  String? highlightOrderId; // فاکتوری که باید در بالای لیست برجسته شود
  String? lastCouponMessage;
  bool? lastCouponValid;

  BillingProvider(this.api);

  Order? get highlightedOrder {
    if (highlightOrderId == null) return null;
    for (final o in orders) {
      if (o.id == highlightOrderId) return o;
    }
    return null;
  }

  List<Order> get pendingOrders => orders.where((o) => o.isPendingPayment).toList();

  static int maxAttempts = 3;
  static String _attemptsKey(String orderId) => 'ejareh_track_attempts_$orderId';

  Future<int> attemptsUsed(String orderId) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getInt(_attemptsKey(orderId)) ?? 0;
  }

  int attemptsUsedSync(String orderId) => _attemptsCache[orderId] ?? 0;
  final Map<String, int> _attemptsCache = {};

  Future<void> load() async {
    loading = true;
    error = null;
    notifyListeners();
    try {
      final overview = await api.myBillingOverview();
      orders = overview.orders;
      monetizationPlan = overview.monetizationPlan;
      adCreditBalance = overview.adCreditBalance;
      walletBalance = overview.walletBalance;
      freeListingEligible = overview.freeListingEligible;
      for (final o in orders) {
        final used = await attemptsUsed(o.id);
        _attemptsCache[o.id] = used;
      }
      try {
        settings = await api.getMonetizationSettings();
        shortStayFee = settings!.shortStayListingFee;
        longTermFee = settings!.longTermListingFee;
        listingFeePreview = settings!.feeForTier(longTerm: false);
      } catch (_) {/* تنظیمات ضروری نیست */}
    } on ApiException catch (e) {
      error = e.message;
    } catch (_) {
      error = 'بارگذاری صورتحساب ناموفق بود.';
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  void setHighlight(String? orderId) {
    highlightOrderId = orderId;
    notifyListeners();
  }

  Future<String?> createOrder({required String orderType, String? listingId, String? couponCode}) async {
    final order = await api.createOrder(orderType: orderType, listingId: listingId, couponCode: couponCode);
    highlightOrderId = order.id;
    await load();
    return order.id;
  }

  Future<bool> validateCoupon(String code, String orderType) async {
    try {
      final r = await api.validateCoupon(code.trim(), orderType);
      final valid = r['valid'] == true || r['ok'] == true || r['success'] == true;
      lastCouponValid = valid;
      final fin = r['finalAmount'];
      final disc = r['discountAmount'];
      if (valid && fin is num) {
        lastCouponMessage = 'کد تخفیف اعمال شد — قابل پرداخت: ${formatToman(fin.toInt())}'
            '${disc is num ? ' (تخفیف: ${formatToman(disc.toInt())})' : ''}';
      } else {
        lastCouponMessage = (r['message'] ?? (valid ? 'کد تخفیف معتبر است.' : 'کد تخفیف معتبر نیست.')).toString();
      }
      notifyListeners();
      return valid;
    } on ApiException catch (e) {
      lastCouponValid = false;
      lastCouponMessage = e.message;
      notifyListeners();
      return false;
    }
  }

  /// ثبت پرداخت کارت‌به‌کارت با اعتبارسنجی کامل ضدفاک
  /// خروجی: پیام خطای فارسی یا null در صورت موفقیت
  Future<String?> submitCardToCard({
    required String orderId,
    required String trackingRef,
    required String payerCardLast4,
    required String payerName,
    List<int>? receiptBytes,
    String? receiptFilename,
  }) async {
    // ۱) محدودیت تلاش
    var used = _attemptsCache[orderId] ?? await attemptsUsed(orderId);
    if (used >= maxAttempts) {
      return 'تعداد تلاش‌ها برای این فاکتور به سقف ($maxAttempts بار) رسید. لطفاً با پشتیبانی تماس بگیرید.';
    }
    // ۲) اعتبارسنجی سمت کلاینت
    final trackError = validateTrackingRef(trackingRef);
    if (trackError != null) return trackingRefErrorMessage(trackError);
    if (!isValidCardLast4(payerCardLast4)) return 'چهار رقم آخر کارت معتبر نیست (نمی‌تواند ۰۰۰۰ باشد).';
    if (!isValidPayerName(payerName)) return 'نام صاحب کارت را کامل وارد کنید (حداقل ۳ حرف).';

    final normalizedRef = normalizeTrackingRef(trackingRef);

    // ۳) رسید در سایت آپلود نمی‌شود؛ dataURL فشرده داخل بدنه ارسال می‌شود (سقف سرور ۶۰۰هزار نویسه)
    String? receiptUrl;
    if (receiptBytes != null && receiptBytes.isNotEmpty) {
      try {
        receiptUrl = jpegDataUrl(receiptBytes, maxChars: kMaxReceiptDataUrlChars);
      } catch (_) {
        // رسید اختیاری است؛ اگر از سقف سرور رد شد بدون رسید ثبت می‌کنیم
        receiptUrl = null;
      }
    }

    // ۴) ثبت در سرور (یکتا بودن کد رهگیری در سطح کل سامانه توسط بک‌اند اعمال می‌شود)
    try {
      await api.submitTracking(
        orderId,
        trackingRef: normalizedRef,
        payerCardLast4: toLatinDigits(payerCardLast4.trim()),
        payerName: payerName.trim(),
        receiptImageUrl: receiptUrl,
      );
    } on ApiException catch (e) {
      used += 1;
      _attemptsCache[orderId] = used;
      final prefs = await SharedPreferences.getInstance();
      await prefs.setInt(_attemptsKey(orderId), used);
      notifyListeners();
      return e.message;
    }

    used += 1;
    _attemptsCache[orderId] = used;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(_attemptsKey(orderId), used);
    await load();
    return null;
  }

  /// شارژ کیف پول — خروجی یکی از این سه حالت:
  /// - url: لینک درگاه آنلاین در پاسخ سرور بود (UI آن را باز می‌کند)
  /// - data: پاسخ سرور بدون لینک (مثلاً اطلاعات کارت‌به‌کارت) برای نمایش در UI
  /// - error: پیام خطای فارسی
  Future<({String? url, Map<String, dynamic>? data, String? error})> topupWallet(int amount) async {
    try {
      final r = await api.topupWallet(amount);
      // سرور: {order} برمی‌گرداند — لینک درگاه مستقیم در پاسخ شارژ نیست؛
      // پرداخت سفارش شارژ (درگاه/کارت‌به‌کارت) از بخش فاکتورها انجام می‌شود.
      final url = (r['url'] ?? r['gatewayUrl'] ?? r['paymentUrl'] ?? r['redirectUrl'])?.toString();
      await load();
      if (url != null && url.isNotEmpty) return (url: url, data: r, error: null);
      return (url: null, data: r, error: null);
    } on ApiException catch (e) {
      return (url: null, data: null, error: e.message);
    }
  }

  /// پرداخت یک سفارش از موجودی کیف پول؛ خروجی: پیام خطا یا null در صورت موفقیت
  Future<String?> payOrderFromWallet(String orderId) async {
    try {
      await api.payOrderFromWallet(orderId);
      await load();
      return null;
    } on ApiException catch (e) {
      return e.message;
    }
  }

  /// تلاش برای باز کردن درگاه آنلاین؛ خروجی: URL درگاه یا پیام خطا
  Future<({String? url, String? error})> startOnlinePayment(String orderId, {String? provider}) async {
    try {
      final r = await api.initiatePayment(orderId, provider: provider);
      final url = (r['url'] ?? r['gatewayUrl'] ?? r['paymentUrl'] ?? r['redirectUrl'])?.toString();
      if (url == null || url.isEmpty) {
        return (url: null, error: 'درگاه پاسخ معتبر برنگرداند.');
      }
      return (url: url, error: null);
    } on ApiException catch (e) {
      return (url: null, error: e.message);
    }
  }
}
