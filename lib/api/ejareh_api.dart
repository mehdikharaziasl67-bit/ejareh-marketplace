import 'api_client.dart';
import 'api_exception.dart';
import '../core/app_config.dart';
import '../core/demo_data.dart';
import '../models/json_helpers.dart';
import '../models/user.dart';
import '../models/listing.dart';
import '../models/marketplace.dart';
import '../models/request.dart';
import '../models/chat.dart';
import '../models/app_settings.dart';

/// کلاینت کامل REST API اپ «اجاره» — قرارداد موجود بک‌اند (Node.js + Express + PostgreSQL)
class EjarehApi {
  final ApiClient client;
  EjarehApi(this.client);

  DemoDataStore get _demo => DemoDataStore.instance;

  // ---------- عمومی ----------
  Future<bool> health() async {
    if (kDemoMode) return true;
    final r = await client.get('/api/health', auth: false);
    return r != null;
  }

  Future<MarketplaceData> getMarketplace() async {
    if (kDemoMode) return _demo.marketplaceData();
    final r = await client.get('/api/marketplace', auth: false);
    return MarketplaceData.fromJson(r);
  }

  Future<MonetizationSettings> getMonetizationSettings() async {
    if (kDemoMode) return _demo.monetizationSettings;
    final r = await client.get('/api/monetization/settings', auth: false);
    return MonetizationSettings.fromJson(asMap(r));
  }

  Future<List<Map<String, dynamic>>> getActivePromos() async {
    if (kDemoMode) return List.unmodifiable(_demo.activePromos);
    final r = await client.get('/api/promos/active', auth: false);
    return asList(r is List ? r : (r is Map ? (r['promos'] ?? r['items']) : null))
        .map(asMap)
        .toList();
  }

  Future<CmsContent> getCms() async {
    if (kDemoMode) return _demo.cmsContent();
    final r = await client.get('/api/cms', auth: false);
    return CmsContent.fromJson(asMap(r));
  }

  Future<void> submitSafetyReport({String? listingId, required String reason, String? note}) async {
    if (kDemoMode) return;
    await client.post('/api/safety-reports', body: {
      'listingId': listingId,
      'reason': reason,
      'note': note,
    });
  }

  // ---------- احراز هویت و حساب ----------
  Future<Map<String, dynamic>> requestOtp(String phone) async {
    if (kDemoMode) return {'ok': true, 'demo': true};
    final r = await client.post('/api/auth/otp/request', auth: false, body: {'phone': phone});
    return asMap(r);
  }

  Future<Map<String, dynamic>> verifyOtp(String phone, String code) async {
    if (kDemoMode) {
      final user = _demo.loginByPhone(phone);
      return {'token': 'demo-token-${user.id}', 'user': user};
    }
    final r = await client.post('/api/auth/otp/verify', auth: false, body: {
      'phone': phone,
      'code': code,
    });
    return asMap(r); // { token, user }
  }

  Future<void> logout() async {
    if (kDemoMode) {
      _demo.resetSession();
      return;
    }
    await client.post('/api/auth/logout');
  }

  Future<void> logoutAll() async {
    if (kDemoMode) {
      _demo.resetSession();
      return;
    }
    await client.post('/api/auth/logout-all');
  }

  /// حذف حساب کاربری (الزامی برای کافه‌بازار و گوگل‌پلی)
  Future<void> deleteAccount() async {
    if (kDemoMode) {
      _demo.resetSession();
      return;
    }
    await client.delete('/api/me');
  }

  Future<AppUser> me() async {
    if (kDemoMode) return _demo.currentUser ?? _demo.regularUser;
    final r = await client.get('/api/me');
    return AppUser.fromJson(asMap(r));
  }

  Future<AppUser> updateMe({
    String? fullName,
    String? city,
    String? email,
    String? role,
    bool? smsOptIn,
  }) async {
    if (kDemoMode) {
      final current = _demo.currentUser ?? _demo.regularUser;
      final updated = current.copyWith(
        fullName: fullName,
        city: city,
        email: email,
        role: role,
        smsOptIn: smsOptIn,
      );
      _demo.currentUser = updated;
      return updated;
    }
    final body = <String, dynamic>{};
    if (fullName != null) body['fullName'] = fullName;
    if (city != null) body['city'] = city;
    if (email != null) body['email'] = email;
    if (role != null) body['role'] = role;
    if (smsOptIn != null) body['smsOptIn'] = smsOptIn;
    final r = await client.patch('/api/me', body: body);
    return AppUser.fromJson(asMap(r));
  }

