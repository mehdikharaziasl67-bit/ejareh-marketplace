import '../models/app_settings.dart';
import '../models/chat.dart';
import '../models/listing.dart';
import '../models/marketplace.dart';
import '../models/request.dart';
import '../models/user.dart';
import '../models/listing_stats.dart';

/// داده‌های نمونه برای حالت دمو (DEMO_MODE=true) — تست کامل روی گوشی واقعی بدون نیاز به بک‌اند.
class DemoDataStore {
  DemoDataStore._() {
    _seed();
  }

  static final DemoDataStore instance = DemoDataStore._();

  static const String demoUserId = 'demo-user-1';
  static const String demoUserPhone = '09120000000';
  static const String demoOtpCode = '123456';

  late AppUser regularUser;
  AppUser? currentUser;

  final List<Listing> listings = [];
  final List<RentalRequest> requests = [];
  final List<Order> orders = [];
  final List<Conversation> conversations = [];
  final Map<String, List<ChatMessage>> messagesByConv = {};
  final List<AppNotification> notifications = [];
  final Map<String, List<ListingReview>> reviewsByListing = {};
  final List<Map<String, dynamic>> activePromos = [];
  final List<MyListingStatsItem> myListingStats = [];
  final List<SafetyReport> reports = [];
  late MonetizationSettings monetizationSettings;

  int _seq = 100;

  String _nextId(String prefix) => '$prefix-${++_seq}';

  void resetSession() {
    currentUser = null;
  }

