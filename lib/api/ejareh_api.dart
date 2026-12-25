import 'api_client.dart';
import 'api_exception.dart';
import '../models/json_helpers.dart';
import '../models/user.dart';
import '../models/listing.dart';
import '../models/marketplace.dart';
import '../models/request.dart';
import '../models/chat.dart';
import '../models/admin.dart';

/// کلاینت کامل REST API اپ «اجاره» — قرارداد موجود بک‌اند (Node.js + Express + PostgreSQL)
class EjarehApi {
  final ApiClient client;
  EjarehApi(this.client);

  // ---------- عمومی ----------
  Future<bool> health() async {
    final r = await client.get('/api/health', auth: false);
    return r != null;
  }

  Future<MarketplaceData> getMarketplace() async {
    final r = await client.get('/api/marketplace', auth: false);
    return MarketplaceData.fromJson(r);
  }

  Future<MonetizationSettings> getMonetizationSettings() async {
    final r = await client.get('/api/monetization/settings', auth: false);
    return MonetizationSettings.fromJson(asMap(r));
  }

  Future<List<Map<String, dynamic>>> getActivePromos() async {
    final r = await client.get('/api/promos/active', auth: false);
    return asList(r is List ? r : (r is Map ? (r['promos'] ?? r['items']) : null))
        .map(asMap)
        .toList();
  }

  Future<CmsContent> getCms() async {
    final r = await client.get('/api/cms', auth: false);
    return CmsContent.fromJson(asMap(r));
  }

  Future<void> submitSafetyReport({String? listingId, required String reason, String? note}) async {
    await client.post('/api/safety-reports', body: {
      'listingId': listingId,
      'reason': reason,
      'note': note,
    });
  }

  // ---------- احراز هویت و حساب ----------
  Future<Map<String, dynamic>> requestOtp(String phone) async {
    final r = await client.post('/api/auth/otp/request', auth: false, body: {'phone': phone});
    return asMap(r);
  }

  Future<Map<String, dynamic>> verifyOtp(String phone, String code) async {
    final r = await client.post('/api/auth/otp/verify', auth: false, body: {
      'phone': phone,
      'code': code,
    });
    return asMap(r); // { token, user }
  }

  Future<void> logout() => client.post('/api/auth/logout');
  Future<void> logoutAll() => client.post('/api/auth/logout-all');

  Future<AppUser> me() async {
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
    final r = await client.post('/api/me/kyc', body: {
      'nationalCode': nationalCode,
      'bankCardLast4': bankCardLast4,
    });
    return asMap(r);
  }

  /// پاسخ شامل سفارش‌ها و تنظیمات است؛ با ساختارهای مختلف سازگار می‌شود
  Future<List<Order>> myBilling() async {
    final r = await client.get('/api/me/billing');
    final list = asList(r is List
        ? r
        : (r is Map ? (r['orders'] ?? r['invoices'] ?? r['items']) : null));
    return list.map((e) => Order.fromJson(asMap(e))).toList();
  }

  Future<List<SafetyReport>> myReports() async {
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
    final r = await client.patch('/api/listings/$id', body: payload);
    return Listing.fromJson(asMap(r));
  }

  Future<void> deleteListing(String id) => client.delete('/api/listings/$id');

  Future<Map<String, dynamic>> toggleFavorite(String listingId) async {
    final r = await client.post('/api/favorites/toggle', body: {'listingId': listingId});
    return asMap(r);
  }

  Future<ListingReview> createReview(String listingId, double rating, String comment) async {
    final r = await client.post('/api/listings/$listingId/reviews', body: {
      'rating': rating,
      'comment': comment,
    });
    return ListingReview.fromJson(asMap(r));
  }

  // ---------- گفتگو ----------
  Future<Conversation> createConversation(String listingId) async {
    final r = await client.post('/api/conversations', body: {'listingId': listingId});
    return Conversation.fromJson(asMap(r));
  }

  Future<ChatMessage> sendMessage(String conversationId, String text) async {
    final r = await client.post('/api/conversations/$conversationId/messages', body: {'text': text});
    return ChatMessage.fromJson(asMap(r));
  }

  Future<List<Conversation>> listConversations() =>
      _tryList('/api/conversations', (e) => Conversation.fromJson(e), keys: const ['conversations']);

