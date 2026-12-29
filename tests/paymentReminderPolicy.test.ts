import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYMENT_NOTIFICATION_TYPE,
  PAYMENT_REMINDER_INTERVAL_MS,
  PAYMENT_REMINDER_MAX_COUNT,
  buildOrderPaymentReminder,
  extractOrderCodeFromNotification,
  extractOrderCodeFromReminderDescription,
  getPayableOrderLabel,
  isPaymentActionNotification,
  shouldSendPaymentReminder,
} from '../src/lib/paymentReminderPolicy.ts';

const HOUR = 60 * 60_000;
const NOW = 1_800_000_000_000;

describe('getPayableOrderLabel', () => {
  test('labels every payable order type in Persian', () => {
    assert.equal(getPayableOrderLabel('listing_fee'), 'هزینه ثبت آگهی');
    assert.equal(getPayableOrderLabel('renew'), 'هزینه تمدید آگهی');
    assert.equal(getPayableOrderLabel('ladder'), 'هزینه ارتقای نردبانی آگهی');
    assert.equal(getPayableOrderLabel('pelle'), 'هزینه پله آگهی');
    assert.equal(getPayableOrderLabel('urgent'), 'هزینه آگهی فوری');
    assert.equal(getPayableOrderLabel('package_pro'), 'بسته پرو');
    assert.equal(getPayableOrderLabel('package_agency'), 'بسته آژانس');
    assert.equal(getPayableOrderLabel('rental_commission'), 'کارمزد تأیید اجاره');
  });

  test('falls back to generic label for unknown types', () => {
    assert.equal(getPayableOrderLabel('something_else'), 'سفارش');
  });
});

describe('buildOrderPaymentReminder', () => {
  test('listing fee reminder names the listing and embeds the order code marker', () => {
    const msg = buildOrderPaymentReminder({
      orderCode: 'EJ-AB12CD',
      orderType: 'listing_fee',
      amount: 150_000,
      listingTitle: 'ویلای شمال',
    });
    assert.match(msg.title, /پرداخت هزینه ثبت آگهی «ویلای شمال» باقی مانده است/);
    assert.match(msg.description, /کد سفارش: EJ-AB12CD$/);
    assert.match(msg.description, /مالی و ارتقا/);
    assert.match(msg.description, /منتشر یا اعمال نمی‌شود/);
  });

  test('renew reminder names the listing as renewal fee', () => {
    const msg = buildOrderPaymentReminder({
      orderCode: 'EJ-ZZ99',
      orderType: 'renew',
      amount: 80_000,
      listingTitle: 'آپارتمان وسط شهر',
    });
    assert.match(msg.title, /پرداخت هزینه تمدید آگهی «آپارتمان وسط شهر» باقی مانده است/);
    assert.match(msg.description, /کد سفارش: EJ-ZZ99$/);
  });

  test('promotion without listing falls back to label + code title', () => {
    const msg = buildOrderPaymentReminder({
      orderCode: 'EJ-PR01',
      orderType: 'ladder',
      amount: 50_000,
    });
    assert.equal(msg.title, 'پرداخت هزینه ارتقای نردبانی آگهی (EJ-PR01) باقی مانده است');
  });

  test('amount is formatted with fa-IR separators and clamped at zero', () => {
    const msg = buildOrderPaymentReminder({
      orderCode: 'EJ-AMT1',
      orderType: 'pelle',
      amount: 1_234_500,
    });
    assert.match(msg.description, /۱٬۲۳۴٬۵۰۰ تومان/);
    const negative = buildOrderPaymentReminder({
      orderCode: 'EJ-AMT2',
      orderType: 'pelle',
      amount: -5,
    });
    assert.match(negative.description, /۰ تومان/);
  });

  test('notification type constant is payment', () => {
    assert.equal(PAYMENT_NOTIFICATION_TYPE, 'payment');
  });
});