  void _seed() {
    final now = DateTime.now();

    regularUser = const AppUser(
      id: demoUserId,
      phone: demoUserPhone,
      fullName: 'امیررضا محمدی',
      email: 'amir@example.ir',
      city: 'تهران',
      role: 'owner',
      smsOptIn: true,
      kycStatus: 'verified',
      isVerified: true,
      rating: 4.8,
      ratingCount: 14,
      adCredits: 3,
      completedRentals: 9,
    );

    listings.addAll([
      Listing(
        id: 'demo-l1',
        ownerId: demoUserId,
        ownerName: 'امیررضا محمدی',
        ownerVerified: true,
        ownerRating: 4.9,
        ownerRatingCount: 12,
        title: 'دوربین بدون‌آینه Sony Alpha A7 III + لنز ۲۴-۷۰',
        description: 'دوربین کاملاً سالم با ۲ عدد باتری، کارت حافظه ۶۴ گیگ و کیف ضدضربه. مناسب پروژه‌های عکاسی، فرمالیته و تولید محتوا.',
        categorySlug: 'cameras',
        brand: 'Sony',
        model: 'Alpha A7 III',
        condition: 'در حد نو',
        specs: const {'سنسور': 'Full-Frame', 'رزولوشن': '۲۴ مگاپیکسل', 'خروجی': '4K HDMI'},
        priceHourly: 80000,
        priceDaily: 650000,
        priceWeekly: 3800000,
        deposit: 15000000,
        discountPct: 10,
        minDays: 1,
        maxDays: 21,
        city: 'تهران',
        province: 'تهران',
        neighborhood: 'سعادت‌آباد',
        lat: 35.7845,
        lng: 51.3754,
        pickupAvailable: true,
        deliveryAvailable: true,
        deliveryCost: 120000,
        cancellationPolicy: 'تا ۲۴ ساعت قبل رایگان',
        guaranteeType: 'چک یا ودیعه نقدی',
        lateFeeMultiplier: 1.5,
        declaredValue: 85000000,
        requiredDocuments: const ['کارت ملی', 'شناسنامه'],
        status: 'active',
        isPelle: true,
        isUrgent: true,
        views: 342,
        favoritesCount: 28,
        reviewCount: 5,
        createdAt: now.subtract(const Duration(hours: 3)),
      ),
      Listing(
        id: 'demo-l2',
        ownerId: 'owner-2',
        ownerName: 'سارا رضایی',
        ownerVerified: true,
        ownerRating: 4.7,
        ownerRatingCount: 8,
        title: 'آپارتمان مبصر ۱۲۰ متری الهیه — اجاره ماهانه',
        description: 'آپارتمان روشن با تراس بزرگ، آسانسور، پارکینگ اختصاصی و دسترسی عالی. مناسب سفر کاری یا اقامت موقت خانواده.',
        categorySlug: 'real-estate',
        brand: '-',
        condition: 'نوساز',
        specs: const {'متراژ': '۱۲۰ متر', 'خواب': '۲ خواب', 'طبقه': 'سوم'},
        priceMonthly: 35000000,
        deposit: 300000000,
        minDays: 30,
        maxDays: 365,
        isLongTerm: true,
        city: 'تهران',
        province: 'تهران',
        neighborhood: 'الهیه',
        lat: 35.7900,
        lng: 51.4250,
        pickupAvailable: true,
        deliveryAvailable: false,
        cancellationPolicy: 'تا ۳ روز قبل رایگان',
        guaranteeType: 'قرارداد رسمی و ودیعه',
        lateFeeMultiplier: 1.0,
        requiredDocuments: const ['کارت ملی', 'سند یا ضامن'],
        status: 'active',
        isLadder: true,
        views: 518,
        favoritesCount: 41,
        reviewCount: 3,
        createdAt: now.subtract(const Duration(hours: 8)),
      ),
      Listing(
        id: 'demo-l3',
        ownerId: demoUserId,
        ownerName: 'امیررضا محمدی',
        ownerVerified: true,
        ownerRating: 4.9,
        ownerRatingCount: 12,
        title: 'دستگاه دریل رون Bosch 800W + جعبه کامل سری‌مته',
        description: 'دریل چکشی قدرتمند مناسب کارهای خانگی و پروژه‌های نصب و تعمیرات. به همراه جعبه فلزی و ۳۰ عدد سری‌مته.',
        categorySlug: 'tools',
        brand: 'Bosch',
        model: 'GSB 13 RE',
        condition: 'سالم و تمیز',
        specs: const {'توان': '۸۰۰ وات', 'سه‌نظام': '۱۳ میلی‌متر', 'وزن': '۱٫۸ کیلوگرم'},
        priceHourly: 15000,
        priceDaily: 120000,
        priceWeekly: 650000,
        deposit: 2000000,
        minDays: 1,
        maxDays: 14,
        city: 'تهران',
        province: 'تهران',
        neighborhood: 'پونک',
        lat: 35.7630,
        lng: 51.3290,
        pickupAvailable: true,
        deliveryAvailable: true,
        deliveryCost: 80000,
        cancellationPolicy: 'تا ۱۲ ساعت قبل رایگان',
        guaranteeType: 'کارت ملی + ودیعه',
        lateFeeMultiplier: 2.0,
        declaredValue: 4500000,
        status: 'active',
        views: 189,
        favoritesCount: 15,
        reviewCount: 2,
        createdAt: now.subtract(const Duration(days: 1)),
      ),
      Listing(
        id: 'demo-l4',
        ownerId: 'owner-3',
        ownerName: 'مهدی کریمی',
        ownerVerified: true,
        ownerRating: 4.6,
        ownerRatingCount: 19,
        title: 'چادر کمپینگ ۴ نفره ضدآب + کیسه خواب دوپوش',
        description: 'ست کامل کمپینگ تمیز و سبک با نصب سریع، مناسب سفرهای شمال و کویر. تحویل در اصفهان.',
        categorySlug: 'sports', // ست کمپینگ در سایت زیرمجموعه‌ی دسته‌ی ورزشی است
        brand: 'Naturehike',
        condition: 'در حد نو',
        specs: const {'ظرفیت': '۴ نفر', 'ضدآب': 'PU3000', 'وزن': '۳٫۲ کیلوگرم'},
        priceHourly: 20000,
        priceDaily: 180000,
        priceWeekly: 950000,
        deposit: 3000000,
        minDays: 1,
        maxDays: 15,
        city: 'اصفهان',
        province: 'اصفهان',
        neighborhood: 'مرداویج',
        lat: 32.6220,
        lng: 51.6680,
        pickupAvailable: true,
        deliveryAvailable: true,
        deliveryCost: 90000,
        cancellationPolicy: 'تا ۲۴ ساعت قبل رایگان',
        guaranteeType: 'ودیعه نقدی',
        lateFeeMultiplier: 1.5,
        status: 'pending_review',
        isLadder: true,
        views: 94,
        favoritesCount: 7,
        reviewCount: 1,
        createdAt: now.subtract(const Duration(days: 2)),
      ),
      Listing(
        id: 'demo-l5',
        ownerId: 'owner-4',
        ownerName: 'نگار حسینی',
        ownerVerified: false,
        ownerRating: 4.4,
        ownerRatingCount: 4,
        title: 'پژو ۲۰۷ اتوماتیک مدل ۱۴۰۲ — بدون راننده',
        description: 'خودروی تمیز و بیمه‌شده با ایمنی کامل، تحویل در مشهد با امکان تحویل فرودگاه.',
        categorySlug: 'vehicles',
        brand: 'ایران خودرو',
        model: '207i اتوماتیک',
        condition: 'سالم',
        specs: const {'دنده': 'اتوماتیک', 'سال ساخت': '۱۴۰۲', 'کیلومتر مجاز': '۲۵۰ کیلومتر/روز'},
        priceDaily: 950000,
        priceWeekly: 5800000,
        deposit: 20000000,
        minDays: 2,
        maxDays: 30,
        city: 'مشهد',
        province: 'خراسان رضوی',
        neighborhood: 'احمدآباد',
        lat: 36.3150,
        lng: 59.1250,
        pickupAvailable: true,
        deliveryAvailable: false,
        cancellationPolicy: 'تا ۴۸ ساعت قبل رایگان',
        guaranteeType: 'چک یا سند + گواهینامه',
        lateFeeMultiplier: 1.5,
        requiredDocuments: const ['گواهینامه معتبر', 'کارت ملی'],
        status: 'active',
        views: 275,
        favoritesCount: 19,
        reviewCount: 4,
        createdAt: now.subtract(const Duration(days: 3)),
      ),
    ]);

    requests.addAll([
      RentalRequest(
        id: 'demo-r1',
        listingId: 'demo-l3',
        listingTitle: 'دستگاه دریل رون Bosch 800W + جعبه کامل سری‌مته',
        renterId: 'renter-9',
        renterName: 'علی احمدی',
        ownerId: demoUserId,
        ownerName: 'امیررضا محمدی',
        startDate: '2026-12-26',
        endDate: '2026-12-29',
        totalPrice: 360000,
        deposit: 2000000,
        status: 'pending',
        createdAt: now.subtract(const Duration(hours: 5)).toIso8601String(),
      ),
      RentalRequest(
        id: 'demo-r2',
        listingId: 'demo-l1',
        listingTitle: 'دوربین بدون‌آینه Sony Alpha A7 III + لنز ۲۴-۷۰',
        renterId: demoUserId,
        renterName: 'امیررضا محمدی',
        ownerId: 'owner-2',
        ownerName: 'سارا رضایی',
        startDate: '2026-12-20',
        endDate: '2026-12-22',
        totalPrice: 1170000,
        deposit: 15000000,
        status: 'active',
        createdAt: now.subtract(const Duration(days: 2)).toIso8601String(),
      ),
      RentalRequest(
        id: 'demo-r3',
        listingId: 'demo-l3',
        listingTitle: 'دستگاه دریل رون Bosch 800W + جعبه کامل سری‌مته',
        renterId: demoUserId,
        renterName: 'امیررضا محمدی',
        ownerId: 'owner-3',
        ownerName: 'مهدی کریمی',
        startDate: '2026-12-10',
        endDate: '2026-12-13',
        totalPrice: 360000,
        deposit: 2000000,
        status: 'completed',
        createdAt: now.subtract(const Duration(days: 10)).toIso8601String(),
      ),
    ]);

    orders.addAll([
      Order(
        id: 'demo-o1',
        orderType: 'listing_fee',
        amount: 50000,
        status: 'pending_payment',
        listingId: 'demo-l3',
        listingTitle: 'دستگاه دریل رون Bosch 800W + جعبه کامل سری‌مته',
        createdAt: now.subtract(const Duration(hours: 4)).toIso8601String(),
      ),
      Order(
        id: 'demo-o2',
        orderType: 'pelle',
        amount: 40000,
        status: 'paid',
        listingId: 'demo-l1',
        listingTitle: 'دوربین بدون‌آینه Sony Alpha A7 III + لنز ۲۴-۷۰',
        trackingRef: '987654321012',
        payerCardLast4: '4321',
        payerName: 'امیررضا محمدی',
        createdAt: now.subtract(const Duration(days: 1)).toIso8601String(),
      ),
    ]);

    const conv1Id = 'demo-c1';
    conversations.addAll([
      Conversation(
        id: conv1Id,
        listingId: 'demo-l1',
        listingTitle: 'دوربین بدون‌آینه Sony Alpha A7 III + لنز ۲۴-۷۰',
        counterpartId: 'owner-2',
        counterpartName: 'سارا رضایی',
        lastMessage: 'سلام، دوربین برای پنجشنبه و جمعه خالی است.',
        lastMessageAt: now.subtract(const Duration(minutes: 25)).toIso8601String(),
        unreadCount: 1,
      ),
    ]);

    messagesByConv[conv1Id] = [
      ChatMessage(
        id: 'm1',
        conversationId: conv1Id,
        senderId: demoUserId,
        senderName: 'امیررضا محمدی',
        text: 'سلام، وقت‌بخیر. برای اجاره دو روزه دوربین هفته آینده امکانش هست؟',
        createdAt: now.subtract(const Duration(hours: 2)).toIso8601String(),
      ),
      ChatMessage(
        id: 'm2',
        conversationId: conv1Id,
        senderId: 'owner-2',
        senderName: 'سارا رضایی',
        text: 'سلام، دوربین برای پنجشنبه و جمعه خالی است.',
        createdAt: now.subtract(const Duration(minutes: 25)).toIso8601String(),
      ),
    ];

    notifications.addAll([
      AppNotification(
        id: 'n1',
        title: 'درخواست اجاره جدید',
        body: 'علی احمدی برای آگهی «دستگاه دریل رون» درخواست اجاره ثبت کرد.',
        read: false,
        createdAt: now.subtract(const Duration(hours: 5)).toIso8601String(),
        type: 'request',
      ),
      AppNotification(
        id: 'n2',
        title: 'تایید آگهی',
        body: 'آگهی دوربین Sony شما تایید و در صفحه‌ی نخست نمایش داده شد.',
        read: true,
        createdAt: now.subtract(const Duration(days: 1)).toIso8601String(),
        type: 'listing',
      ),
    ]);

    reviewsByListing['demo-l1'] = [
      ListingReview(
        id: 'rev1',
        authorName: 'نیما صادقی',
        rating: 5.0,
        comment: 'دوربین بسیار تمیز و سالم بود، برخورد مالک عالی و تحویل سر وقت انجام شد.',
        createdAt: now.subtract(const Duration(days: 4)).toIso8601String(),
      ),
      ListingReview(
        id: 'rev2',
        authorName: 'هدی مرادی',
        rating: 4.5,
        comment: 'کیفیت عالی و توضیحات دقیقاً مطابق آگهی بود.',
        createdAt: now.subtract(const Duration(days: 9)).toIso8601String(),
      ),
    ];

    activePromos.addAll(const [
      <String, dynamic>{'code': 'EJAREH20', 'percent': 20},
      <String, dynamic>{'code': 'NOWRUZ50', 'amount': 25000},
    ]);

    monetizationSettings = const MonetizationSettings(
      fees: {'default': 50000, 'cameras': 60000, 'real-estate': 90000, 'vehicles': 80000},
      ladderPrice: 50000,
      pellePrice: 40000,
      urgentPrice: 30000,
      renewPrice: 20000,
      packageProPrice: 150000,
      packageAgencyPrice: 400000,
      validityDays: 30,
      autoApproveVerified: false,
      reportThreshold: 5,
      bannedKeywords: ['کلاهبرداری', 'مواد', 'سلاح'],
      gatewayMode: 'manual',
      cardNumber: '6037991899123456',
      cardOwner: 'شرکت خدمات آنلاین اجاره',
    );

    reports.addAll(const [
      SafetyReport(id: 'rep1', listingId: 'demo-l5', listingTitle: 'پژو ۲۰۷ اتوماتیک مدل ۱۴۰۲', reason: 'قیمت غیرواقعی', status: 'open', createdAt: '2026-12-24'),
    ]);
  }

