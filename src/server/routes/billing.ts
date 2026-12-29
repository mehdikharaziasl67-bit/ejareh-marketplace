import type { Express } from 'express';
import { z } from 'zod';
import { getOrCreateUser } from '../../db/repository.ts';
import {
  resolveDiscountPreviewOrderType,
  validateAndComputeDiscount,
} from '../../db/promoAndSmsRepo.ts';
import {
  WalletInsufficientBalanceError,
  WalletOrderNotPayableError,
  attachGatewayAuthority,
  createPromotionOrPackageOrder,
  createWalletTopupOrder,
  getMonetizationSettingsRow,
  getOrderByIdForUser,
  getOrderForGatewayCallback,
  getUserOrdersAndListings,
  markGatewayOrderFailed,
  payOrderFromWallet,
  settleGatewayOrderAtomically,
  submitOrderTrackingRef,
} from '../../db/trustAndRevenueRepo.ts';
import { WALLET_TOPUP_MAX, WALLET_TOPUP_MIN } from '../../lib/billingPolicy.ts';
import {
  getConfiguredGateways,
  initiateGatewayPayment,
  verifyGatewayPayment,
  type PaymentGatewayProvider,
} from '../../lib/paymentGateways.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';
import { getPublicBaseUrl } from '../../lib/publicUrl.ts';
import { createDbRateLimiter } from '../rateLimit.ts';

/**
 * Billing: user billing overview, coupon validation, promotion/package
 * orders, card-to-card tracking submission and online gateway initiate /
 * callback flows. Extracted from server.ts during the monolith split.
 */
