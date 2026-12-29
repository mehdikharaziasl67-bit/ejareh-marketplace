import type { Express } from 'express';
import { z } from 'zod';
import { getOrCreateUser } from '../../db/repository.ts';
import {
  createAdminDiscountCode,
  deleteAdminDiscountCode,
  listAdminDiscountCodes,
  listAdminSmsLogs,
  sendEmergencySmsToPhone,
  sendPreExpiryRenewalReminders,
  toggleAdminDiscountCode,
} from '../../db/promoAndSmsRepo.ts';
import {
  adminBulkReviewListings,
  adminDeleteListing,
  adminDeleteOrder,
  adminRemoveBlacklistEntry,
  adminReviewListing,
  adminReviewOrder,
  adminReviewUserKyc,
  adminSendUserNotification,
  adminSetBlacklist,
  adminUpdateListing,
  adminUpdateReportStatus,
  adminUpdateUserControls,
  getAdminDashboardData,
  updateMonetizationSettingsRow,
} from '../../db/trustAndRevenueRepo.ts';
import {
  createSiteGuide,
  createSiteRule,
  deleteSiteGuide,
  deleteSiteRule,
  getAdminCmsPayload,
  updateSiteGuide,
  updateSiteRule,
  updateSiteSettingsRow,
} from '../../db/cmsRepo.ts';
import { getConfiguredGateways } from '../../lib/paymentGateways.ts';
import { getSmsTemplatesStatus, isMelipayamakConfigured } from '../../lib/melipayamak.ts';
import { normalizeDigits } from '../../utils/nationalCode.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { requireAdmin } from '../../lib/admin.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';

/**
 * Admin console endpoints (Auth + Admin protected): overview dashboard,
 * settings, promos/SMS, order & KYC review, blacklist, reports, listing
 * moderation, user controls and site CMS management.
 * Extracted from server.ts during the monolith split.
 */
