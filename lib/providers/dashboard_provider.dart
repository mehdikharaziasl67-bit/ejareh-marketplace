import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/listing.dart';
import '../models/request.dart';

/// داده‌های تب «حساب من»: آگهی‌های من و درخواست‌های اجاره
/// منبع واقعی سرور: بسته‌ی GET /api/me (درخواست‌ها با roleView) +
/// GET /api/marketplace?ownerId + listingsMeta در GET /api/me/billing
class DashboardProvider extends ChangeNotifier {
  final EjarehApi api;

  List<Listing> myListings = [];

  final Map<String, ListingMeta> _metaById = {};

  /// فراداده آگهی (سهمیه ارتقا/ثبت) از listingsMeta صورتحساب سرور
  ListingMeta? metaFor(String listingId) => _metaById[listingId];
  List<RentalRequest> incomingRequests = []; // درخواست‌هایی که من به عنوان مالک دریافت کرده‌ام
  List<RentalRequest> outgoingRequests = []; // درخواست‌هایی که من ثبت کرده‌ام
  List<RentalRequest> requestHistory = [];
  bool loading = false;
  String? error;
  String? _myUserId;

  DashboardProvider(this.api);

  Future<void> load({String? myUserId}) async {
    if (myUserId != null) _myUserId = myUserId;
    loading = true;
    error = null;
    notifyListeners();
    try {
      // درخواست‌ها از بسته‌ی /api/me با roleView (مالک/مستأجر) تفکیک می‌شوند
      final bundle = await api.meBundle();
      final uid = _myUserId ?? bundle.user.id;
      _myUserId = uid;
      final requests = bundle.requests;
      outgoingRequests = requests.where((r) => !r.isOwnerView(uid)).toList();
      incomingRequests = requests.where((r) => r.isOwnerView(uid)).toList();
      requestHistory = requests
          .where((r) => r.status == 'completed' || r.status == 'cancelled' || r.status == 'rejected')
          .toList();

      // آگهی‌های من: نسخه‌ی کامل بازار با فیلتر ownerId سمت سرور،
      // به‌علاوه‌ی listingsMeta صورتحساب برای آگهی‌های غایب از بازار
      // (در انتظار پرداخت/بررسی، ردشده، متوقف، منقضی)
      final market = await api.getMarketplace(ownerId: uid.isEmpty ? null : uid);
      final byId = <String, Listing>{
        for (final l in market.listings)
          if (uid.isEmpty || l.ownerId == uid || l.ownerId == null) l.id: l,
      };
      try {
        final overview = await api.myBillingOverview();
        _metaById.clear();
        for (final meta in overview.listingsMeta) {
          _metaById[meta.id] = meta;
          byId.putIfAbsent(meta.id, () => Listing.fromJson(meta.toListingJson()));
        }
      } catch (_) {/* listingsMeta ضروری نیست؛ فهرست بازار کافی است */}
      myListings = byId.values.toList();
    } on ApiException catch (e) {
      error = e.message;
    } catch (_) {
      error = 'بارگذاری اطلاعات حساب ناموفق بود.';
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> updateRequestStatus(String id, String status) async {
    await api.updateRequestStatus(id, status);
    await load();
  }

  Future<void> pauseListing(String id, bool pause) async {
    await api.updateListing(id, {'status': pause ? 'paused' : 'active'});
    await load();
  }

  Future<void> deleteListing(String id) async {
    await api.deleteListing(id);
    myListings = myListings.where((l) => l.id != id).toList();
    notifyListeners();
  }

  // آمار سریع برای تب نمای کلی
  int get activeCount => myListings.where((l) => l.status == 'active').length;
  int get pendingCount => myListings.where((l) => l.status == 'pending_review' || l.status == 'pending_payment').length;
  int get rejectedCount => myListings.where((l) => l.status == 'rejected').length;

  /// درآمد هر آگهی: مبلغ کل درخواست‌های دریافتیِ تأییدشده/فعال/تکمیل‌شده به‌ازای آگهی
  Map<String, int> get incomeByListing {
    final map = <String, int>{};
    for (final r in incomeEligibleRequests) {
      map[r.listingId] = (map[r.listingId] ?? 0) + r.totalPrice!;
    }
    return map;
  }

  /// تعداد درخواست‌های درآمدزای هر آگهی
  int incomeRequestCountFor(String listingId) =>
      incomeEligibleRequests.where((r) => r.listingId == listingId).length;

  /// درخواست‌های دریافتیِ ایجادکنندهٔ درآمد (تأییدشده/فعال/تکمیل‌شده با مبلغ کل)
  List<RentalRequest> get incomeEligibleRequests => incomingRequests
      .where((r) =>
          (r.status == 'approved' || r.status == 'active' || r.status == 'completed') && (r.totalPrice ?? 0) > 0)
      .toList();
}
