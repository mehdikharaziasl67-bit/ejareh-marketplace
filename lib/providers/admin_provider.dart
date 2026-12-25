import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/admin.dart';
import '../models/chat.dart';
import '../models/listing.dart';
import '../models/json_helpers.dart';
import '../models/request.dart';
import '../models/user.dart';

/// امتیاز ریسک خودکار ۰..۱۰۰ برای صف بررسی آگهی‌ها
int listingRiskScore(Listing listing, {List<String> bannedKeywords = const []}) {
  var score = 0;
  final text = '${listing.title} ${listing.description}'.toLowerCase();
  for (final kw in bannedKeywords) {
    final k = kw.trim().toLowerCase();
    if (k.isNotEmpty && text.contains(k)) score += 25;
  }
  if (listing.description.trim().length < 40) score += 10;
  if (listing.images.isEmpty) score += 15;
  if (listing.priceDaily != null && listing.priceDaily! > 0 && listing.priceDaily! < 10000) score += 20;
  if (listing.ownerRating == 0 && listing.ownerRatingCount == 0) score += 5;
  if (listing.title.length < 8) score += 10;
  return score.clamp(0, 100);
}

class AdminProvider extends ChangeNotifier {
  final EjarehApi api;

  AdminOverview? overview;
  MonetizationSettings settings = const MonetizationSettings();
  List<Listing> pendingListings = [];
  List<Listing> adminListings = [];
  List<Order> orders = [];
  List<AppUser> users = [];
  List<RentalRequest> requests = [];
  List<DiscountCode> discounts = [];
  List<SafetyReport> reports = [];
  List<BlacklistEntry> blacklist = [];
  CmsContent cms = const CmsContent();
  bool loading = false;
  String? error;
  final Set<String> selectedListingIds = {};

  AdminProvider(this.api);

