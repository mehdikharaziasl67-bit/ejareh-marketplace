import type { Express } from 'express';
import { z } from 'zod';
import {
  RentalCommissionRequiredError,
  addMessageRecord,
  createRentalRequestRecord,
  getOrCreateConversationRecord,
  getOrCreateUser,
  getUserConversations,
  getUserNotifications,
  markAllNotificationsRead,
  markConversationReadForUser,
  markNotificationReadAuthorized,
  updateRequestStatusAuthorized,
} from '../../db/repository.ts';
import {
  createRenterReviewRecord,
  handleRequestExtension,
  saveRequestHandover,
  sendReturnReminder,
  submitUserKyc,
} from '../../db/trustAndRevenueRepo.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { isValidIranianNationalCode, normalizeDigits } from '../../utils/nationalCode.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';
import { PROFILE_INCOMPLETE_ERROR, PROFILE_INCOMPLETE_MESSAGE } from '../../lib/profileCompleteness.ts';

const createRequestSchema = z.object({
  listingId: z.coerce.number().int().positive(),
  startDateLabel: z.string().min(1).max(40),
  endDateLabel: z.string().min(1).max(40),
  days: z.number().int().min(1).max(1825),
  notes: z.string().max(500).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['در انتظار تایید', 'تایید شده', 'در حال اجاره', 'پایان‌یافته', 'لغو شده']),
});

const messageSchema = z.object({
  text: z.string().max(2000).optional(),
  imageUrl: z.string().max(460000).optional(),
  isRentalShortcut: z.boolean().optional(),
});

/**
 * Rental requests lifecycle, notifications, conversations/messages, KYC
 * submission and handover/return/extension flows.
 * Extracted from server.ts during the monolith split.
 */
