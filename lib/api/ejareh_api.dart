import 'api_client.dart';
import 'api_exception.dart';
import '../core/demo_data.dart';
import '../core/image_data_url.dart';
import '../models/json_helpers.dart';
import '../models/user.dart';
import '../models/listing.dart';
import '../models/marketplace.dart';
import '../models/request.dart';
import '../models/chat.dart';
import '../models/app_settings.dart';
import '../models/listing_stats.dart';
import '../models/user_session.dart';

/// بسته‌ی کامل داده‌ی کاربر از `GET /api/me` سایت.
/// سرور مسیرهای جداگانه‌ی فهرست گفتگو/پیام/درخواست ندارد؛ همه‌چیز همین‌جاست.
class MeBundle {
  final AppUser user;
  final List<RentalRequest> requests;
  final List<AppNotification> notifications;
  final List<Conversation> conversations;
  final List<String> favorites;

  const MeBundle({
    required this.user,
    this.requests = const [],
    this.notifications = const [],
    this.conversations = const [],
    this.favorites = const [],
  });
}

/// کلاینت کامل REST API اپ «اجاره» — دقیقاً مطابق بک‌اند مشترک سایت (Express/Next)
class EjarehApi {
  final ApiClient client;

  /// آیا کاربر وارد شده است؟ (برای گارد علاقه‌مندی مهمان)
  bool get isSignedIn => client.hasToken;
  EjarehApi(this.client);

  DemoDataStore get _demo => DemoDataStore.instance;

  // ---------- عمومی ----------

  Future<bool> health() async {
    if (kDemoMode) return true;
    final r = await client.get('/api/health', auth: false);
    return r != null;
  }