export function registerAdminRoutes(app: Express): void {
  // Site-Owner Admin Revenue & Trust Management Console (Strictly Auth + Admin Protected)
  app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const overview = await getAdminDashboardData();
      const gateways = getConfiguredGateways();
      res.json({
        ...overview,
        settings: {
          ...overview.settings,
          configuredGateways: gateways,
        },
        readiness: {
          smsConfigured: isMelipayamakConfigured(),
          smsTemplates: getSmsTemplatesStatus(),
          zarinpalConfigured: gateways.zarinpal,
          zibalConfigured: gateways.zibal,
          appUrlConfigured: Boolean(process.env.APP_URL?.trim()),
          adminEmailsConfigured: Boolean(process.env.ADMIN_EMAILS?.trim()),
        },
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت اطلاعات پنل مدیریت') });
    }
  });

  app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req, res) => {
    const schema = z.object({
      itemListingFee: z.number().int().min(0).max(10_000_000).optional(),
      shortStayListingFee: z.number().int().min(0).max(10_000_000).optional(),
      longTermListingFee: z.number().int().min(0).max(10_000_000).optional(),
      ladderFee: z.number().int().min(0).max(10_000_000).optional(),
      pelleFee: z.number().int().min(0).max(10_000_000).optional(),
      pelleDays: z.number().int().min(1).max(5).optional(),
      urgentFee: z.number().int().min(0).max(10_000_000).optional(),
      renewFee: z.number().int().min(0).max(10_000_000).optional(),
      proPackagePrice: z.number().int().min(0).max(50_000_000).optional(),
      agencyPackagePrice: z.number().int().min(0).max(100_000_000).optional(),
      proPackageListings: z.number().int().min(0).max(1000).optional(),
      agencyPackageListings: z.number().int().min(0).max(1000).optional(),
      listingValidityDays: z.number().int().min(7).max(365).optional(),
      reminderDaysBeforeExpiry: z.number().int().min(1).max(14).optional(),
      smsNotificationsEnabled: z.boolean().optional(),
      welcomeCreditAmount: z.number().int().min(0).max(20).optional(),
      firstListingFree: z.boolean().optional(),
      freeListingDays: z.number().int().min(0).max(3650).optional(),
      freeListingMaxCount: z.number().int().min(0).max(1000).optional(),
      freePelleDays: z.number().int().min(0).max(3650).optional(),
      freePellePerListingCount: z.number().int().min(0).max(100).optional(),
      freeLadderDays: z.number().int().min(0).max(3650).optional(),
      freeLadderCount: z.number().int().min(0).max(100).optional(),
      freeUrgentDays: z.number().int().min(0).max(3650).optional(),
      freeUrgentCount: z.number().int().min(0).max(100).optional(),
      freeRenewDays: z.number().int().min(0).max(3650).optional(),
      freeRenewCount: z.number().int().min(0).max(100).optional(),
      freeApprovedRentalsPerMonth: z.number().int().min(0).max(1000).optional(),
      rentalCommissionPercent: z.number().min(0).max(100).optional(),
      renterCommissionPercent: z.number().min(0).max(100).optional(),
      proCommissionPercent: z.number().min(0).max(100).nullable().optional(),
      agencyCommissionPercent: z.number().min(0).max(100).nullable().optional(),
      requirePaymentBeforePublish: z.boolean().optional(),
      requireAdminApproval: z.boolean().optional(),
      autoApproveVerifiedUsers: z.boolean().optional(),
      autoPauseReportThreshold: z.number().int().min(0).max(50).optional(),
      bannedKeywords: z.string().max(4000).optional(),
      gatewayMode: z.enum(['manual', 'zarinpal', 'zibal']).optional(),
      manualCardNumber: z.string().max(40).optional(),
      manualAccountOwner: z.string().max(100).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'مقادیر تنظیمات تعرفه نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateMonetizationSettingsRow(parsed.data);
      res.json({ ok: true, settings: updated });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ذخیره تنظیمات') });
    }
  });

  // Admin Promos, Discount Codes & SMS Notification Logs
  app.get('/api/admin/promos-and-sms', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [discounts, smsLogs] = await Promise.all([
        listAdminDiscountCodes(),
        listAdminSmsLogs(80),
      ]);
      res.json({
        discounts,
        smsLogs,
        smsTemplates: getSmsTemplatesStatus(),
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت اطلاعات پیامک و تخفیف') });
    }
  });

  app.post('/api/admin/discounts', requireAuth, requireAdmin, async (req, res) => {
    const schema = z.object({
      code: z.string().trim().min(3).max(32).regex(/^[A-Za-z0-9_-]+$/),
      title: z.string().trim().min(3).max(120),
      description: z.string().trim().max(300).optional(),
      discountType: z.enum(['percent', 'fixed']),
      discountValue: z.number().int().positive().max(10_000_000),
      maxDiscountAmount: z.number().int().positive().max(50_000_000).nullable().optional(),
      minOrderAmount: z.number().int().min(0).max(50_000_000).optional(),
      appliesTo: z.enum(['all', 'listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
      usageLimit: z.number().int().positive().max(100_000).nullable().optional(),
      perUserLimit: z.number().int().min(1).max(100).optional(),
      expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
      isPublicPromo: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات کد تخفیف نامعتبر است (کد فقط شامل حروف انگلیسی، عدد، - و _ باشد).' });
      return;
    }
    try {
      const created = await createAdminDiscountCode(parsed.data);
      res.status(201).json({ ok: true, discount: created });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error && error.message.includes('unique') ? 'این کد تخفیف قبلاً ثبت شده است.' : 'خطا در ایجاد کد تخفیف' });
    }
  });

  app.patch('/api/admin/discounts/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات نامعتبر است.' });
      return;
    }
    try {
      const updated = await toggleAdminDiscountCode(id, parsed.data.isActive);
      if (!updated) {
        res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در تغییر وضعیت کد تخفیف') });
    }
  });

  app.delete('/api/admin/discounts/:id', requireAuth, requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'شناسه نامعتبر است.' });
      return;
    }
    try {
      const deleted = await deleteAdminDiscountCode(id);
      if (!deleted) {
        res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف کد تخفیف') });
    }
  });

  app.post('/api/admin/sms/send-renewal-reminders', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const result = await sendPreExpiryRenewalReminders();
      res.json({ ok: true, ...result });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در اجرای یادآوری تمدید') });
    }
  });

  app.post('/api/admin/sms/emergency', requireAuth, requireAdmin, async (req, res) => {
    const schema = z.object({
      phone: z.string().trim().min(10).max(16),
      message: z.string().trim().min(5).max(400),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شماره موبایل معتبر و متن پیام اضطراری (حداقل ۵ حرف) را وارد کنید.' });
      return;
    }
    try {
      const result = await sendEmergencySmsToPhone(parsed.data);
      res.json({ ok: true, ...result });
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_PHONE') {
        res.status(400).json({ error: 'فرمت شماره موبایل صحیح نیست.' });
        return;
      }
      if (error instanceof Error && error.message === 'INVALID_MESSAGE') {
        res.status(400).json({ error: 'متن پیام اضطراری باید حداقل ۵ حرف باشد.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ارسال پیامک اضطراری') });
    }
  });

  app.post('/api/admin/orders/:id/review', requireAuth, requireAdmin, async (req, res) => {
    const orderId = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['approve', 'reject', 'waive']),
      adminNote: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(orderId) || orderId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات بررسی سفارش نامعتبر است.' });
      return;
    }
    try {
      const updated = await adminReviewOrder(orderId, parsed.data.action, parsed.data.adminNote);
      if (!updated) {
        res.status(404).json({ error: 'سفارش یافت نشد.' });
        return;
      }
      res.json({ ok: true, order: updated });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بررسی سفارش') });
    }
  });

  app.post('/api/admin/users/:id/kyc', requireAuth, requireAdmin, async (req, res) => {
    const targetUserId = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['verify', 'reject']),
      note: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات بررسی احراز هویت نامعتبر است.' });
      return;
    }
    try {
      const updated = await adminReviewUserKyc(targetUserId, parsed.data.action, parsed.data.note);
      if (!updated) {
        res.status(404).json({ error: 'کاربر یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی احراز هویت') });
    }
  });

  app.post('/api/admin/blacklist', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      userId: z.coerce.number().int().positive().optional(),
      phone: z.string().max(20).optional(),
      nationalCode: z.string().max(14).optional(),
      reason: z.string().trim().min(3).max(400),
      ban: z.boolean().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات لیست سیاه نامعتبر است.' });
      return;
    }
    try {
      const admin = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const result = await adminSetBlacklist(admin.id, {
        ...parsed.data,
        nationalCode: parsed.data.nationalCode ? normalizeDigits(parsed.data.nationalCode) : undefined,
      });
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت لیست سیاه') });
    }
  });

  app.delete('/api/admin/blacklist/:id', requireAuth, requireAdmin, async (req, res) => {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) {
      res.status(400).json({ error: 'شناسه رکورد نامعتبر است.' });
      return;
    }
    try {
      const deleted = await adminRemoveBlacklistEntry(entryId);
      if (!deleted) {
        res.status(404).json({ error: 'رکورد یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف از لیست سیاه') });
    }
  });

  app.patch('/api/admin/reports/:id', requireAuth, requireAdmin, async (req, res) => {
    const reportId = Number(req.params.id);
    const schema = z.object({ status: z.enum(['open', 'reviewing', 'resolved']) });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(reportId) || reportId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'وضعیت گزارش نامعتبر است.' });
      return;
    }
    try {
      const updated = await adminUpdateReportStatus(reportId, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'گزارش یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی گزارش') });
    }
  });

  // Admin Listing Moderation & Full Edit (edit fields / activate / pause / urgent / pelle / renew / status / paymentStatus)
  app.patch('/api/admin/listings/:id', requireAuth, requireAdmin, async (req, res) => {
    const listingId = Number(req.params.id);
    const schema = z.object({
      title: z.string().trim().min(3).max(160).optional(),
      description: z.string().trim().min(5).max(4000).optional(),
      city: z.string().trim().min(2).max(60).optional(),
      neighborhood: z.string().trim().max(80).optional(),
      categoryId: z.string().trim().min(2).max(40).optional(),
      priceDaily: z.number().int().min(0).max(500_000_000).optional(),
      priceWeekly: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
      priceMonthly: z.number().int().min(0).max(5_000_000_000).nullable().optional(),
      deposit: z.number().int().min(0).max(10_000_000_000).optional(),
      guaranteeType: z.string().trim().max(120).optional(),
      requiredDocs: z.string().trim().max(300).optional(),
      cancellationPolicy: z.string().trim().max(300).optional(),
      status: z
        .enum(['active', 'paused', 'expired', 'pending_payment', 'pending_review', 'rejected'])
        .optional(),
      isUrgent: z.boolean().optional(),
      isPelle: z.boolean().optional(),
      paymentStatus: z.enum(['paid', 'pending_payment', 'waived']).optional(),
      rejectionReason: z.string().trim().max(500).nullable().optional(),
      extendDays: z.number().int().min(1).max(365).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات ویرایش آگهی نامعتبر است.' });
      return;
    }
    try {
      const updated = await adminUpdateListing(listingId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'آگهی یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی آگهی') });
    }
  });

  app.post('/api/admin/listings/:id/review', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['approve', 'reject']),
      reason: z.string().trim().max(500).optional(),
      sendEmergencySms: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات بررسی آگهی نامعتبر است.' });
      return;
    }
    if (parsed.data.action === 'reject' && (!parsed.data.reason || parsed.data.reason.trim().length < 3)) {
      res.status(400).json({ error: 'لطفاً دلیل رد آگهی را حداقل در ۳ حرف بنویسید.' });
      return;
    }
    try {
      const admin = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await adminReviewListing(
        listingId,
        admin.id,
        parsed.data.action,
        parsed.data.reason,
        Boolean(parsed.data.sendEmergencySms)
      );
      if (!updated) {
        res.status(404).json({ error: 'آگهی یافت نشد.' });
        return;
      }
      res.json({ ok: true, status: updated.status });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بررسی آگهی') });
    }
  });

  // Admin Bulk Listing Moderation (Approve or Pause multiple listings at once)
  app.post('/api/admin/listings/bulk-review', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    const schema = z.object({
      listingIds: z.array(z.coerce.number().int().positive()).min(1).max(100),
      action: z.enum(['approve', 'pause']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'لیست آگهی‌ها یا عملیات گروهی نامعتبر است.' });
      return;
    }
    try {
      const admin = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const count = await adminBulkReviewListings(parsed.data.listingIds, admin.id, parsed.data.action);
      res.json({ ok: true, count });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در عملیات گروهی آگهی‌ها') });
    }
  });

  app.delete('/api/admin/listings/:id', requireAuth, requireAdmin, async (req, res) => {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه آگهی نامعتبر است.' });
      return;
    }
    try {
      const deleted = await adminDeleteListing(listingId);
      if (!deleted) {
        res.status(404).json({ error: 'آگهی یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف آگهی') });
    }
  });

  // Admin User Controls (full profile edit / plan / ad credit / toggle admin role)
  app.patch('/api/admin/users/:id/controls', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
    const targetUserId = Number(req.params.id);
    const schema = z.object({
      isAdmin: z.boolean().optional(),
      adCreditDelta: z.number().int().min(-100).max(500).optional(),
      adCreditBalance: z.number().int().min(0).max(5000).optional(),
      fullName: z.string().trim().min(2).max(100).optional(),
      city: z.string().trim().min(2).max(60).optional(),
      email: z.string().trim().max(120).optional(),
      phone: z.string().trim().max(24).nullable().optional(),
      monetizationPlan: z.enum(['free', 'pro', 'agency']).optional(),
      smsOptIn: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'مقادیر تغییر وضعیت کاربر نامعتبر است.' });
      return;
    }
    try {
      const actor = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await adminUpdateUserControls(targetUserId, actor.id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'کاربر یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      if (error instanceof Error && error.message === 'CANNOT_REVOKE_SELF') {
        res.status(400).json({ error: 'نمی‌توانید دسترسی مدیریت حساب خودتان را لغو کنید.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی کاربر') });
    }
  });

  // Admin Direct Notification to a User
  app.post('/api/admin/users/:id/notify', requireAuth, requireAdmin, async (req, res) => {
    const targetUserId = Number(req.params.id);
    const schema = z.object({
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().min(3).max(500),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'عنوان و متن اعلان معتبر وارد کنید.' });
      return;
    }
    try {
      const created = await adminSendUserNotification(
        targetUserId,
        parsed.data.title,
        parsed.data.description
      );
      if (!created) {
        res.status(404).json({ error: 'کاربر یافت نشد.' });
        return;
      }
      res.status(201).json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ارسال اعلان') });
    }
  });

  // Admin Delete Order
  app.delete('/api/admin/orders/:id', requireAuth, requireAdmin, async (req, res) => {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'شناسه سفارش نامعتبر است.' });
      return;
    }
    try {
      const deleted = await adminDeleteOrder(orderId);
      if (!deleted) {
        res.status(404).json({ error: 'سفارش یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف سفارش') });
    }
  });

  // Admin CMS Management (Site Settings, Rules, Rental Guides)
  app.get('/api/admin/cms', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const payload = await getAdminCmsPayload();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت محتوای مدیریت') });
    }
  });

  app.patch('/api/admin/cms/settings', requireAuth, requireAdmin, async (req, res) => {
    const schema = z.object({
      heroTitle: z.string().trim().min(3).max(200).optional(),
      heroSubtitle: z.string().trim().min(3).max(500).optional(),
      announcementText: z.string().trim().max(300).optional(),
      announcementEnabled: z.boolean().optional(),
      supportEmail: z.string().trim().email().max(120).or(z.literal('')).optional(),
      supportPhone: z.string().trim().max(40).optional(),
      supportHours: z.string().trim().max(120).optional(),
      footerAbout: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'مقادیر تنظیمات محتوای سایت نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateSiteSettingsRow(parsed.data);
      res.json({ ok: true, settings: updated });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ذخیره محتوای سایت') });
    }
  });

  const ruleSchema = z.object({
    section: z.enum(['terms', 'privacy', 'safety']),
    title: z.string().trim().min(2).max(200),
    body: z.string().trim().min(5).max(3000),
    sortOrder: z.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  });

  app.post('/api/admin/cms/rules', requireAuth, requireAdmin, async (req, res) => {
    const parsed = ruleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'عنوان و متن قانون را کامل وارد کنید.' });
      return;
    }
    try {
      const created = await createSiteRule(parsed.data);
      res.status(201).json({ ok: true, rule: { ...created, id: String(created.id) } });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ایجاد قانون') });
    }
  });

  app.patch('/api/admin/cms/rules/:id', requireAuth, requireAdmin, async (req, res) => {
    const ruleId = Number(req.params.id);
    const parsed = ruleSchema.partial().safeParse(req.body);
    if (!Number.isInteger(ruleId) || ruleId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات ویرایش قانون نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateSiteRule(ruleId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'قانون یافت نشد.' });
        return;
      }
      res.json({ ok: true, rule: { ...updated, id: String(updated.id) } });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ویرایش قانون') });
    }
  });

  app.delete('/api/admin/cms/rules/:id', requireAuth, requireAdmin, async (req, res) => {
    const ruleId = Number(req.params.id);
    if (!Number.isInteger(ruleId) || ruleId <= 0) {
      res.status(400).json({ error: 'شناسه قانون نامعتبر است.' });
      return;
    }
    try {
      const deleted = await deleteSiteRule(ruleId);
      if (!deleted) {
        res.status(404).json({ error: 'قانون یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف قانون') });
    }
  });

  const guideSectionSchema = z.object({
    heading: z.string().trim().min(1).max(200),
    paragraphs: z.array(z.string().trim().max(3000)).max(20).default([]),
    bullets: z.array(z.string().trim().max(500)).max(30).optional(),
  });

  const guideSchema = z.object({
    slug: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-z0-9-]+$/i, 'نامک انگلیسی باید فقط شامل حروف، عدد و خط تیره (-) باشد.'),
    title: z.string().trim().min(3).max(220),
    categoryLabel: z.string().trim().min(2).max(80).default('راهنمای اجاره'),
    readTime: z.string().trim().min(2).max(60).default('۳ دقیقه مطالعه'),
    summary: z.string().trim().min(5).max(500),
    searchCategoryId: z.string().trim().max(60).optional().nullable(),
    sections: z.array(guideSectionSchema).min(1).max(20),
    published: z.boolean().default(true),
  });

  app.post('/api/admin/cms/guides', requireAuth, requireAdmin, async (req, res) => {
    const parsed = guideSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'اطلاعات مقاله ناقص یا نامعتبر است.',
      });
      return;
    }
    try {
      const created = await createSiteGuide(parsed.data);
      res.status(201).json({ ok: true, guide: { ...created, id: String(created.id) } });
    } catch (error) {
      const msg = getSafeClientErrorMessage(error, '');
      if (msg.includes('unique') || msg.includes('duplicate')) {
        res.status(409).json({ error: 'این نامک (slug) قبلاً برای مقاله دیگری ثبت شده است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ثبت مقاله جدید' });
    }
  });

  app.patch('/api/admin/cms/guides/:id', requireAuth, requireAdmin, async (req, res) => {
    const guideId = Number(req.params.id);
    const parsed = guideSchema.partial().safeParse(req.body);
    if (!Number.isInteger(guideId) || guideId <= 0 || !parsed.success) {
      res.status(400).json({
        error: (!parsed.success && parsed.error.issues[0]?.message) || 'اطلاعات ویرایش مقاله نامعتبر است.',
      });
      return;
    }
    try {
      const updated = await updateSiteGuide(guideId, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'مقاله یافت نشد.' });
        return;
      }
      res.json({ ok: true, guide: { ...updated, id: String(updated.id) } });
    } catch (error) {
      const msg = getSafeClientErrorMessage(error, '');
      if (msg.includes('unique') || msg.includes('duplicate')) {
        res.status(409).json({ error: 'این نامک (slug) تکراری است.' });
        return;
      }
      res.status(500).json({ error: 'خطا در ویرایش مقاله' });
    }
  });

  app.delete('/api/admin/cms/guides/:id', requireAuth, requireAdmin, async (req, res) => {
    const guideId = Number(req.params.id);
    if (!Number.isInteger(guideId) || guideId <= 0) {
      res.status(400).json({ error: 'شناسه مقاله نامعتبر است.' });
      return;
    }
    try {
      const deleted = await deleteSiteGuide(guideId);
      if (!deleted) {
        res.status(404).json({ error: 'مقاله یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف مقاله') });
    }
  });
}