export function registerBillingRoutes(app: Express): void {
  const trackingSubmitLimiter = createDbRateLimiter(
    'tracking-submit',
    8,
    15 * 60_000,
    'تعداد تلاش ثبت کد پیگیری کارت‌به‌کارت در ۱۵ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );
  const paymentInitLimiter = createDbRateLimiter(
    'payment-init',
    15,
    10 * 60_000,
    'تعداد درخواست اتصال به درگاه زیاد است؛ لطفاً کمی صبر کنید.'
  );
  const walletLimiter = createDbRateLimiter(
    'wallet-actions',
    20,
    10 * 60_000,
    'تعداد درخواست‌های کیف پول در ۱۰ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );
  // Coupon validation must be throttled: without a limit it is an oracle
  // for brute-forcing valid discount codes.
  const couponValidateLimiter = createDbRateLimiter(
    'coupon-validate',
    10,
    10 * 60_000,
    'تعداد تلاش برای بررسی کد تخفیف در ۱۰ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );
  // The gateway callback is unauthenticated by necessity (it is a browser
  // redirect back from the bank page); throttle it so forged callbacks
  // cannot be spammed against the verify endpoint / database.
  const paymentCallbackLimiter = createDbRateLimiter(
    'payment-callback',
    60,
    10 * 60_000,
    'تعداد تلاش بازگشت از درگاه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );

  // User Billing, Promotions (Ladder / Urgent / Renew) & Agency Packages (Gateway-Ready)
  app.get('/api/me/billing', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const data = await getUserOrdersAndListings(user.id);
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت سوابق مالی') });
    }
  });

  // Prepaid wallet: top-up orders (settled via online gateway or approved
  // card-to-card transfer) and paying existing invoices (listing fee,
  // renewal, promotions) from the wallet balance.
  app.post('/api/me/wallet/topup', walletLimiter, requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      amount: z.coerce.number().int().min(WALLET_TOPUP_MIN).max(WALLET_TOPUP_MAX),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: `مبلغ شارژ کیف پول نامعتبر است. حداقل ${WALLET_TOPUP_MIN.toLocaleString('fa-IR')} تومان و حداکثر ${WALLET_TOPUP_MAX.toLocaleString('fa-IR')} تومان می‌توانید شارژ کنید.`,
      });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const order = await createWalletTopupOrder(user.id, parsed.data.amount);
      res.status(201).json({ order });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_AMOUNT') {
        res.status(400).json({ error: 'مبلغ شارژ کیف پول نامعتبر است.' });
        return;
      }
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({
          error: 'حساب کاربری شما غیرفعال شده است و امکان شارژ کیف پول ندارید. برای پیگیری با مدیریت تماس بگیرید.',
        });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت سفارش شارژ کیف پول') });
    }
  });

  app.post('/api/me/wallet/pay', walletLimiter, requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({ orderId: z.coerce.number().int().positive() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شناسه سفارش نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const result = await payOrderFromWallet(user.id, parsed.data.orderId);
      if (!result) {
        res.status(404).json({ error: 'سفارش یافت نشد یا متعلق به شما نیست.' });
        return;
      }
      res.json(result);
    } catch (error) {
      if (error instanceof WalletInsufficientBalanceError) {
        res.status(402).json({
          error: `موجودی کیف پول شما کافی نیست. مبلغ سفارش: ${error.requiredAmount.toLocaleString('fa-IR')} تومان، موجودی فعلی: ${error.currentBalance.toLocaleString('fa-IR')} تومان. ابتدا کیف پول را شارژ کنید.`,
        });
        return;
      }
      if (error instanceof WalletOrderNotPayableError) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در پرداخت از کیف پول') });
    }
  });

  app.post('/api/billing/validate-coupon', couponValidateLimiter, requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(3).max(32),
      orderType: z
        .enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency'])
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'کد تخفیف یا نوع سفارش نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const effectiveOrderType =
        parsed.data.orderType ?? (await resolveDiscountPreviewOrderType(parsed.data.code)) ?? 'pelle';
      const s = await getMonetizationSettingsRow();
      const baseAmount =
        effectiveOrderType === 'ladder'
          ? Number(s.ladderFee)
          : effectiveOrderType === 'pelle'
          ? Number(s.pelleFee)
          : effectiveOrderType === 'urgent'
          ? Number(s.urgentFee)
          : effectiveOrderType === 'renew'
          ? Number(s.renewFee)
          : effectiveOrderType === 'package_pro'
          ? Number(s.proPackagePrice)
          : effectiveOrderType === 'package_agency'
          ? Number(s.agencyPackagePrice)
          : Number(s.itemListingFee);
      const result = await validateAndComputeDiscount(
        user.id,
        parsed.data.code,
        effectiveOrderType,
        baseAmount
      );
      if (!result.valid) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({
        valid: true,
        code: result.code,
        title: result.title,
        orderType: effectiveOrderType,
        baseAmount,
        discountAmount: result.discountAmount,
        finalAmount: result.finalAmount,
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بررسی کد تخفیف') });
    }
  });

  app.post('/api/orders', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      orderType: z.enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
      listingId: z.coerce.number().int().positive().optional(),
      // No trackingRef at creation: card-to-card evidence is only accepted
      // through POST /api/orders/:id/tracking (full validation + receipt).
      couponCode: z.string().trim().max(32).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات سفارش ارتقا یا بسته نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const order = await createPromotionOrPackageOrder(user.id, parsed.data);
      const autoApplied = order.status === 'paid' || order.status === 'waived';
      res.status(201).json({ order, autoApplied });
    } catch (error) {
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({
          error: 'حساب کاربری شما غیرفعال شده است و امکان ثبت سفارش جدید ندارید. برای پیگیری با مدیریت تماس بگیرید.',
        });
        return;
      }
      if (error instanceof Error && error.message === 'PROMOTION_REQUIRES_ACTIVE_LISTING') {
        res.status(400).json({
          error: 'پله، فوری و نردبان فقط برای آگهی‌های فعال و تا پایان اعتبار ماه جاری یا دوره تمدید جدید قابل فعال‌سازی هستند.',
        });
        return;
      }
      if (error instanceof Error && error.message === 'LISTING_NOT_FOUND') {
        res.status(404).json({ error: 'آگهی یافت نشد یا متعلق به شما نیست.' });
        return;
      }
      if (error instanceof Error && error.message === 'RENEW_REQUIRES_SETTLED_LISTING') {
        res.status(400).json({
          error: 'تمدید فقط برای آگهی‌هایی امکان‌پذیر است که هزینه انتشار آن‌ها تسویه شده و در وضعیت فعال، منقضی یا متوقف‌شده باشند.',
        });
        return;
      }
      if (error instanceof Error && error.message.startsWith('COUPON:')) {
        res.status(400).json({ error: error.message.slice('COUPON:'.length) });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت سفارش') });
    }
  });

  app.post('/api/orders/:id/tracking', trackingSubmitLimiter, requireAuth, async (req: AuthRequest, res) => {
    const orderId = Number(req.params.id);
    const schema = z.object({
      trackingRef: z.string().trim().min(6, 'کد پیگیری بانکی باید حداقل ۶ رقم باشد.').max(40),
      payerCardLast4: z.string().trim().min(4, '۴ رقم آخر کارت مبدأ الزامی است.').max(10),
      payerName: z.string().trim().min(3, 'نام صاحب کارت واریزکننده الزامی است.').max(80),
      receiptImageUrl: z.string().max(600_000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(orderId) || orderId <= 0 || !parsed.success) {
      const firstIssue = parsed.success ? null : parsed.error.issues[0]?.message;
      res.status(400).json({
        error: firstIssue || 'مشخصات واریز کارت‌به‌کارت (کد پیگیری ۶ تا ۲۴ رقمی، ۴ رقم آخر کارت و نام صاحب کارت) را کامل وارد کنید.',
      });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await submitOrderTrackingRef(orderId, user.id, {
        trackingRef: parsed.data.trackingRef,
        payerCardLast4: parsed.data.payerCardLast4,
        payerName: parsed.data.payerName,
        receiptImageUrl: parsed.data.receiptImageUrl ?? null,
      });
      if (!updated) {
        res.status(404).json({ error: 'سفارش یافت نشد.' });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (error) {
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({
          error: 'حساب کاربری شما غیرفعال شده است و امکان ثبت فیش ندارید. برای پیگیری با مدیریت تماس بگیرید.',
        });
        return;
      }
      if (error instanceof Error && error.message === 'ALREADY_SETTLED') {
        res.status(400).json({ error: 'این سفارش قبلاً تسویه یا تأیید شده است.' });
        return;
      }
      if (error instanceof Error && error.message === 'DUPLICATE_TRACKING_REF') {
        res.status(409).json({
          error: 'این کد پیگیری قبلاً برای سفارش دیگری ثبت شده است و قابل استفاده مجدد نیست. لطفاً کد پیگیری واقعی و یکتای تراکنش جدید را وارد کنید.',
        });
        return;
      }
      if (error instanceof Error && error.message === 'DUPLICATE_RECEIPT_IMAGE') {
        res.status(409).json({
          error: 'این تصویر رسید قبلاً برای سفارش دیگری ثبت شده است و قابل استفاده مجدد نیست. لطفاً تصویر رسید واقعی و یکتای تراکنش جدید را ارسال کنید.',
        });
        return;
      }
      if (error instanceof Error && error.message === 'MAX_ATTEMPTS_EXCEEDED') {
        res.status(429).json({
          error: 'حداکثر تعداد تلاش مجاز (۳ بار) برای ثبت کد پیگیری این فاکتور تکمیل شده است. لطفاً از درگاه پرداخت آنلاین استفاده کنید یا با پشتیبانی تماس بگیرید.',
        });
        return;
      }
      if (error instanceof Error && error.message.startsWith('VALIDATION:')) {
        res.status(400).json({ error: error.message.slice('VALIDATION:'.length) });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت کد پیگیری') });
    }
  });

  // Real Payment Gateway Initiation & Server-Verified Callback (ZarinPal v4 & Zibal v1)
  app.post('/api/payments/initiate', paymentInitLimiter, requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      orderId: z.coerce.number().int().positive(),
      // NOTE: no client-chosen provider — the admin-configured gateway
      // mode (monetization settings) is authoritative.
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شناسه سفارش نامعتبر است.' });
      return;
    }

    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const order = await getOrderByIdForUser(parsed.data.orderId, user.id);
      if (!order) {
        res.status(404).json({ error: 'سفارش یافت نشد یا متعلق به شما نیست.' });
        return;
      }
      if (order.status === 'paid' || order.status === 'waived') {
        res.status(400).json({ error: 'این سفارش قبلاً تسویه شده است.' });
        return;
      }
      if (Number(order.amount) <= 0) {
        res.status(400).json({ error: 'مبلغ سفارش برای اتصال به درگاه نامعتبر است.' });
        return;
      }

      const settings = await getMonetizationSettingsRow();
      // The admin-configured gateway mode is authoritative; a client may
      // not force initiation through the other gateway.
      const chosenProvider: PaymentGatewayProvider | null =
        settings.gatewayMode === 'zarinpal' || settings.gatewayMode === 'zibal'
          ? settings.gatewayMode
          : null;

      if (!chosenProvider) {
        res.status(400).json({
          error: 'درگاه آنلاین فعال نیست؛ لطفاً از روش کارت‌به‌کارت استفاده کنید.',
        });
        return;
      }

      const configured = getConfiguredGateways();
      if (!configured[chosenProvider]) {
        res.status(503).json({
          error:
            chosenProvider === 'zarinpal'
              ? 'کد مرچنت زرین‌پال (ZARINPAL_MERCHANT_ID) هنوز روی سرور تنظیم نشده است.'
              : 'کد مرچنت زیبال (ZIBAL_MERCHANT_ID) هنوز روی سرور تنظیم نشده است.',
        });
        return;
      }

      const baseUrl = getPublicBaseUrl(req);
      const callbackUrl = `${baseUrl}/api/payments/callback/${chosenProvider}?order=${encodeURIComponent(order.orderCode)}`;
      const initResult = await initiateGatewayPayment({
        provider: chosenProvider,
        orderCode: order.orderCode,
        amountToman: Number(order.amount),
        description: `پرداخت سفارش ${order.orderCode} در پلتفرم اجاره`,
        callbackUrl,
        mobile: user.phone,
      });

      const attached = await attachGatewayAuthority(order.id, initResult.trackingId);
      if (!attached) {
        // The order was settled (or otherwise left the payable states)
        // while the gateway initiation was in flight.
        res.status(400).json({ error: 'این سفارش قبلاً تسویه شده است.' });
        return;
      }
      res.json({
        provider: chosenProvider,
        trackingId: initResult.trackingId,
        redirectUrl: initResult.redirectUrl,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'INVALID_AMOUNT') {
        res.status(400).json({ error: 'مبلغ سفارش برای اتصال به درگاه نامعتبر است.' });
        return;
      }
      if (code === 'GATEWAY_NOT_CONFIGURED') {
        res.status(503).json({ error: 'کد مرچنت درگاه روی سرور تنظیم نشده است.' });
        return;
      }
      if (code === 'GATEWAY_INIT_FAILED' || code === 'GATEWAY_INVALID_REDIRECT') {
        res.status(502).json({ error: 'پاسخ معتبری از درگاه بانکی دریافت نشد؛ لطفاً دوباره تلاش کنید.' });
        return;
      }
      console.error('Payment initiate error:', error);
      res.status(500).json({ error: 'خطا در اتصال به درگاه پرداخت آنلاین.' });
    }
  });

  app.get('/api/payments/callback/:provider', paymentCallbackLimiter, async (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    const orderCode = typeof req.query.order === 'string' ? req.query.order.trim() : '';
    const safeRedirect = (status: 'success' | 'failed' | 'cancelled', code?: string) => {
      const qs = new URLSearchParams({ tab: 'billing', payment: status });
      if (code) qs.set('order', code);
      res.redirect(302, `/dashboard?${qs.toString()}`);
    };

    if (rawProvider !== 'zarinpal' && rawProvider !== 'zibal') {
      safeRedirect('failed', orderCode);
      return;
    }
    const provider: PaymentGatewayProvider = rawProvider;

    try {
      const authority =
        provider === 'zarinpal'
          ? String(req.query.Authority ?? '').trim()
          : String(req.query.trackId ?? '').trim();

      const order = await getOrderForGatewayCallback(orderCode, authority);
      if (!order) {
        safeRedirect('failed', orderCode);
        return;
      }

      if (order.status === 'paid' || order.status === 'waived') {
        safeRedirect('success', order.orderCode);
        return;
      }

      const isCancelled =
        provider === 'zarinpal'
          ? String(req.query.Status ?? '').toUpperCase() !== 'OK'
          : String(req.query.success ?? '') !== '1';

      if (isCancelled || !authority) {
        await markGatewayOrderFailed(order.id, 'تراکنش توسط کاربر لغو یا در درگاه ناموفق شد.');
        safeRedirect('cancelled', order.orderCode);
        return;
      }

      // Strictly verify exact DB amount server-to-server against the gateway
      const verification = await verifyGatewayPayment({
        provider,
        trackingId: authority,
        amountToman: Number(order.amount),
      });

      if (!verification.verified) {
        await markGatewayOrderFailed(order.id, 'تأیید تراکنش توسط درگاه بانکی انجام نشد.');
        safeRedirect('failed', order.orderCode);
        return;
      }

      await settleGatewayOrderAtomically(order.id, verification.refId);
      safeRedirect('success', order.orderCode);
    } catch (error) {
      console.error('Payment callback error:', error);
      safeRedirect('failed', orderCode);
    }
  });

  // Site-Owner Admin Revenue & Trust Management Console (Strictly Auth + Admin Protected)
}