  /// بازار با پارامترهای سمت سرور سایت (همه اختیاری).
  /// بدون page/limit سرور همه‌ی آگهی‌های فعال را برمی‌گرداند؛ showcase=0 داده‌ی نمایشی را حذف می‌کند.
  Future<MarketplaceData> getMarketplace({
    String? q,
    String? category,
    String? city,
    int? maxPrice,
    int? maxDeposit,
    bool verifiedOnly = false,
    String? condition,
    String? rentalUnit,
    String? availableDate,
    String? sort,
    int? page,
    int? limit,
    List<String>? ids,
    String? ownerId,
    String? excludeId,
    bool nearby = false,
    bool showcase = false,
  }) async {
    if (kDemoMode) return _demo.marketplaceData();
    final query = <String, String>{
      if (q != null && q.trim().isNotEmpty) 'q': q.trim(),
      if (category != null && category != 'all') 'category': category,
      if (city != null && city.isNotEmpty && city != 'همه شهرها') 'city': city,
      if (nearby) 'nearby': '1',
      if (maxPrice != null) 'maxPrice': '$maxPrice',
      if (maxDeposit != null) 'maxDeposit': '$maxDeposit',
      if (verifiedOnly) 'verifiedOnly': '1',
      if (condition != null && condition != 'all') 'condition': condition,
      if (rentalUnit != null) 'rentalUnit': rentalUnit,
      if (availableDate != null && availableDate.isNotEmpty) 'availableDate': availableDate,
      if (sort != null) 'sort': sort,
      if (page != null) 'page': '$page',
      if (limit != null) 'limit': '$limit',
      if (ids != null && ids.isNotEmpty) 'ids': ids.join(','),
      if (ownerId != null) 'ownerId': ownerId,
      if (excludeId != null) 'excludeId': excludeId,
      'showcase': showcase ? '1' : '0',
    };
    final r = await client.get('/api/marketplace', auth: false, query: query);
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

  /// گزارش ایمنی — بدنه‌ی سرور: {reportType, targetRef?, description}
  Future<void> submitSafetyReport({String? listingId, required String reason, String? note}) async {
    if (kDemoMode) return;
    final description = [
      reason.trim(),
      if (note != null && note.trim().isNotEmpty) note.trim(),
    ].join('\n');
    await client.post('/api/safety-reports', body: {
      'reportType': listingId != null ? 'listing' : 'user',
      if (listingId != null) 'targetRef': listingId,
      'description': description,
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
    // clientPlatform:'mobile' باعث می‌شود سرور sessionToken (توکن Bearer موبایل) برگرداند
    final r = await client.post('/api/auth/otp/verify', auth: false, body: {
      'phone': phone,
      'code': code,
      'clientPlatform': 'mobile',
    });
    return asMap(r); // { sessionToken, expiresAt, user }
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

  /// حذف حساب: بک‌اند مشترک سایت هنوز این مسیر را ندارد (`DELETE /api/me` پیاده نشده)،
  /// پس در حالت زنده پیام راهنما داده می‌شود و عملیات انجام نمی‌شود.
  Future<void> deleteAccount() async {
    if (kDemoMode) {
      _demo.resetSession();
      return;
    }
    throw const ApiException(0,
        'حذف خودکار حساب در نسخه‌ی فعلی سامانه فعال نیست؛ برای حذف حساب با پشتیبانی تماس بگیرید.');
  }

  /// بسته‌ی کامل کاربر جاری از GET /api/me (کاربر + درخواست‌ها + اعلان‌ها + گفتگوها + علاقه‌مندی‌ها)
  Future<MeBundle> meBundle() async {
    if (kDemoMode) {
      return MeBundle(
        user: _demo.currentUser ?? _demo.regularUser,
        requests: List.unmodifiable(_demo.requests),
        notifications: List.unmodifiable(_demo.notifications),
        conversations: List.unmodifiable(_demo.conversations),
        favorites: const [],
      );
    }
    final r = asMap(await client.get('/api/me'));
    return MeBundle(
      user: AppUser.fromJson(r),
      requests:
          asList(r['requests']).map((e) => RentalRequest.fromJson(asMap(e))).toList(),
      notifications:
          asList(r['notifications']).map((e) => AppNotification.fromJson(asMap(e))).toList(),
      conversations:
          asList(r['conversations']).map((e) => Conversation.fromJson(asMap(e))).toList(),
      favorites: asList(r['favorites']).map((e) => e.toString()).toList(),
    );
  }

  Future<AppUser> me() async {
    if (kDemoMode) return _demo.currentUser ?? _demo.regularUser;
    return (await meBundle()).user;
  }

  Future<AppUser> updateMe({
    String? fullName,
    String? city,
    String? email,
    String? role,
    bool? smsOptIn,
    String? lastSearchCity,
  }) async {
    if (kDemoMode) {
      final current = _demo.currentUser ?? _demo.regularUser;
      final updated = current.copyWith(
        fullName: fullName,
        city: city,
        email: email,
        role: role,
        smsOptIn: smsOptIn,
        lastSearchCity: lastSearchCity,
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
    if (lastSearchCity != null) body['lastSearchCity'] = lastSearchCity;
    await client.patch('/api/me', body: body);
    // پاسخ PATCH فقط زیرمجموعه‌ی کاربر است؛ نسخه‌ی کامل را از meBundle می‌گیریم
    try {
      return (await meBundle()).user;
    } catch (_) {
      return AppUser.fromJson(const {});
    }
  }

  /// احراز هویت KYC — سرور هر سه فیلد را می‌خواهد: fullName + nationalCode + bankCardLast4
  Future<Map<String, dynamic>> submitKyc({
    required String fullName,
    required String nationalCode,
    required String bankCardLast4,
  }) async {
    if (kDemoMode) {
      final current = _demo.currentUser ?? _demo.regularUser;
      _demo.currentUser = current.copyWith(kycStatus: 'pending');
      return {'ok': true};
    }
    final r = await client.post('/api/me/kyc', body: {
      'fullName': fullName.trim(),
      'nationalCode': nationalCode,
      'bankCardLast4': bankCardLast4,
    });
    return asMap(r);
  }

  /// صورتحساب کامل از GET /api/me/billing (سفارش‌ها + آگهی‌های من + پلن/اعتبار)
  Future<BillingOverview> myBillingOverview() async {
    if (kDemoMode) {
      final uid = _demo.currentUser?.id;
      return BillingOverview(
        orders: List.unmodifiable(_demo.orders),
        listingsMeta: _demo.listings
            .where((l) => uid == null || l.ownerId == uid)
            .map((l) => ListingMeta(
                  id: l.id,
                  title: l.title,
                  description: l.description,
                  city: l.city,
                  neighborhood: l.neighborhood ?? '',
                  priceDaily: l.priceDaily,
                  deposit: l.deposit,
                  status: l.status,
                  paymentStatus: l.paymentStatus,
                  isUrgent: l.isUrgent,
                  isPelle: l.isPelle,
                  ladderCount: l.ladderCount,
                  expiresAt: l.expiresAt?.toIso8601String(),
                  listingFeeAmount: null,
                  rejectionReason: l.rejectionReason,
                ))
            .toList(),
        kycStatus: _demo.currentUser?.kycStatus == 'none'
            ? 'unverified'
            : (_demo.currentUser?.kycStatus ?? 'unverified'),
        adCreditBalance: _demo.currentUser?.adCredits ?? 0,
      );
    }
    final r = await client.get('/api/me/billing');
    return BillingOverview.fromJson(asMap(r));
  }

  /// سازگاری با فراخوان‌های قدیمی: فقط سفارش‌ها
  Future<List<Order>> myBilling() async => (await myBillingOverview()).orders;

  Future<List<SafetyReport>> myReports() async {
    if (kDemoMode) return List.unmodifiable(_demo.reports);
    final r = await client.get('/api/me/reports');
    final list = asList(r is List ? r : (r is Map ? r['reports'] : null));
    return list.map((e) => SafetyReport.fromJson(asMap(e))).toList();
  }

  // ---------- آگهی‌ها، علاقه‌مندی و نظرات ----------

  /// ایجاد آگهی. عکس‌ها در سایت آپلود نمی‌شوند؛ به‌صورت dataURL فشرده داخل بدنه می‌روند
  /// (دقیقاً مثل وب). خروجی: { id, status, order, listing }
  Future<Map<String, dynamic>> createListing(
    Map<String, dynamic> payload, {
    List<({List<int> bytes, String filename})> images = const [],
  }) async {
    final body = Map<String, dynamic>.from(payload);
    if (kDemoMode) {
      final urls = List<String>.generate(images.length, (i) => 'demo://photo-${i + 1}');
      final listing = _demo.addListingFromPayload(body, urls);
      return {'id': listing.id, 'status': listing.status, 'listing': listing.toJson()};
    }
    if (images.isNotEmpty) {
      try {
        body['images'] = images.take(8).map((img) => jpegDataUrl(img.bytes)).toList();
      } on FormatException catch (e) {
        throw ApiException(400, e.message);
      }
    }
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
    // سرور فقط {title,description,priceDaily,deposit,city,neighborhood,status} را می‌پذیرد
    final allowed = <String, dynamic>{
      for (final k in const [
        'title',
        'description',
        'priceDaily',
        'deposit',
        'city',
        'neighborhood',
        'status',
      ])
        if (payload.containsKey(k)) k: payload[k],
    };
    final r = await client.patch('/api/listings/$id', body: allowed);
    return Listing.fromJson(asMap(r));
  }

  Future<void> deleteListing(String id) async {
    if (kDemoMode) {
      _demo.listings.removeWhere((l) => l.id == id);
      return;
    }
    await client.delete('/api/listings/$id');
  }

  /// جزئیات کامل آگهی از GET /api/listings/:id → {listing, similarListings, owners}
  Future<({Listing listing, List<Listing> similar})> getListingDetail(String listingId) async {
    if (kDemoMode) {
      Listing? found;
      for (final l in _demo.listings) {
        if (l.id == listingId) found = l;
      }
      if (found == null) throw const ApiException(404, 'آگهی یافت نشد.');
      final similar = _demo.listings
          .where((l) => l.id != listingId && l.categorySlug == found!.categorySlug)
          .take(8)
          .toList();
      return (listing: found, similar: similar);
    }
    final r = asMap(await client.get('/api/listings/$listingId', auth: false));
    return (
      listing: Listing.fromJson(asMap(r['listing'])),
      similar: asList(r['similarListings']).map((e) => Listing.fromJson(asMap(e))).toList(),
    );
  }

  Future<Map<String, dynamic>> toggleFavorite(String listingId) async {
    if (kDemoMode) return {'ok': true};
    final idValue = int.tryParse(listingId) ?? listingId;
    final r = await client.post('/api/favorites/toggle', body: {'listingId': idValue});
    return asMap(r);
  }

  /// آمار خصوصی آگهی‌های مالکِ واردشده — GET /api/me/listing-stats
  Future<MyListingStatsPayload> getMyListingStatsPayload() async {
    if (kDemoMode) return MyListingStatsPayload(listings: _demo.myListingStats);
    final data = asMap(await client.get('/api/me/listing-stats'));
    return MyListingStatsPayload.fromJson(data);
  }

  Future<List<MyListingStatsItem>> getMyListingStats() async {
    return (await getMyListingStatsPayload()).listings;
  }

  /// نشست‌های فعال کاربر — GET /api/me/sessions
  Future<List<UserSessionItem>> listMySessions() async {
    if (kDemoMode) {
      return const [
        UserSessionItem(id: 'demo', deviceLabel: 'این گوشی (دمو)', isCurrent: true),
      ];
    }
    final data = asMap(await client.get('/api/me/sessions'));
    return asList(data['sessions'])
        .map((e) => UserSessionItem.fromJson(asMap(e)))
        .toList();
  }

  /// لغو همه نشست‌های دیگر (به‌جز نشست فعلی) — POST /api/me/sessions/revoke-others
  Future<int> revokeOtherSessions() async {
    if (kDemoMode) return 0;
    final data = asMap(await client.post('/api/me/sessions/revoke-others', body: const {}));
    return asInt(data['revoked']) ?? 0;
  }

  /// لغو یک نشست مشخص — DELETE /api/me/sessions/:id
  Future<void> revokeSession(String sessionId) async {
    if (kDemoMode) return;
    await client.delete('/api/me/sessions/$sessionId');
  }

  /// ثبت بازدید آگهی — POST /api/listings/:id/view
  /// حذف تکراری (مالک/بازدید مجدد همان روز) سمت سرور انجام می‌شود؛
  /// خطای شبکه نباید UX صفحه جزئیات را خراب کند، پس بی‌صدا ignore می‌شود.
  Future<void> recordListingView(String listingId) async {
    if (kDemoMode) return;
    try {
      await client.post('/api/listings/$listingId/view', body: const {});
    } catch (_) {
      // عمداً بی‌صدا: ثبت بازدید نباید جریان کاربر را مختل کند.
    }
  }

  /// نظرات آگهی: سایت مسیر GET جدا ندارد؛ نظرات داخل جزئیات آگهی جاسازی شده‌اند.
  Future<List<ListingReview>> listListingReviews(String listingId) async {
    if (kDemoMode) return List.unmodifiable(_demo.reviewsByListing[listingId] ?? const []);
    final detail = await getListingDetail(listingId);
    return detail.listing.reviews;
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
      'rating': rating == rating.truncateToDouble() ? rating.toInt() : rating,
      'comment': comment,
    });
    return ListingReview.fromJson(asMap(r));
  }

  // ---------- گفتگو (منبع: بسته‌ی /api/me + ساخت/ارسال/خوانده‌شدن) ----------

  Future<Conversation> createConversation(String listingId) async {
    if (kDemoMode) return _demo.ensureConversation(listingId);
    final idValue = int.tryParse(listingId) ?? listingId;
    final r = asMap(await client.post('/api/conversations', body: {'listingId': idValue}));
    // پاسخ سرور: { conversationId, conversations[] }
    final convId = r['conversationId']?.toString();
    for (final e in asList(r['conversations'])) {
      final conv = Conversation.fromJson(asMap(e));
      if (conv.id == convId) return conv;
    }
    return Conversation(id: convId ?? '', listingId: listingId);
  }

  Future<ChatMessage> sendMessage(String conversationId, String text,
      {String? imageDataUrl, bool isRentalShortcut = false}) async {
    if (kDemoMode) return _demo.appendMessage(conversationId, text);
    final r = await client.post('/api/conversations/$conversationId/messages', body: {
      'text': text,
      if (imageDataUrl != null) 'imageUrl': imageDataUrl,
      if (isRentalShortcut) 'isRentalShortcut': true,
    });
    return ChatMessage.fromJson(asMap(r));
  }

  /// فهرست گفتگوها از بسته‌ی /api/me (شامل پیام‌های جاسازی‌شده و unreadCount واقعی)
  Future<List<Conversation>> listConversations() async {
    if (kDemoMode) return List.unmodifiable(_demo.conversations);
    return (await meBundle()).conversations;
  }

  /// پیام‌های یک گفتگو از همان بسته‌ی /api/me (سرور مسیر GET پیام ندارد)
  Future<List<ChatMessage>> listMessages(String conversationId) async {
    if (kDemoMode) return List.unmodifiable(_demo.messagesByConv[conversationId] ?? const []);
    final bundle = await meBundle();
    for (final c in bundle.conversations) {
      if (c.id == conversationId) return c.messages;
    }
    return const [];
  }

  /// علامت‌گذاری پیام‌های طرف مقابل به‌عنوان خوانده‌شده (سرور: {ok, marked})
  Future<void> markConversationRead(String conversationId) async {
    if (kDemoMode) return;
    await client.post('/api/conversations/$conversationId/read');
  }

  // ---------- اعلان‌ها ----------

  Future<List<AppNotification>> notifications() async {
    if (kDemoMode) return List.unmodifiable(_demo.notifications);
    return _tryList('/api/notifications', (e) => AppNotification.fromJson(e),
        keys: const ['notifications']);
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
          timeAgo: n.timeAgo,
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
            timeAgo: n.timeAgo,
          );
        }
      }
      return;
    }
    await client.patch('/api/notifications/$id/read');
  }

