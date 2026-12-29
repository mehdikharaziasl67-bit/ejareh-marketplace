import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/models/json_helpers.dart';
import 'package:ejareh_marketplace/models/listing.dart';
import 'package:ejareh_marketplace/models/marketplace.dart';
import 'package:ejareh_marketplace/models/request.dart';
import 'package:ejareh_marketplace/models/user.dart';
import 'package:ejareh_marketplace/models/app_settings.dart';
import 'package:ejareh_marketplace/models/listing_stats.dart';
import 'package:ejareh_marketplace/models/user_session.dart';
import 'package:ejareh_marketplace/models/chat.dart';
import 'package:ejareh_marketplace/core/categories.dart';

void main() {
  group('json_helpers', () {
    test('اعداد فارسی/لاتین/غلط', () {
      expect(asInt('۱۲۳'), 123);
      expect(asInt('1,250,000'), 1250000);
      expect(asInt('abc'), isNull);
      expect(asInt(42), 42);
      expect(asDouble('3.5'), 3.5);
      expect(asDouble(2), 2.0);
      expect(asBool('true'), isTrue);
      expect(asBool(1), isTrue);
    });

    test('asMap / asList / asStringList', () {
      expect(asMap({'a': 1})['a'], 1);
      expect(asMap(null), isEmpty);
      expect(asList([1, 2]).length, 2);
      expect(asList('x'), isEmpty);
      expect(asStringList('x'), ['x']);
      expect(asStringList(['x', 1]), ['x', '1']);
    });
  });

  group('Listing.fromJson', () {
    test('فیلدهای snake_case و camelCase هر دو خوانده می‌شوند', () {
      final l = Listing.fromJson({
        'id': 'L1',
        'title': 'دریل ۸۰۰ وات',
        'category': 'tools',
        'price_daily': 150000,
        'price_monthly': '۴۵۰۰۰۰۰',
        'city': 'تهران',
        'status': 'active',
        'images': ['https://example.com/a.jpg'],
        'ownerName': 'علی',
      });
      expect(l.id, 'L1');
      expect(l.priceDaily, 150000);
      expect(l.priceMonthly, 4500000);
      expect(l.city, 'تهران');
      expect(l.images, hasLength(1));
      expect(l.ownerName, 'علی');
    });

    test('فیلدهای مفقود با پیش‌فرض امن خوانده می‌شوند', () {
      final l = Listing.fromJson({'title': 'بدون شناسه'});
      expect(l.title, 'بدون شناسه');
      expect(l.status, 'active');
      expect(l.minDays, 1);
      expect(l.requiredDocuments, isEmpty);
    });
  });

  group('RentalRequest.fromJson و برچسب وضعیت', () {
    test('پارس فیلدهای ترکیبی', () {
      final r = RentalRequest.fromJson({
        'id': 'R9',
        'listing_id': 'L1',
        'start_date': '2026-12-25',
        'total_price': '۲۵۰۰۰۰۰',
        'deposit': 500000,
        'status': 'approved',
      });
      expect(r.listingId, 'L1');
      expect(r.totalPrice, 2500000);
      expect(r.status, 'approved');
    });

    test('برچسب فارسی وضعیت‌ها', () {
      expect(rentalRequestStatusLabel('pending'), 'در انتظار تایید');
      expect(rentalRequestStatusLabel('active'), 'در حال اجاره');
      expect(rentalRequestStatusLabel('completed'), 'پایان‌یافته');
      expect(rentalRequestStatusLabel('؟؟؟'), '؟؟؟');
    });
  });

  group('Order و برچسب وضعیت سفارش', () {
    test('پارس فاکتور با کد رهگیری', () {
      final o = Order.fromJson({
        'id': 'O7',
        'orderType': 'pelle',
        'amount': 40000,
        'status': 'pending_payment',
        'tracking_ref': '987654321',
        'payer_card_last4': '1234',
        'payer_name': 'زهرا محمدی',
      });
      expect(o.orderType, 'pelle');
      expect(o.isPendingPayment, isTrue);
      expect(o.trackingRef, '987654321');
      expect(o.payerCardLast4, '1234');
      expect(orderStatusLabel(o.status), 'در انتظار پرداخت');
    });
  });

  group('AppUser / KYC', () {
    test('پارس کاربر با KYC شیء و رشته', () {
      final a = AppUser.fromJson({'id': 'U1', 'phone': '09120000000', 'kyc': {'status': 'verified'}});
      expect(a.kycStatus, 'verified');
      expect(a.phone, '09120000000');
      final b = AppUser.fromJson({'id': 'U2', 'phone': '09120000001', 'kycStatus': 'pending'});
      expect(b.kycStatus, 'pending');
      final c = AppUser.fromJson({'id': 'U3', 'phone': '09120000002'});
      expect(c.kycStatus, 'none');
      expect(c.monetizationPlan, isNull);
    });
  });

  group('MarketplaceData / CmsContent', () {
    test('پارس پاسخ بازار', () {
      final data = MarketplaceData.fromJson({
        'listings': [
          {'id': 'L1', 'title': 'آگهی یک', 'category': 'tools'},
          {'id': 'L2', 'title': 'آگهی دو', 'category': 'cameras'},
        ],
      });
      expect(data.listings, hasLength(2));
      expect(data.listings.first.id, 'L1');
    });

    test('پارس محتوای راهنما و قوانین CMS', () {
      final cms = CmsContent.fromJson({
        'siteSettings': {'siteName': 'اجاره'},
        'rules': [
          {'id': 'r1', 'title': 'قانون اول', 'body': 'متن قانون', 'active': true},
        ],
        'guides': [
          {'id': 'g1', 'title': 'راهنمای اجاره', 'summary': 'خلاصه راهنما'},
        ],
      });
      expect(cms.siteSettings['siteName'], 'اجاره');
      expect(cms.rules, hasLength(1));
      expect(cms.guides.first.title, 'راهنمای اجاره');
    });
  });

  group('MonetizationSettings', () {
    test('feeFor دسته و پیش‌فرض را برمی‌گرداند', () {
      final s = MonetizationSettings.fromJson({
        'fees': {'tools': 40000, 'default': 60000},
        'ladderPrice': 70000,
        'gatewayMode': 'zarinpal',
        'cardNumber': '6037991122334455',
        'cardOwner': 'خانم محمدی',
      });
      expect(s.feeFor('tools'), 40000);
      expect(s.feeFor('vehicles'), 60000);
      expect(s.ladderPrice, 70000);
      expect(s.gatewayMode, 'zarinpal');
      expect(s.cardNumber, '6037991122334455');
    });

    test('فیلدهای جدید قرارداد: نبودن فیلد کرش نمی‌کند و پیش‌فرض سرور اعمال می‌شود', () {
      final s = MonetizationSettings.fromJson({});
      expect(s.renterCommissionPercent, 0);
      expect(s.proCommissionPercent, isNull);
      expect(s.agencyCommissionPercent, isNull);
      // null یعنی همان درصد استاندارد
      expect(s.effectiveProCommissionPercent, s.rentalCommissionPercent);
      expect(s.effectiveAgencyCommissionPercent, s.rentalCommissionPercent);
      expect(s.proPackageListings, 10);
      expect(s.agencyPackageListings, 35);
    });

    test('فیلدهای جدید قرارداد: مقادیر سرور خوانده می‌شوند', () {
      final s = MonetizationSettings.fromJson({
        'shortStayListingFee': 30000,
        'longTermListingFee': 50000,
        'rentalCommissionPercent': 5,
        'renterCommissionPercent': 0,
        'proCommissionPercent': 3.5,
        'agencyCommissionPercent': null,
        'proPackageListings': 12,
        'agencyPackageListings': 40,
      });
      expect(s.shortStayListingFee, 30000);
      expect(s.longTermListingFee, 50000);
      expect(s.rentalCommissionPercent, 5);
      expect(s.effectiveProCommissionPercent, 3.5);
      expect(s.effectiveAgencyCommissionPercent, 5);
      expect(s.proPackageListings, 12);
      expect(s.agencyPackageListings, 40);
    });
  });

  group('صورت‌حساب شفاف درخواست و کیف پول', () {
    test('فیلدهای کارمزد مالک و سهم اجاره‌گیرنده از /api/me خوانده می‌شوند', () {
      final r = RentalRequest.fromJson({
        'id': 'R1',
        'listingId': 'L1',
        'status': 'approved',
        'rentalFee': 2000000,
        'appliedCommissionPercent': 5,
        'commissionAmount': 100000,
        'commissionStatus': 'paid',
        'renterCommissionPercent': 0,
        'renterCommissionAmount': 0,
        'monthlyApprovedCount': 6,
        'freeMonthlyApprovedLimit': 5,
      });
      expect(r.rentalFee, 2000000);
      expect(r.appliedCommissionPercent, 5);
      expect(r.commissionPercent, 5);
      expect(r.commissionAmount, 100000);
      expect(r.commissionStatus, 'paid');
      expect(r.renterCommissionPercent, 0);
      expect(r.renterCommissionAmount, 0);
      expect(r.monthlyApprovedCount, 6);
      expect(r.freeMonthlyApprovedLimit, 5);
      expect(commissionStatusLabel('pending_payment'), 'در انتظار پرداخت');
    });

    test('نبودن فیلدهای جدید کرش نمی‌کند', () {
      final r = RentalRequest.fromJson({'id': 'R2', 'listingId': 'L1'});
      expect(r.appliedCommissionPercent, isNull);
      expect(r.renterCommissionPercent, isNull);
      expect(r.renterCommissionAmount, isNull);
      expect(r.commissionAmount, 0);
    });

    test('موجودی کیف پول از billing (و شکل توکار wallet هم پشتیبانی می‌شود)', () {
      expect(BillingOverview.fromJson({'walletBalance': 75000}).walletBalance, 75000);
      expect(BillingOverview.fromJson({'wallet': {'balance': 25000}}).walletBalance, 25000);
      expect(BillingOverview.fromJson({}).walletBalance, 0);
    });

    test('عنوان بسته‌ها پویا از settings است، نه ثابت', () {
      expect(orderTypeTitle('package_pro', proPackageListings: 12), contains('۱۲'));
      expect(orderTypeTitle('package_agency', agencyPackageListings: 40), contains('۴۰'));
      expect(orderTypeTitle('package_pro'), 'بسته حرفه‌ای');
      expect(orderTypeTitle('listing_fee'), 'هزینه ثبت آگهی');
    });
  });
  group('آمار آگهی مالک (listing-stats)', () {
    test('پارس کامل پاسخ سرور', () {
      final item = MyListingStatsItem.fromJson({
        'id': '42',
        'title': 'ویلای شمال',
        'status': 'active',
        'image': 'https://example.com/a.jpg',
        'viewsTotal': 137,
        'viewsLast7Days': 21,
        'dailySeries': [
          {'date': '2026-12-22', 'count': 3},
          {'date': '2026-12-23', 'count': 0},
        ],
        'requestsCount': 5,
        'favoritesCount': 9,
        'avgRating': 4.5,
        'reviewCount': 3,
        'conversionRate': 18.8,
        'expiresAt': '2027-01-01T00:00:00Z',
      });
      expect(item.id, '42');
      expect(item.title, 'ویلای شمال');
      expect(item.viewsTotal, 137);
      expect(item.viewsLast7Days, 21);
      expect(item.dailySeries.length, 2);
      expect(item.dailySeries[0].count, 3);
      expect(item.dailySeries[1].date, '2026-12-23');
      expect(item.requestsCount, 5);
      expect(item.favoritesCount, 9);
      expect(item.avgRating, 4.5);
      expect(item.reviewCount, 3);
      expect(item.conversionRate, 18.8);
      expect(item.expiresAt, startsWith('2027-01-01'));
    });

    test('نبودن فیلدها کرش نمی‌کند و پیش‌فرض امن می‌دهد', () {
      final item = MyListingStatsItem.fromJson({'id': 7});
      expect(item.id, '7');
      expect(item.title, '');
      expect(item.viewsTotal, 0);
      expect(item.dailySeries, isEmpty);
      expect(item.image, isNull);
      expect(item.conversionRate, 0);
    });
  });

  group('ladderedAt آگهی (نشان نردبان ۲۴ ساعته)', () {
    test('زمان نردبان از سرور خوانده می‌شود', () {
      final l = Listing.fromJson({
        'id': 1,
        'title': 'تست',
        'category': 'villa',
        'isLadder': true,
        'ladderedAt': '2026-12-27T10:00:00Z',
      });
      expect(l.ladderedAt, DateTime.utc(2026, 12, 27, 10));
      expect(l.isLadder, isTrue);
    });

    test('نبودن ladderedAt = null (نشان نردبان نمایش داده نمی‌شود)', () {
      final l = Listing.fromJson({'id': 2, 'title': 'تست', 'category': 'villa'});
      expect(l.ladderedAt, isNull);
    });
  });

  group('روند درآمد و نشست‌ها (همگام‌سازی وب جدید)', () {
    test('پارس income از پاسخ listing-stats', () {
      final payload = MyListingStatsPayload.fromJson({
        'listings': [
          {'id': 1, 'title': 'ویلا'},
        ],
        'income': {
          'series': [
            {'key': '1404-09', 'label': 'آذر', 'amount': 2500000, 'requests': 2},
            {'key': '1404-10', 'label': 'دی', 'amount': 0, 'requests': 0},
          ],
          'totalAllTime': 2500000,
          'thisMonthAmount': 0,
          'previousMonthAmount': 2500000,
          'growthPercent': null,
          'months': 12,
        },
      });
      expect(payload.listings.length, 1);
      expect(payload.income, isNotNull);
      expect(payload.income!.series[0].amount, 2500000);
      expect(payload.income!.series[0].key, '1404-09');
      expect(payload.income!.growthPercent, isNull);
      expect(payload.income!.totalAllTime, 2500000);
    });

    test('نبودن income در پاسخ سرور قدیمی کرش نمی‌کند', () {
      final payload = MyListingStatsPayload.fromJson({'listings': []});
      expect(payload.listings, isEmpty);
      expect(payload.income, isNull);
    });

    test('پارس نشست فعال کاربر', () {
      final s1 = UserSessionItem.fromJson({
        'id': '12',
        'ipAddress': '1.2.3.4',
        'deviceLabel': 'موبایل اندروید',
        'createdAt': '2026-12-01T00:00:00Z',
        'lastSeenAt': '2026-12-29T10:00:00Z',
        'isCurrent': true,
      });
      expect(s1.id, '12');
      expect(s1.deviceLabel, 'موبایل اندروید');
      expect(s1.isCurrent, isTrue);
      final s2 = UserSessionItem.fromJson({'id': 9});
      expect(s2.id, '9');
      expect(s2.isCurrent, isFalse);
      expect(s2.ipAddress, isNull);
    });

    test('استخراج کد سفارش جدید INV-ده‌رقمی و فرمت قدیمی خط‌تیره‌دار', () {
      final modern = AppNotification(
        id: '1',
        title: 'فاکتور INV-1234567890 در انتظار پرداخت است',
        body: '',
      );
      expect(modern.orderCode, 'INV-1234567890');
      final legacy = AppNotification(
        id: '2',
        title: '',
        body: 'کد سفارش INV-12-3456',
      );
      expect(legacy.orderCode, 'INV-12-3456');
    });
  });

}