  AppUser loginByPhone(String phone) {
    currentUser = regularUser;
    return currentUser!;
  }

  AppUser userFromToken(String? token) {
    currentUser = regularUser;
    return currentUser!;
  }

  MarketplaceData marketplaceData() => MarketplaceData(
        listings: List.unmodifiable(listings),
        owners: const [],
        categories: const [],
      );

  Listing addListingFromPayload(Map<String, dynamic> payload, List<String> imageUrls) {
    final id = _nextId('demo-l');
    final uid = currentUser?.id ?? demoUserId;
    final ownerName = currentUser?.fullName ?? 'کاربر اجاره';
    final ownerVerified = currentUser?.isVerified ?? false;
    final created = DateTime.now();

    final listing = Listing(
      id: id,
      ownerId: uid,
      ownerName: ownerName,
      ownerVerified: ownerVerified,
      ownerRating: currentUser?.rating ?? 5.0,
      ownerRatingCount: currentUser?.ratingCount ?? 1,
      title: (payload['title'] ?? 'آگهی جدید').toString(),
      description: (payload['description'] ?? '').toString(),
      categorySlug: (payload['categoryId'] ?? payload['category'] ?? 'home-appliances').toString(),
      brand: payload['brand']?.toString(),
      model: payload['model']?.toString(),
      condition: payload['condition']?.toString(),
      specs: payload['specs'] is Map
          ? (payload['specs'] as Map).map((k, v) => MapEntry(k.toString(), v.toString()))
          : const {},
      priceHourly: payload['priceHourly'] as int?,
      priceDaily: payload['priceDaily'] as int?,
      priceWeekly: payload['priceWeekly'] as int?,
      priceMonthly: payload['priceMonthly'] as int?,
      priceYearly: payload['priceYearly'] as int?,
      deposit: (payload['deposit'] as int?) ?? 0,
      discountPct: (payload['discountPct'] as int?) ?? 0,
      minDays: (payload['minDays'] as int?) ?? 1,
      maxDays: (payload['maxDays'] as int?) ?? 30,
      isLongTerm: payload['isLongTerm'] == true,
      images: imageUrls,
      city: (payload['city'] ?? 'تهران').toString(),
      province: payload['province']?.toString(),
      neighborhood: payload['neighborhood']?.toString(),
      lat: (payload['latitude'] as num?)?.toDouble(),
      lng: (payload['longitude'] as num?)?.toDouble(),
      pickupAvailable: payload['pickup'] != false,
      deliveryAvailable: payload['delivery'] == true,
      deliveryCost: payload['deliveryCost'] as int?,
      cancellationPolicy: payload['cancellationPolicy']?.toString(),
      guaranteeType: payload['guaranteeType']?.toString(),
      lateFeeMultiplier: (payload['lateFeeMultiplier'] as num?)?.toDouble() ?? 1.0,
      declaredValue: payload['declaredValue'] as int?,
      requiredDocuments: payload['requiredDocuments'] is List
          ? (payload['requiredDocuments'] as List).map((e) => e.toString()).toList()
          : const [],
      status: 'pending_review',
      views: 0,
      favoritesCount: 0,
      reviewCount: 0,
      createdAt: created,
    );

    listings.insert(0, listing);
    final order = Order(
      id: _nextId('demo-o'),
      orderType: 'listing_fee',
      amount: monetizationSettings.feeFor(listing.categorySlug),
      status: 'pending_payment',
      listingId: listing.id,
      listingTitle: listing.title,
      createdAt: created.toIso8601String(),
    );
    orders.insert(0, order);
    return listing;
  }

