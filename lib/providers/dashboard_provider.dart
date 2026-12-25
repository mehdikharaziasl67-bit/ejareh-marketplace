import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/listing.dart';
import '../models/request.dart';

/// داده‌های تب «حساب من»: آگهی‌های من و درخواست‌های اجاره
class DashboardProvider extends ChangeNotifier {
  final EjarehApi api;

  List<Listing> myListings = [];
  List<RentalRequest> incomingRequests = []; // درخواست‌هایی که من به عنوان مالک دریافت کرده‌ام
  List<RentalRequest> outgoingRequests = []; // درخواست‌هایی که من ثبت کرده‌ام
  List<RentalRequest> requestHistory = [];
  bool loading = false;
  String? error;
  String? _myUserId;

  DashboardProvider(this.api);

  Future<void> load({String? myUserId}) async {
    if (myUserId != null) _myUserId = myUserId;
    final uid = _myUserId;
    loading = true;
    error = null;
    notifyListeners();
    try {
      // آگهی‌های من (فیلتر روی نتیجه‌ی بازار؛ بک‌اند اندپوینت اختصاصی ندارد)
      final market = await api.getMarketplace();
      myListings = uid == null ? const [] : market.listings.where((l) => l.ownerId == uid).toList();
      // درخواست‌ها (اندپوینت لیست در صورت وجود)
      final requests = await api.listRequests();
      outgoingRequests = requests.where((r) => r.renterId == null || r.renterId == uid || uid == null).toList();
      incomingRequests = uid == null ? const [] : requests.where((r) => r.ownerId == uid).toList();
      requestHistory = requests.where((r) => r.status == 'completed' || r.status == 'cancelled').toList();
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
}
