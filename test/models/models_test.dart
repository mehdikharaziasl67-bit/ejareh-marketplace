import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/models/json_helpers.dart';
import 'package:ejareh_marketplace/models/listing.dart';
import 'package:ejareh_marketplace/models/marketplace.dart';
import 'package:ejareh_marketplace/models/request.dart';
import 'package:ejareh_marketplace/models/user.dart';
import 'package:ejareh_marketplace/models/app_settings.dart';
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
}