  Conversation ensureConversation(String listingId) {
    for (final c in conversations) {
      if (c.listingId == listingId) return c;
    }
    Listing? found;
    for (final l in listings) {
      if (l.id == listingId) {
        found = l;
        break;
      }
    }
    final conv = Conversation(
      id: _nextId('demo-c'),
      listingId: listingId,
      listingTitle: found?.title ?? 'آگهی اجاره',
      counterpartId: found?.ownerId ?? 'owner-demo',
      counterpartName: found?.ownerName ?? 'مالک آگهی',
      lastMessage: 'گفتگو آغاز شد.',
      lastMessageAt: DateTime.now().toIso8601String(),
      unreadCount: 0,
    );
    conversations.insert(0, conv);
    messagesByConv[conv.id] = [];
    return conv;
  }

  ChatMessage appendMessage(String conversationId, String text) {
    final msg = ChatMessage(
      id: _nextId('demo-m'),
      conversationId: conversationId,
      senderId: currentUser?.id ?? demoUserId,
      senderName: currentUser?.fullName ?? 'شما',
      text: text,
      createdAt: DateTime.now().toIso8601String(),
    );
    messagesByConv.putIfAbsent(conversationId, () => []).add(msg);
    return msg;
  }

  RentalRequest createRentalRequest({
    required String listingId,
    required String startDate,
    required String endDate,
    int? totalPrice,
    int? deposit,
  }) {
    Listing? found;
    for (final l in listings) {
      if (l.id == listingId) {
        found = l;
        break;
      }
    }
    final req = RentalRequest(
      id: _nextId('demo-r'),
      listingId: listingId,
      listingTitle: found?.title ?? 'آگهی اجاره',
      renterId: currentUser?.id ?? demoUserId,
      renterName: currentUser?.fullName ?? 'کاربر اجاره',
      ownerId: found?.ownerId,
      ownerName: found?.ownerName,
      startDate: startDate,
      endDate: endDate,
      totalPrice: totalPrice,
      deposit: deposit,
      status: 'pending',
      createdAt: DateTime.now().toIso8601String(),
    );
    requests.insert(0, req);
    return req;
  }