  Future<List<ChatMessage>> listMessages(String conversationId) =>
      _tryList('/api/conversations/$conversationId/messages', (e) => ChatMessage.fromJson(e), keys: const ['messages']);

  // ---------- اعلان‌ها ----------
  Future<List<AppNotification>> notifications() =>
      _tryList('/api/notifications', (e) => AppNotification.fromJson(e), keys: const ['notifications']);

  Future<void> markAllNotificationsRead() => client.post('/api/notifications/read-all');

  Future<void> markNotificationRead(String id) => client.patch('/api/notifications/$id/read');

  // ---------- درخواست‌های اجاره ----------
  Future<RentalRequest> createRequest({
    required String listingId,
    required String startDate,
    required String endDate,
    int? totalPrice,
    int? deposit,
  }) async {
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
    final r = await client.post('/api/requests/$id/extension', body: {
      'newEndDate': newEndDate,
      if (reason != null) 'reason': reason,
    });
    return asMap(r);
  }

  Future<void> sendReminder(String id) => client.post('/api/requests/$id/reminder');

  Future<Map<String, dynamic>> submitRenterReview(String id, {required double rating, String? comment}) async {
    final r = await client.post('/api/requests/$id/renter-review', body: {
      'rating': rating,
      'comment': comment,
    });
    return asMap(r);
  }

  Future<List<RentalRequest>> listRequests() =>
      _tryList('/api/requests', (e) => RentalRequest.fromJson(e), keys: const ['requests']);

  Future<List<RentalRequest>> adminListRequests() =>
      _tryList('/api/admin/requests', (e) => RentalRequest.fromJson(e), keys: const ['requests']);

  // ---------- صورت‌حساب و پرداخت ----------
  Future<Map<String, dynamic>> validateCoupon(String code, String orderType) async {
    final r = await client.post('/api/billing/validate-coupon', body: {
      'code': code,
      'orderType': orderType,
    });
    return asMap(r);
  }

  Future<Order> createOrder({required String orderType, String? listingId, String? couponCode}) async {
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
    final r = await client.post('/api/orders/$orderId/tracking', body: {
      'trackingRef': trackingRef,
      'payerCardLast4': payerCardLast4,
      'payerName': payerName,
      if (receiptImageUrl != null) 'receiptImageUrl': receiptImageUrl,
    });
    return asMap(r);
  }

  Future<Map<String, dynamic>> initiatePayment(String orderId, {String? provider}) async {
    final r = await client.post('/api/payments/initiate', body: {
      'orderId': orderId,
      if (provider != null) 'provider': provider,
    });
    return asMap(r); // { url, ... }
  }

  // ---------- پنل مدیریت ----------
  Future<AdminOverview> adminOverview() async {
    final r = await client.get('/api/admin/overview');
    return AdminOverview.fromJson(asMap(r));
  }

  Future<MonetizationSettings> adminSettings() async {
    final r = await client.get('/api/admin/promos-and-sms'); // بعضی نسخه‌ها تنظیمات را هم می‌دهند
    return MonetizationSettings.fromJson(asMap(r));
  }

  Future<void> updateAdminSettings(Map<String, dynamic> settings) async {
    await client.patch('/api/admin/settings', body: settings);
  }

  Future<List<DiscountCode>> listDiscounts() =>
      _tryList('/api/admin/discounts', (e) => DiscountCode.fromJson(e), keys: const ['discounts']);

  Future<DiscountCode> createDiscount(Map<String, dynamic> payload) async {
    final r = await client.post('/api/admin/discounts', body: payload);
    return DiscountCode.fromJson(asMap(r));
  }

  Future<DiscountCode> updateDiscount(String id, Map<String, dynamic> payload) async {
    final r = await client.patch('/api/admin/discounts/$id', body: payload);
    return DiscountCode.fromJson(asMap(r));
  }

  Future<void> deleteDiscount(String id) => client.delete('/api/admin/discounts/$id');

  Future<Map<String, dynamic>> sendRenewalReminders() async {
    final r = await client.post('/api/admin/sms/send-renewal-reminders');
    return asMap(r);
  }

  Future<Map<String, dynamic>> sendEmergencySms(String text) async {
    final r = await client.post('/api/admin/sms/emergency', body: {'text': text});
    return asMap(r);
  }