  Future<Map<String, dynamic>> submitKyc({
    required String nationalCode,
    required String bankCardLast4,
  }) async {
    if (kDemoMode) {
      final current = _demo.currentUser ?? _demo.regularUser;
      _demo.currentUser = current.copyWith(kycStatus: 'pending');
      return {'ok': true};
    }
    final r = await client.post('/api/me/kyc', body: {
      'nationalCode': nationalCode,
      'bankCardLast4': bankCardLast4,
    });
    return asMap(r);
  }

  /// پاسخ شامل سفارش‌ها و تنظیمات است؛ با ساختارهای مختلف سازگار می‌شود
  Future<List<Order>> myBilling() async {
    if (kDemoMode) return List.unmodifiable(_demo.orders);
    final r = await client.get('/api/me/billing');
    final list = asList(r is List
        ? r
        : (r is Map ? (r['orders'] ?? r['invoices'] ?? r['items']) : null));
    return list.map((e) => Order.fromJson(asMap(e))).toList();
  }

  Future<List<SafetyReport>> myReports() async {
    if (kDemoMode) return List.unmodifiable(_demo.reports);
    final r = await client.get('/api/me/reports');
    final list = asList(r is List ? r : (r is Map ? r['reports'] : null));
    return list.map((e) => SafetyReport.fromJson(asMap(e))).toList();
  }

  // ---------- آگهی‌ها، علاقه‌مندی، بازدید و نظرات ----------
  /// ایجاد آگهی: ابتدا تصاویر آپلود می‌شوند، بعد بدنه با URLها ثبت می‌شود.
  /// خروجی: { id, status, order, listing }
  Future<Map<String, dynamic>> createListing(
    Map<String, dynamic> payload, {
    List<({List<int> bytes, String filename})> images = const [],
  }) async {
    if (kDemoMode) {
      final urls = List<String>.generate(images.length, (i) => 'demo://photo-${i + 1}');
      final listing = _demo.addListingFromPayload(payload, urls);
      return {'id': listing.id, 'status': listing.status, 'listing': listing.toJson()};
    }
    final urls = <String>[];
    for (final img in images) {
      final url = await client.uploadImage(img.bytes, img.filename);
      if (url != null) urls.add(url);
    }
    final body = Map<String, dynamic>.from(payload);
    body['images'] = urls;
    final r = await client.post('/api/listings', body: body);
    return asMap(r);
  }

  Future<Listing> updateListing(String id, Map<String, dynamic> payload) async {
    if (kDemoMode) {
      final idx = _demo.listings.indexWhere((l) => l.id == id);
      if (idx >= 0) {
        final cur = _demo.listings[idx];
        final updated = Listing.fromJson({...cur.toJson(), 'id': cur.id, ...payload});
        _demo.listings[idx] = updated;
        return updated;
      }
      throw const ApiException(404, 'آگهی یافت نشد.');
    }
    final r = await client.patch('/api/listings/$id', body: payload);
    return Listing.fromJson(asMap(r));
  }

  Future<void> deleteListing(String id) async {
    if (kDemoMode) {
      _demo.listings.removeWhere((l) => l.id == id);
      return;
    }
    await client.delete('/api/listings/$id');
  }