  CmsContent cmsContent() => const CmsContent(
        siteSettings: {
          'siteName': 'اجاره',
          'supportPhone': '021-91002000',
          'supportEmail': 'support@ejareh.ir',
          'commissionRenterPct': 0,
        },
        rules: [
          CmsRule(id: 'rule-1', title: 'احراز هویت و KYC', body: 'برای افزایش امنیت معاملات، احراز هویت مالکان با کد ملی و ۴ رقم آخر کارت بانکی انجام می‌شود.'),
          CmsRule(id: 'rule-2', title: 'پروتکل تحویل و بازگشت', body: 'در زمان تحویل و بازگشت کالا، چک‌لیست سلامت و تصاویر ثبت می‌شود تا حقوق دو طرف حفظ شود.'),
        ],
        guides: [
          CmsGuide(id: 'g1', title: 'چطور آگهی مطمئن پیدا کنم؟', summary: 'همیشه مالک احرازشده انتخاب کنید و قبل از تحویل، کالا را بررسی کنید.'),
          CmsGuide(id: 'g2', title: 'ودیعه و امنیت پرداخت', summary: 'مبلغ ودیعه را فقط پس از تحویل و کنترل کالا پرداخت کنید.'),
          CmsGuide(id: 'g3', title: 'لغو رزرو چه قوانین دارد؟', summary: 'سیاست لغو هر آگهی توسط مالک تعیین می‌شود؛ قبل از رزرو بخوانید.'),
        ],
      );
}