  // ---------- درخواست‌های اجاره ----------

  /// ساخت درخواست اجاره — بدنه‌ی سرور:
  /// {listingId, startDateLabel, endDateLabel, days, notes?}
  /// قیمت و جریمه را سرور محاسبه می‌کند؛ لیبل‌ها متن جلالی کامل‌اند (مثل «۲۷ آذر ۱۴۰۵»).
  Future<RentalRequest> createRequest({
    required String listingId,
    required String startDateLabel,
    required String endDateLabel,
    required int days,
    String? notes,
    int? hours,
    String? rentalUnit,
  }) async {
    if (kDemoMode) {
      // در دمو مبلغ نمایشی از قیمت آگهی حساب می‌شود تا کارت‌ها خالی نباشند
      int? total;
      int? deposit;
      for (final l in _demo.listings) {
        if (l.id == listingId) {
          total = (rentalUnit == 'hourly' && hours != null
                  ? (l.priceHourly ?? ((l.priceDaily ?? 0) / 12).round()) * hours
                  : (l.priceDaily ?? 0) * days) +
              (l.deposit ?? 0);
          deposit = l.deposit;
          break;
        }
      }
      return _demo.createRentalRequest(
        listingId: listingId,
        startDate: startDateLabel,
        endDate: endDateLabel,
        totalPrice: total,
        deposit: deposit,
      );
    }
    final r = await client.post('/api/requests', body: {
      'listingId': int.tryParse(listingId) ?? listingId,
      'startDateLabel': startDateLabel,
      'endDateLabel': endDateLabel,
      'days': days,
      if (rentalUnit != null) 'unit': rentalUnit,
      if (hours != null) 'hours': hours,
      if (notes != null && notes.trim().isNotEmpty) 'notes': notes.trim(),
    });
    return RentalRequest.fromJson(asMap(r));
  }