  Future<Map<String, dynamic>> reviewOrder(String orderId, String action, {String? adminNote}) async {
    final r = await client.post('/api/admin/orders/$orderId/review', body: {
      'action': action, // approve | reject | waive
      if (adminNote != null && adminNote.isNotEmpty) 'adminNote': adminNote,
    });
    return asMap(r);
  }

  Future<void> deleteOrder(String orderId) => client.delete('/api/admin/orders/$orderId');

  Future<Map<String, dynamic>> reviewKyc(String userId, String action) async {
    final r = await client.post('/api/admin/users/$userId/kyc', body: {'action': action});
    return asMap(r);
  }

  Future<Map<String, dynamic>> updateUserControls(String userId, Map<String, dynamic> controls) async {
    final r = await client.patch('/api/admin/users/$userId/controls', body: controls);
    return asMap(r);
  }

  Future<Map<String, dynamic>> notifyUser(String userId, String text) async {
    final r = await client.post('/api/admin/users/$userId/notify', body: {'text': text});
    return asMap(r);
  }

  Future<List<BlacklistEntry>> listBlacklist() =>
      _tryList('/api/admin/blacklist', (e) => BlacklistEntry.fromJson(e), keys: const ['blacklist']);

  Future<BlacklistEntry> addBlacklist({String? phone, String? nationalCode, String? reason}) async {
    final r = await client.post('/api/admin/blacklist', body: {
      if (phone != null) 'phone': phone,
      if (nationalCode != null) 'nationalCode': nationalCode,
      if (reason != null) 'reason': reason,
    });
    return BlacklistEntry.fromJson(asMap(r));
  }

  Future<void> removeBlacklist(String id) => client.delete('/api/admin/blacklist/$id');

  Future<Map<String, dynamic>> updateReport(String id, String status, {String? note}) async {
    final r = await client.patch('/api/admin/reports/$id', body: {
      'status': status, // resolved | dismissed | open
      if (note != null) 'note': note,
    });
    return asMap(r);
  }

  Future<List<Listing>> adminListListings() =>
      _tryList('/api/admin/listings', (e) => Listing.fromJson(e), keys: const ['listings']);

  Future<Listing> adminUpdateListing(String id, Map<String, dynamic> payload) async {
    final r = await client.patch('/api/admin/listings/$id', body: payload);
    return Listing.fromJson(asMap(r));
  }

  Future<void> adminDeleteListing(String id) => client.delete('/api/admin/listings/$id');

  Future<Map<String, dynamic>> reviewListing(String id, String action, {String? note}) async {
    final r = await client.post('/api/admin/listings/$id/review', body: {
      'action': action, // approve | reject
      if (note != null) 'note': note,
    });
    return asMap(r);
  }

  Future<Map<String, dynamic>> bulkReviewListings(List<String> ids, String action) async {
    final r = await client.post('/api/admin/listings/bulk-review', body: {
      'ids': ids,
      'action': action,
    });
    return asMap(r);
  }

  Future<CmsContent> adminCms() async {
    final r = await client.get('/api/admin/cms');
    return CmsContent.fromJson(asMap(r));
  }

  Future<Map<String, dynamic>> updateSiteSettings(Map<String, dynamic> settings) async {
    final r = await client.patch('/api/admin/cms/settings', body: settings);
    return asMap(r);
  }

  Future<CmsRule> createRule(Map<String, dynamic> payload) async {
    final r = await client.post('/api/admin/cms/rules', body: payload);
    return CmsRule.fromJson(asMap(r));
  }

  Future<CmsRule> updateRule(String id, Map<String, dynamic> payload) async {
    final r = await client.patch('/api/admin/cms/rules/$id', body: payload);
    return CmsRule.fromJson(asMap(r));
  }

  Future<void> deleteRule(String id) => client.delete('/api/admin/cms/rules/$id');

  Future<CmsGuide> createGuide(Map<String, dynamic> payload) async {
    final r = await client.post('/api/admin/cms/guides', body: payload);
    return CmsGuide.fromJson(asMap(r));
  }

  Future<CmsGuide> updateGuide(String id, Map<String, dynamic> payload) async {
    final r = await client.patch('/api/admin/cms/guides/$id', body: payload);
    return CmsGuide.fromJson(asMap(r));
  }

  Future<void> deleteGuide(String id) => client.delete('/api/admin/cms/guides/$id');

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