describe('extractOrderCodeFromReminderDescription', () => {
  test('round-trips the order code built into a reminder', () => {
    const msg = buildOrderPaymentReminder({
      orderCode: 'EJ-RT42',
      orderType: 'listing_fee',
      amount: 10_000,
      listingTitle: 'خانه',
    });
    assert.equal(extractOrderCodeFromReminderDescription(msg.description), 'EJ-RT42');
  });

  test('returns null for non-reminder text and empty input', () => {
    assert.equal(extractOrderCodeFromReminderDescription('یک اعلان معمولی'), null);
    assert.equal(extractOrderCodeFromReminderDescription(''), null);
    assert.equal(extractOrderCodeFromReminderDescription(null), null);
    assert.equal(extractOrderCodeFromReminderDescription(undefined), null);
  });

  test('extractOrderCodeFromNotification matches marker or INV code in title/description', () => {
    assert.equal(
      extractOrderCodeFromNotification(
        'پرداخت هزینه ثبت آگهی باقی مانده است',
        'کد سفارش: INV-89366-3823',
      ),
      'INV-89366-3823',
    );
    assert.equal(
      extractOrderCodeFromNotification('سفارش مالی INV-12345-6789 ثبت شد', 'در انتظار تسویه'),
      'INV-12345-6789',
    );
    assert.equal(extractOrderCodeFromNotification('خوش آمدید', 'اعلان معمولی'), null);
    // Current digits-only format (10 digits), as shown in payment reminders.
    assert.equal(
      extractOrderCodeFromNotification('پرداخت سفارش (INV-4829105736) باقی مانده است', ''),
      'INV-4829105736',
    );
    // Legacy hex codes still stored on older notifications remain extractable.
    assert.equal(
      extractOrderCodeFromNotification(
        'پرداخت سفارش (INV-6F91BC8F7D16) باقی مانده است',
        'برای تکمیل سفارش پرداخت کنید.',
      ),
      'INV-6F91BC8F7D16',
    );
    // Too-short codes are ignored.
    assert.equal(extractOrderCodeFromNotification('رسید کارت‌به‌کارت INV-123 ثبت شد', ''), null);
  });
});

describe('isPaymentActionNotification', () => {
  test('matches explicit payment notifications and legacy unpaid system notifications', () => {
    assert.equal(isPaymentActionNotification({ type: 'payment', title: 'سفارش' }), true);
    assert.equal(
      isPaymentActionNotification({
        type: 'system',
        title: 'آگهی «دریل» در انتظار پرداخت هزینه ثبت',
        description: 'هزینه ثبت را تسویه کنید.',
      }),
      true,
    );
    assert.equal(
      isPaymentActionNotification({
        type: 'system',
        title: 'پرداخت هزینه ثبت آگهی «طظظظظ» باقی مانده است',
        description: 'کد سفارش: INV-89366-3823',
      }),
      true,
    );
  });

  test('excludes already settled, approved, published, or free notifications', () => {
    assert.equal(
      isPaymentActionNotification({
        type: 'system',
        title: 'پرداخت آگهی «دریل» تأیید و منتشر شد',
        description: 'آگهی شما منتشر شد.',
      }),
      false,
    );
    assert.equal(
      isPaymentActionNotification({
        type: 'system',
        title: 'رسید کارت‌به‌کارت INV-123 ثبت شد',
        description: 'پس از تطبیق با گردش حساب فعال می‌شود.',
      }),
      false,
    );
    assert.equal(
      isPaymentActionNotification({
        type: 'system',
        title: 'پله رایگان آگهی «دریل» فعال شد',
        description: 'آگهی شما فعال شد.',
      }),
      false,
    );
  });
});

describe('shouldSendPaymentReminder', () => {
  test('first reminder is due when nothing was ever sent', () => {
    assert.equal(shouldSendPaymentReminder({ now: NOW, lastSentAt: null, sentCount: 0 }), true);
  });

  test('no reminder within the 24h interval', () => {
    assert.equal(
      shouldSendPaymentReminder({ now: NOW, lastSentAt: NOW - 1 * HOUR, sentCount: 1 }),
      false,
    );
    assert.equal(
      shouldSendPaymentReminder({
        now: NOW,
        lastSentAt: NOW - PAYMENT_REMINDER_INTERVAL_MS + 1,
        sentCount: 1,
      }),
      false,
    );
  });

  test('reminder due exactly at and after the interval', () => {
    assert.equal(
      shouldSendPaymentReminder({
        now: NOW,
        lastSentAt: NOW - PAYMENT_REMINDER_INTERVAL_MS,
        sentCount: 1,
      }),
      true,
    );
    assert.equal(
      shouldSendPaymentReminder({ now: NOW, lastSentAt: NOW - 72 * HOUR, sentCount: 3 }),
      true,
    );
  });

  test('stops after the max reminder count', () => {
    assert.equal(
      shouldSendPaymentReminder({
        now: NOW,
        lastSentAt: NOW - 72 * HOUR,
        sentCount: PAYMENT_REMINDER_MAX_COUNT,
      }),
      false,
    );
    assert.equal(
      shouldSendPaymentReminder({
        now: NOW,
        lastSentAt: null,
        sentCount: PAYMENT_REMINDER_MAX_COUNT + 2,
      }),
      false,
    );
  });
});