  Future<Map<String, dynamic>> toggleFavorite(String listingId) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/favorites/toggle', body: {'listingId': listingId});
    return asMap(r);
  }

  Future<List<ListingReview>> listListingReviews(String listingId) async {
    if (kDemoMode) return List.unmodifiable(_demo.reviewsByListing[listingId] ?? const []);
    final r = await client.get('/api/listings/$listingId/reviews');
    final list = (r is List ? r : (r is Map ? (r['reviews'] ?? r['items']) : null));
    if (list is! List) return const [];
    return list.map((e) => ListingReview.fromJson(asMap(e))).toList();
  }

  Future<ListingReview> createReview(String listingId, double rating, String comment) async {
    if (kDemoMode) {
      final review = ListingReview(
        id: 'rev-${DateTime.now().millisecondsSinceEpoch}',
        authorName: _demo.currentUser?.fullName ?? 'کاربر اجاره',
        rating: rating,
        comment: comment,
        createdAt: DateTime.now().toIso8601String(),
      );
      _demo.reviewsByListing.putIfAbsent(listingId, () => []).insert(0, review);
      return review;
    }
    final r = await client.post('/api/listings/$listingId/reviews', body: {
      'rating': rating,
      'comment': comment,
    });
    return ListingReview.fromJson(asMap(r));
  }

  // ---------- گفتگو ----------
  Future<Conversation> createConversation(String listingId) async {
    if (kDemoMode) return _demo.ensureConversation(listingId);
    final r = await client.post('/api/conversations', body: {'listingId': listingId});
    return Conversation.fromJson(asMap(r));
  }

  Future<ChatMessage> sendMessage(String conversationId, String text) async {
    if (kDemoMode) return _demo.appendMessage(conversationId, text);
    final r = await client.post('/api/conversations/$conversationId/messages', body: {'text': text});
    return ChatMessage.fromJson(asMap(r));
  }

  Future<List<Conversation>> listConversations() async {
    if (kDemoMode) return List.unmodifiable(_demo.conversations);
    return _tryList('/api/conversations', (e) => Conversation.fromJson(e), keys: const ['conversations']);
  }

  Future<List<ChatMessage>> listMessages(String conversationId) async {
    if (kDemoMode) return List.unmodifiable(_demo.messagesByConv[conversationId] ?? const []);
    return _tryList('/api/conversations/$conversationId/messages', (e) => ChatMessage.fromJson(e), keys: const ['messages']);
  }

  // ---------- اعلان‌ها ----------
  Future<List<AppNotification>> notifications() async {
    if (kDemoMode) return List.unmodifiable(_demo.notifications);
    return _tryList('/api/notifications', (e) => AppNotification.fromJson(e), keys: const ['notifications']);
  }

  Future<void> markAllNotificationsRead() async {
    if (kDemoMode) {
      for (var i = 0; i < _demo.notifications.length; i++) {
        final n = _demo.notifications[i];
        _demo.notifications[i] = AppNotification(
          id: n.id,
          title: n.title,
          body: n.body,
          read: true,
          createdAt: n.createdAt,
          type: n.type,
        );
      }
      return;
    }
    await client.post('/api/notifications/read-all');
  }

  Future<void> markNotificationRead(String id) async {
    if (kDemoMode) {
      for (var i = 0; i < _demo.notifications.length; i++) {
        final n = _demo.notifications[i];
        if (n.id == id) {
          _demo.notifications[i] = AppNotification(
            id: n.id,
            title: n.title,
            body: n.body,
            read: true,
            createdAt: n.createdAt,
            type: n.type,
          );
        }
      }
      return;
    }
    await client.patch('/api/notifications/$id/read');
  }

  // ---------- درخواست‌های اجاره ----------
  Future<RentalRequest> createRequest({
    required String listingId,
    required String startDate,
    required String endDate,
    int? totalPrice,
    int? deposit,
  }) async {
    if (kDemoMode) {
      return _demo.createRentalRequest(
        listingId: listingId,
        startDate: startDate,
        endDate: endDate,
        totalPrice: totalPrice,
        deposit: deposit,
      );
    }
    final r = await client.post('/api/requests', body: {
      'listingId': listingId,
      'startDate': startDate,
      'endDate': endDate,
      if (totalPrice != null) 'totalPrice': totalPrice,
      if (deposit != null) 'deposit': deposit,
    });
    return RentalRequest.fromJson(asMap(r));
  }

  Future<RentalRequest> updateRequestStatus(String id, String status) async {
    if (kDemoMode) {
      final idx = _demo.requests.indexWhere((r) => r.id == id);
      if (idx >= 0) {
        final old = _demo.requests[idx];
        final updated = RentalRequest(
          id: old.id,
          listingId: old.listingId,
          listingTitle: old.listingTitle,
          listingImage: old.listingImage,
          renterId: old.renterId,
          renterName: old.renterName,
          ownerId: old.ownerId,
          ownerName: old.ownerName,
          startDate: old.startDate,
          endDate: old.endDate,
          totalPrice: old.totalPrice,
          deposit: old.deposit,
          status: status,
          createdAt: old.createdAt,
          lateFeeAmount: old.lateFeeAmount,
        );
        _demo.requests[idx] = updated;
        return updated;
      }
      throw const ApiException(404, 'درخواست یافت نشد.');
    }
    final r = await client.patch('/api/requests/$id/status', body: {'status': status});
    return RentalRequest.fromJson(asMap(r));
  }

  Future<Map<String, dynamic>> submitHandover(
    String id, {
    required Map<String, bool> checklist,
    String? notes,
    required List<String> photoUrls,
    String? contractCode,
  }) async {
    if (kDemoMode) {
      await updateRequestStatus(id, 'active');
      return {'ok': true};
    }
    final r = await client.post('/api/requests/$id/handover', body: {
      'checklist': checklist,
      'notes': notes,
      'photos': photoUrls,
      'contractCode': contractCode,
    });
    return asMap(r);
  }

  Future<Map<String, dynamic>> submitReturn(
    String id, {
    required Map<String, bool> checklist,
    String? condition,
    String? notes,
    required List<String> photoUrls,
    int? lateFeeAmount,
  }) async {
    if (kDemoMode) {
      await updateRequestStatus(id, 'completed');
      return {'ok': true};
    }
    final r = await client.post('/api/requests/$id/return', body: {
      'checklist': checklist,
      'condition': condition,
      'notes': notes,
      'photos': photoUrls,
      if (lateFeeAmount != null) 'lateFeeAmount': lateFeeAmount,
    });
    return asMap(r);
  }

  Future<Map<String, dynamic>> submitExtension(String id, {required String newEndDate, String? reason}) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/requests/$id/extension', body: {
      'newEndDate': newEndDate,
      if (reason != null) 'reason': reason,
    });
    return asMap(r);
  }

  Future<void> sendReminder(String id) async {
    if (kDemoMode) return;
    await client.post('/api/requests/$id/reminder');
  }

  Future<Map<String, dynamic>> submitRenterReview(String id, {required double rating, String? comment}) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/requests/$id/renter-review', body: {
      'rating': rating,
      'comment': comment,
    });
    return asMap(r);
  }

  Future<List<RentalRequest>> listRequests() async {
    if (kDemoMode) return List.unmodifiable(_demo.requests);
    return _tryList('/api/requests', (e) => RentalRequest.fromJson(e), keys: const ['requests']);
  }

  // ---------- صورت‌حساب و پرداخت ----------
  Future<Map<String, dynamic>> validateCoupon(String code, String orderType) async {
    if (kDemoMode) {
      final normalized = code.trim().toUpperCase();
      final match = _demo.activePromos.where((p) => (p['code'] ?? '').toString().toUpperCase() == normalized).toList();
      if (match.isNotEmpty) return {'valid': true, 'message': 'کد تخفیف ${match.first['code']} اعمال شد.'};
      return {'valid': false, 'message': 'کد تخفیف معتبر نیست.'};
    }
    final r = await client.post('/api/billing/validate-coupon', body: {
      'code': code,
      'orderType': orderType,
    });
    return asMap(r);
  }

  Future<Order> createOrder({required String orderType, String? listingId, String? couponCode}) async {
    if (kDemoMode) {
      final order = Order(
        id: 'demo-o-${DateTime.now().millisecondsSinceEpoch}',
        orderType: orderType,
        amount: _demo.monetizationSettings.feeFor('default'),
        status: 'pending_payment',
        listingId: listingId,
        createdAt: DateTime.now().toIso8601String(),
      );
      _demo.orders.insert(0, order);
      return order;
    }
    final r = await client.post('/api/orders', body: {
      'orderType': orderType,
      if (listingId != null) 'listingId': listingId,
      if (couponCode != null) 'couponCode': couponCode,
    });
    return Order.fromJson(asMap(r));
  }

  Future<Map<String, dynamic>> submitTracking(
    String orderId, {
    required String trackingRef,
    required String payerCardLast4,
    required String payerName,
    String? receiptImageUrl,
  }) async {
    if (kDemoMode) {
      final idx = _demo.orders.indexWhere((o) => o.id == orderId);
      if (idx >= 0) {
        final old = _demo.orders[idx];
        _demo.orders[idx] = Order(
          id: old.id,
          orderType: old.orderType,
          amount: old.amount,
          status: 'pending_payment',
          listingId: old.listingId,
          listingTitle: old.listingTitle,
          trackingRef: trackingRef,
          payerCardLast4: payerCardLast4,
          payerName: payerName,
          receiptImageUrl: receiptImageUrl,
          adminNote: 'رسید ثبت شد و در انتظار تایید مدیر است.',
          createdAt: old.createdAt,
          trackingAttempts: old.trackingAttempts + 1,
        );
      }
      return {'ok': true};
    }
    final r = await client.post('/api/orders/$orderId/tracking', body: {
      'trackingRef': trackingRef,
      'payerCardLast4': payerCardLast4,
      'payerName': payerName,
      if (receiptImageUrl != null) 'receiptImageUrl': receiptImageUrl,
    });
    return asMap(r);
  }

  Future<Map<String, dynamic>> initiatePayment(String orderId, {String? provider}) async {
    if (kDemoMode) return {'error': 'در درگاه حالت دمو، از بخش کارت‌به‌کارت استفاده کنید.'};
    final r = await client.post('/api/payments/initiate', body: {
      'orderId': orderId,
      if (provider != null) 'provider': provider,
    });
    return asMap(r); // { url, ... }
  }

  // ---------- ابزار کمکی: لیست‌های اختیاری با fallback خالی ----------
  Future<List<T>> _tryList<T>(
    String path,
    T Function(Map<String, dynamic>) fromJson, {
    List<String> keys = const [],
  }) async {
    try {
      final r = await client.get(path);
      dynamic raw = r;
      if (r is Map) {
        for (final k in keys) {
          if (r[k] is List) {
            raw = r[k];
            break;
          }
        }
        if (raw is Map) raw = r['items'] ?? r['data'] ?? r['results'];
      }
      return asList(raw).map((e) => fromJson(asMap(e))).toList();
    } on ApiException catch (e) {
      if (e.statusCode == 404 || e.statusCode == 405) return <T>[];
      rethrow;
    }
  }
}