  /// تغییر وضعیت — کلید داخلی اپ به مقدار فارسی سرور ترجمه می‌شود
  /// (از جمله rejected ← «لغو شده» که تنها معادل رد در ماشین وضعیت سرور است).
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
          rentalFee: old.rentalFee,
          commissionAmount: old.commissionAmount,
          commissionStatus: old.commissionStatus,
          commissionOrderCode: old.commissionOrderCode,
          monthlyApprovedCount: old.monthlyApprovedCount,
          freeMonthlyApprovedLimit: old.freeMonthlyApprovedLimit,
          commissionPercent: old.commissionPercent,
          appliedCommissionPercent: old.appliedCommissionPercent,
          renterCommissionPercent: old.renterCommissionPercent,
          renterCommissionAmount: old.renterCommissionAmount,
        );
        _demo.requests[idx] = updated;
        return updated;
      }
      throw const ApiException(404, 'درخواست یافت نشد.');
    }
    try {
      final r = await client.patch('/api/requests/$id/status',
          body: {'status': requestStatusToSite(status)});
      return RentalRequest.fromJson(asMap(r));
    } on ApiException catch (e) {
      // کارمزد تأیید اجاره ماهانه (۴۰۲) — پرداخت کارمزد شرط نهایی شدن تأیید است
      // همه‌ی فیلدها additive و nullable پارس می‌شوند؛ درصدی در اپ هاردکد نمی‌شود.
      final d = e.details;
      if (e.statusCode == 402 && d is Map && d['requiresCommissionPayment'] == true) {
        final m = asMap(d);
        throw RentalCommissionRequiredException(
          message: e.message,
          orderId: m['orderId']?.toString() ?? '',
          orderCode: m['orderCode']?.toString() ?? '',
          commissionAmount: asInt(m['commissionAmount']) ?? 0,
          commissionPercent: asDouble(m['appliedCommissionPercent'] ?? m['commissionPercent']),
          monthlyApprovedCount: asInt(m['monthlyApprovedCount']) ?? 0,
          freeMonthlyLimit: asInt(m['freeMonthlyApprovedLimit'] ?? m['freeMonthlyLimit']) ?? 0,
        );
      }
      rethrow;
    }
  }

  /// صورت‌جلسه‌ی تحویل — سرور: {photos: dataURL[] (≤۶), note, confirm}
  /// تغییر وضعیت به «در حال اجاره» را سرور پس از تأیید هر دو طرف انجام می‌دهد.
  Future<Map<String, dynamic>> submitHandover(
    String id, {
    required List<String> photoDataUrls,
    String? note,
    bool confirm = true,
  }) async {
    if (kDemoMode) {
      await updateRequestStatus(id, 'active');
      return {'ok': true};
    }
    final r = await client.post('/api/requests/$id/handover', body: {
      'photos': photoDataUrls.take(6).toList(),
      'note': note ?? '',
      'confirm': confirm,
    });
    return asMap(r);
  }

  /// صورت‌جلسه‌ی بازگشت — جریمه‌ی دیرکرد را سرور از lateFeePerDay حساب می‌کند و
  /// پس از تأیید هر دو طرف وضعیت «پایان‌یافته» می‌شود.
  Future<Map<String, dynamic>> submitReturn(
    String id, {
    required List<String> photoDataUrls,
    String? note,
    bool confirm = true,
  }) async {
    if (kDemoMode) {
      await updateRequestStatus(id, 'completed');
      return {'ok': true};
    }
    final r = await client.post('/api/requests/$id/return', body: {
      'photos': photoDataUrls.take(6).toList(),
      'note': note ?? '',
      'confirm': confirm,
    });
    return asMap(r);
  }

  /// تمدید اجاره — سرور: {action: 'request'|'approve'|'reject', extraDays?}
  /// فقط مستأجر درخواست می‌دهد و فقط مالک تأیید/رد می‌کند.
  Future<Map<String, dynamic>> submitExtension(String id,
      {required String action, int? extraDays}) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/requests/$id/extension', body: {
      'action': action,
      if (extraDays != null) 'extraDays': extraDays,
    });
    return asMap(r);
  }

  Future<void> sendReminder(String id) async {
    if (kDemoMode) return;
    await client.post('/api/requests/$id/reminder');
  }

  Future<Map<String, dynamic>> submitRenterReview(String id,
      {required double rating, String? comment, bool onTimeReturn = true, bool itemConditionOk = true}) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/requests/$id/renter-review', body: {
      'rating': rating,
      'onTimeReturn': onTimeReturn,
      'itemConditionOk': itemConditionOk,
      'comment': comment ?? '',
    });
    return asMap(r);
  }

  /// فهرست درخواست‌های کاربر از بسته‌ی /api/me (سرور مسیر GET جدا ندارد)
  Future<List<RentalRequest>> listRequests() async {
    if (kDemoMode) return List.unmodifiable(_demo.requests);
    return (await meBundle()).requests;
  }

  // ---------- صورت‌حساب و پرداخت ----------

  Future<Map<String, dynamic>> validateCoupon(String code, String orderType) async {
    if (kDemoMode) {
      final normalized = code.trim().toUpperCase();
      final match = _demo.activePromos
          .where((p) => (p['code'] ?? '').toString().toUpperCase() == normalized)
          .toList();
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
      if (listingId != null) 'listingId': int.tryParse(listingId) ?? listingId,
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
          status: 'awaiting_review',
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
      'orderId': int.tryParse(orderId) ?? orderId,
      if (provider != null) 'provider': provider,
    });
    return asMap(r); // { provider, trackingId, redirectUrl }
  }

  // ---------- کیف پول ----------

  /// شارژ کیف پول — POST /api/me/wallet/topup با بدنه {amount}
  /// پاسخ سرور: {order} (سفارش شارژ)؛ پرداخت آن مثل بقیه فاکتورها با درگاه
  /// آنلاین (POST /api/payments/initiate) یا کارت‌به‌کارت انجام می‌شود.
  /// اگر سرور روزی لینک مستقیم بدهد (url/…) هم defensive پشتیبانی می‌شود.
  Future<Map<String, dynamic>> topupWallet(int amount) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/me/wallet/topup', body: {'amount': amount});
    return asMap(r);
  }

  /// پرداخت سفارش از کیف پول — POST /api/me/wallet/pay
  Future<Map<String, dynamic>> payOrderFromWallet(String orderId) async {
    if (kDemoMode) return {'ok': true};
    final r = await client.post('/api/me/wallet/pay', body: {
      'orderId': int.tryParse(orderId) ?? orderId,
    });
    return asMap(r);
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