export function registerRequestsRoutes(app: Express): void {
  app.post('/api/requests', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات درخواست اجاره نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const created = await createRentalRequestRecord(user.id, parsed.data);
      if (!created) {
        res.status(404).json({ error: 'کالای موردنظر یافت نشد.' });
        return;
      }
      res.status(201).json({ request: created });
    } catch (error) {
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({ error: 'حساب شما مسدود است و امکان ثبت درخواست اجاره ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === 'SELF_REQUEST') {
        res.status(400).json({ error: 'امکان ثبت درخواست اجاره برای آگهی خودتان وجود ندارد.' });
        return;
      }
      if (error instanceof Error && error.message === 'DUPLICATE_DATE_REQUEST') {
        res.status(409).json({
          error:
            'شما قبلاً برای این کالا در این بازه زمانی درخواست فعال دارید. برای افزایش مدت، از بخش «تمدید تاریخ اجاره» فقط تاریخ جدید را انتخاب کنید.',
        });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت درخواست اجاره') });
    }
  });

  app.patch('/api/requests/:id/status', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'درخواست نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await updateRequestStatusAuthorized(requestId, user.id, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.json({ request: updated });
    } catch (error) {
      if (error instanceof RentalCommissionRequiredError) {
        res.status(402).json({
          error: error.message,
          requiresCommissionPayment: true,
          orderId: error.orderId,
          orderCode: error.orderCode,
          commissionAmount: error.commissionAmount,
          commissionPercent: error.commissionPercent,
          monthlyApprovedCount: error.monthlyApprovedCount,
          freeMonthlyLimit: error.freeMonthlyLimit,
          periodKey: error.periodKey,
        });
        return;
      }
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'شما اجازه تغییر وضعیت این درخواست را ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === 'INVALID_TRANSITION') {
        res.status(400).json({ error: 'این تغییر وضعیت برای نقش یا مرحله فعلی مجاز نیست.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در تغییر وضعیت') });
    }
  });

  // Shared Notifications API (used by both web marketplace and mobile app)
  app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const data = await getUserNotifications(user.id);
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت اعلان‌ها') });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      await markAllNotificationsRead(user.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی اعلان‌ها') });
    }
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      res.status(400).json({ error: 'شناسه اعلان نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await markNotificationReadAuthorized(notificationId, user.id);
      if (!updated) {
        res.status(404).json({ error: 'اعلان موردنظر یافت نشد.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت وضعیت اعلان') });
    }
  });

  app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.body?.listingId);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه کالا نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const conv = await getOrCreateConversationRecord(user.id, listingId);
      if (!conv) {
        res.status(404).json({ error: 'کالا یافت نشد.' });
        return;
      }
      const list = await getUserConversations(user.id);
      res.json({ conversationId: String(conv.id), conversations: list });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ایجاد گفتگو') });
    }
  });

  app.post('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
    const convId = Number(req.params.id);
    const parsed = messageSchema.safeParse(req.body);
    if (!Number.isInteger(convId) || convId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'متن پیام نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const msg = await addMessageRecord(convId, user.id, parsed.data);
      if (!msg) {
        res.status(404).json({ error: 'گفتگو یافت نشد.' });
        return;
      }
      res.status(201).json({ message: msg });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'دسترسی به این گفتگو ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === 'EMPTY_MESSAGE') {
        res.status(400).json({ error: 'متن یا تصویر معتبر برای ارسال پیام وارد کنید.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ارسال پیام') });
    }
  });

  app.post('/api/conversations/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const convId = Number(req.params.id);
    if (!Number.isInteger(convId) || convId <= 0) {
      res.status(400).json({ error: 'شناسه گفتگو نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const marked = await markConversationReadForUser(convId, user.id);
      if (marked === null) {
        res.status(404).json({ error: 'گفتگو یافت نشد.' });
        return;
      }
      res.json({ ok: true, marked });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'دسترسی به این گفتگو ندارید.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت خواندن پیام‌ها') });
    }
  });

  // Layer 1: KYC Verification Submission
  app.post('/api/me/kyc', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100),
      nationalCode: z.string().min(10).max(14),
      bankCardLast4: z.string().min(4).max(8),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'نام، کد ملی ۱۰ رقمی و ۴ رقم آخر کارت بانکی الزامی است.' });
      return;
    }
    const cleanNational = normalizeDigits(parsed.data.nationalCode);
    const cleanCard4 = normalizeDigits(parsed.data.bankCardLast4).slice(-4);
    if (!isValidIranianNationalCode(cleanNational)) {
      res.status(400).json({ error: 'کد ملی وارد شده معتبر نیست.' });
      return;
    }
    if (!/^\d{4}$/.test(cleanCard4)) {
      res.status(400).json({ error: '۴ رقم آخر کارت بانکی باید عدد ۴ رقمی باشد.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await submitUserKyc(user.id, {
        fullName: parsed.data.fullName,
        nationalCode: cleanNational,
        bankCardLast4: cleanCard4,
      });
      res.json({ kycStatus: updated.kycStatus, ok: true });
    } catch (error) {
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({ error: 'این کد ملی در لیست سیاه سیستم مسدود شده است.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت احراز هویت') });
    }
  });

  // Layer 2: Digital Handover & Return Evidence
  const handoverSchema = z.object({
    photos: z.array(z.string().max(460_000)).max(6).default([]),
    note: z.string().max(1200).default(''),
    confirm: z.boolean().default(true),
  });

  app.post('/api/requests/:id/handover', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    const parsed = handoverSchema.safeParse(req.body);
    if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات صورت‌جلسه تحویل نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await saveRequestHandover(requestId, user.id, 'handover', parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.json({ ok: true, request: updated });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'دسترسی به این صورت‌جلسه ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === PROFILE_INCOMPLETE_ERROR) {
        res.status(422).json({ error: PROFILE_INCOMPLETE_MESSAGE });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت صورت‌جلسه تحویل') });
    }
  });

  app.post('/api/requests/:id/return', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    const parsed = handoverSchema.safeParse(req.body);
    if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات صورت‌جلسه بازگشت نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await saveRequestHandover(requestId, user.id, 'return', parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.json({ ok: true, request: updated });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'دسترسی به این صورت‌جلسه ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === PROFILE_INCOMPLETE_ERROR) {
        res.status(422).json({ error: PROFILE_INCOMPLETE_MESSAGE });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت صورت‌جلسه بازگشت') });
    }
  });

  // Layer 4: Return Reminders & Extension Workflow
  app.post('/api/requests/:id/extension', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    const schema = z.object({
      action: z.enum(['request', 'approve', 'reject']),
      extraDays: z.number().int().min(1).max(365).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات درخواست تمدید نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await handleRequestExtension(
        requestId,
        user.id,
        parsed.data.action,
        parsed.data.extraDays
      );
      if (!updated) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.json({ ok: true, request: updated });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'شما اجازه انجام این عملیات را ندارید.' });
        return;
      }
      if (error instanceof Error && error.message === 'EXTENSION_NOT_ALLOWED') {
        res.status(400).json({ error: 'در وضعیت فعلی درخواست امکان ثبت تمدید وجود ندارد.' });
        return;
      }
      res.status(400).json({ error: getSafeClientErrorMessage(error, 'خطا در بررسی تمدید') });
    }
  });

  app.post('/api/requests/:id/reminder', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      res.status(400).json({ error: 'شناسه درخواست نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const result = await sendReturnReminder(requestId, user.id);
      if (!result) {
        res.status(404).json({ error: 'درخواست یافت نشد.' });
        return;
      }
      res.json(result);
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'فقط مالک می‌تواند یادآوری بازگشت ارسال کند.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ارسال یادآوری') });
    }
  });

  // Layer 5: Two-way Renter Rating (Owner rates Renter)
  app.post('/api/requests/:id/renter-review', requireAuth, async (req: AuthRequest, res) => {
    const requestId = Number(req.params.id);
    const schema = z.object({
      rating: z.number().min(1).max(5),
      onTimeReturn: z.boolean().default(true),
      itemConditionOk: z.boolean().default(true),
      comment: z.string().max(800).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات امتیازدهی نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const created = await createRenterReviewRecord(requestId, user.id, parsed.data);
      if (!created) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.status(201).json({ ok: true, review: created });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'فقط مالک این قرارداد مجاز به امتیازدهی است.' });
        return;
      }
      if (error instanceof Error && error.message === 'NOT_COMPLETED') {
        res.status(400).json({ error: 'امتیازدهی پس از پایان و تأیید بازگشت کالا امکان‌پذیر است.' });
        return;
      }
      res.status(500).json({ error: 'امتیاز این قرارداد قبلاً ثبت شده است یا خطایی رخ داد.' });
    }
  });

  // User Billing, Promotions (Ladder / Urgent / Renew) & Agency Packages (Gateway-Ready)
}