  Future<void> _guard(Future<void> Function() fn) async {
    loading = true;
    error = null;
    notifyListeners();
    try {
      await fn();
    } on ApiException catch (e) {
      error = e.message;
    } catch (_) {
      error = 'عملیات ناموفق بود.';
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> loadOverview() => _guard(() async {
        overview = await api.adminOverview();
      });

  Future<void> loadSettings() => _guard(() async {
        try {
          settings = await api.getMonetizationSettings();
        } catch (_) {/* تنظیمات مانکتیزیشن ضروری نیست */}
      });

  Future<void> loadListings() => _guard(() async {
        try {
          adminListings = await api.adminListListings();
          pendingListings = adminListings
              .where((l) => l.status == 'pending_review' || l.status == 'pending_payment')
              .toList();
        } catch (_) {
          // fallback: از بازار عمومی فیلتر می‌کنیم
          final market = await api.getMarketplace();
          adminListings = market.listings;
          pendingListings = [];
        }
      });

  Future<void> loadOrders() => _guard(() async {
        try {
          final r = await api.client.get('/api/admin/orders');
          final list = (r is List ? r : (r is Map ? (r['orders'] ?? r['items']) : null));
          orders = _asOrderList(list);
        } on ApiException catch (e) {
          if (e.statusCode == 404 || e.statusCode == 405) {
            orders = await api.myBilling(); // fallback: فاکتورهای خودمان
          } else {
            rethrow;
          }
        }
      });

  List<Order> _asOrderList(dynamic raw) {
    if (raw is! List) return [];
    return raw.map((e) => Order.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<void> loadUsers() => _guard(() async {
        try {
          final r = await api.client.get('/api/admin/users');
          final list = (r is List ? r : (r is Map ? (r['users'] ?? r['items']) : null));
          users = _asUserList(list);
        } on ApiException catch (e) {
          if (e.statusCode == 404 || e.statusCode == 405) {
            users = []; // اندپوینت کاربران در این نسخه موجود نیست
          } else {
            rethrow;
          }
        }
      });

  List<AppUser> _asUserList(dynamic raw) {
    if (raw is! List) return [];
    return raw.map((e) => AppUser.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<void> loadRequests() => _guard(() async {
        requests = await api.adminListRequests();
      });

  Future<void> loadDiscounts() => _guard(() async {
        discounts = await api.listDiscounts();
      });

  Future<void> loadReports() => _guard(() async {
        // گزارش‌های من به صورت جداگانه؛ برای ادمین: لیست همه (اگر موجود باشد)
        try {
          final r = await api.client.get('/api/admin/reports');
          final list = (r is List ? r : (r is Map ? (r['reports'] ?? r['items']) : null));
          reports = _asReportList(list);
        } on ApiException catch (e) {
          if (e.statusCode == 404 || e.statusCode == 405) {
            reports = await api.myReports();
          } else {
            rethrow;
          }
        }
      });

  List<SafetyReport> _asReportList(dynamic raw) {
    if (raw is! List) return [];
    return raw.map((e) => SafetyReport.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  Future<void> loadBlacklist() => _guard(() async {
        blacklist = await api.listBlacklist();
      });

  Future<void> loadCms() => _guard(() async {
        cms = await api.adminCms();
      });

  // ---------- عملیات ----------
  Future<void> reviewListing(String id, String action, {String? note}) async {
    await api.reviewListing(id, action, note: note);
    await loadListings();
  }

  Future<void> bulkReview(String action) async {
    if (selectedListingIds.isEmpty) return;
    await api.bulkReviewListings(selectedListingIds.toList(), action);
    selectedListingIds.clear();
    await loadListings();
  }

  void toggleListingSelection(String id) {
    if (!selectedListingIds.remove(id)) selectedListingIds.add(id);
    notifyListeners();
  }

  Future<void> reviewOrder(String id, String action, {String? note}) =>
      _guard(() async {
        await api.reviewOrder(id, action, adminNote: note);
        await loadOrders();
      });

  Future<void> deleteOrder(String id) => _guard(() async {
        await api.deleteOrder(id);
        await loadOrders();
      });

  Future<void> reviewKyc(String userId, String action) => _guard(() async {
        await api.reviewKyc(userId, action);
        await loadUsers();
      });

  Future<void> toggleUserBlacklist(AppUser user) => _guard(() async {
        await api.updateUserControls(user.id, {'isBlacklisted': !user.isBlacklisted});
        await loadUsers();
      });

  Future<void> grantAdCredits(String userId, int credits) => _guard(() async {
        await api.updateUserControls(userId, {'adCreditsDelta': credits});
        await loadUsers();
      });

  Future<void> notifyUser(String userId, String text) => _guard(() async {
        await api.notifyUser(userId, text);
      });

  Future<void> createDiscount(Map<String, dynamic> payload) => _guard(() async {
        await api.createDiscount(payload);
        await loadDiscounts();
      });

  Future<void> updateDiscount(String id, Map<String, dynamic> payload) => _guard(() async {
        await api.updateDiscount(id, payload);
        await loadDiscounts();
      });

  Future<void> deleteDiscount(String id) => _guard(() async {
        await api.deleteDiscount(id);
        await loadDiscounts();
      });

  Future<void> updateReport(String id, String status, {String? note}) => _guard(() async {
        await api.updateReport(id, status, note: note);
        await loadReports();
      });

  Future<void> saveSettings(Map<String, dynamic> json) => _guard(() async {
        await api.updateAdminSettings(json);
        settings = settings.copyWith(
          gatewayMode: json['gatewayMode'] as String?,
          autoApproveVerified: json['autoApproveVerified'] as bool?,
          reportThreshold: asInt(json['reportThreshold']),
          validityDays: asInt(json['validityDays']),
          cardNumber: json['cardNumber'] as String?,
          cardOwner: json['cardOwner'] as String?,
          bannedKeywords: (json['bannedKeywords'] as List<String>?) ?? settings.bannedKeywords,
        );
      });

  Future<void> sendRenewalReminders() => _guard(() async {
        await api.sendRenewalReminders();
      });

  Future<void> sendEmergencySms(String text) => _guard(() async {
        await api.sendEmergencySms(text);
      });

  Future<void> addBlacklist({String? phone, String? nationalCode, String? reason}) => _guard(() async {
        await api.addBlacklist(phone: phone, nationalCode: nationalCode, reason: reason);
        await loadBlacklist();
      });

  Future<void> removeBlacklist(String id) => _guard(() async {
        await api.removeBlacklist(id);
        await loadBlacklist();
      });

  Future<void> updateSiteSettings(Map<String, dynamic> json) => _guard(() async {
        await api.updateSiteSettings(json);
        await loadCms();
      });

  Future<void> createRule(Map<String, dynamic> json) => _guard(() async {
        await api.createRule(json);
        await loadCms();
      });

  Future<void> updateRule(String id, Map<String, dynamic> json) => _guard(() async {
        await api.updateRule(id, json);
        await loadCms();
      });

  Future<void> deleteRule(String id) => _guard(() async {
        await api.deleteRule(id);
        await loadCms();
      });

  Future<void> createGuide(Map<String, dynamic> json) => _guard(() async {
        await api.createGuide(json);
        await loadCms();
      });

  Future<void> updateGuide(String id, Map<String, dynamic> json) => _guard(() async {
        await api.updateGuide(id, json);
        await loadCms();
      });

  Future<void> deleteGuide(String id) => _guard(() async {
        await api.deleteGuide(id);
        await loadCms();
      });
}
