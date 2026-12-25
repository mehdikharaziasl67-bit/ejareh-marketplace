import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/models/json_helpers.dart';
import 'package:ejareh_marketplace/models/listing.dart';
import 'package:ejareh_marketplace/models/marketplace.dart';
import 'package:ejareh_marketplace/models/request.dart';
import 'package:ejareh_marketplace/models/user.dart';
import 'package:ejareh_marketplace/models/admin.dart';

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
      expect(c.isAdmin, isFalse);
    });
  });

  group('MarketplaceData / AdminOverview', () {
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

    test('پارس نمای کلی ادمین با ساختار آیتمی', () {
      final o = AdminOverview.fromJson({
        'listings': {'total': 120, 'pending': 5, 'active': 90},
        'users': {'total': 800, 'kycPending': 3, 'blacklisted': 2},
        'orders': {'pending': 4, 'paid': 50, 'rejected': 1},
        'requests': {'total': 300, 'active': 25},
        'reports': {'open': 2},
        'revenue': {'total': 12500000},
        'readiness': {'sms': true, 'zarinpal': false, 'zibal': true},
      });
      expect(o.totalListings, 120);
      expect(o.pendingListings, 5);
      expect(o.kycPending, 3);
      expect(o.revenueToman, 12500000);
      expect(o.gatewayReady['sms'], isTrue);
      expect(o.gatewayReady['zibal'], isTrue);
      expect(o.gatewayReady['zarinpal'], isFalse);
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
  });
}
