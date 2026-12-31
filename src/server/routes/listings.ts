import type { Express } from 'express';
import { z } from 'zod';
import {
  createListingRecord,
  createReviewRecord,
  createSafetyReportRecord,
  deleteListingForOwner,
  findUserIdByUid,
  getOrCreateUser,
  getUserSafetyReports,
  recordListingView,
  ListingEditLimitError,
  toggleFavoriteRecord,
  updateListingForOwner,
} from '../../db/repository.ts';
import { requireAuth, optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';
import { buildAnonViewerKey } from '../../lib/listingStats.ts';
import { createDbRateLimiter } from '../rateLimit.ts';

const createListingSchema = z.object({
  title: z.string().min(3).max(160),
  categoryId: z.string().min(1).max(60),
  city: z.string().min(1).max(60),
  neighborhood: z.string().min(1).max(80),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  description: z.string().min(1).max(3000),
  brand: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  condition: z.enum(['نو', 'در حد نو', 'کارکرده تمیز', 'خوب']).default('در حد نو'),
  priceDaily: z.number().int().positive(),
  priceWeekly: z.number().int().positive().optional(),
  priceMonthly: z.number().int().positive().optional(),
  deposit: z.number().int().min(0).default(0),
  minDays: z.number().int().min(1).default(1),
  maxDays: z.number().int().min(1).default(30),
  deliveryAvailable: z.boolean().default(false),
  pickupAvailable: z.boolean().default(true),
  images: z.array(z.string()).default([]),
  hasVideo: z.boolean().default(false),
  artType: z.string().default('camera'),
  rules: z.array(z.string()).default([]),
  requiredDocs: z.string().default('کارت ملی هوشمند'),
  cancellationPolicy: z.string().default('لغو رایگان تا ۲۴ ساعت قبل از تحویل'),
  specs: z
    .array(
      z.object({
        label: z.string().trim().max(80),
        value: z.string().trim().max(240),
      })
    )
    .max(30)
    .default([]),
  guaranteeType: z.string().max(120).optional(),
  lateFeeMultiplier: z.number().min(1).max(3).optional(),
  itemDeclaredValue: z.number().int().min(0).optional(),
});

const reportSchema = z.object({
  reportType: z.enum(['listing', 'user', 'dispute']),
  targetRef: z.string().max(160).optional(),
  description: z.string().min(5).max(2000),
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
});

const updateListingSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(1).max(3000).optional(),
  priceDaily: z.number().int().positive().optional(),
  deposit: z.number().int().min(0).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  neighborhood: z.string().trim().min(2).max(80).optional(),
  status: z.enum(['active', 'paused']).optional(),
});

/**
 * Listing management (create/edit/delete, reviews, favorites) and safety
 * reports. Extracted from server.ts during the monolith split.
 */
export function registerListingsRoutes(app: Express): void {
  const reportLimiter = createDbRateLimiter(
    'report',
    10,
    15 * 60_000,
    'تعداد پیام یا گزارش ارسالی در بازه کوتاه بیش از حد مجاز است.'
  );
  const listingViewLimiter = createDbRateLimiter(
    'listing_view',
    120,
    60_000,
    'تعداد بازدید ثبت‌شده در بازه کوتاه بیش از حد مجاز است.'
  );

  app.post('/api/safety-reports', reportLimiter, optionalAuth, async (req: AuthRequest, res) => {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات گزارش ناقص یا نامعتبر است.' });
      return;
    }
    try {
      let reporterId: number | null = null;
      if (req.user) {
        const user = await getOrCreateUser(
          req.user.uid,
          req.user.email ?? '',
          req.user.name,
          req.user.phone
        );
        reporterId = user.id;
      }
      const created = await createSafetyReportRecord(reporterId, parsed.data);
      res.status(201).json({ report: created });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'ثبت گزارش ناموفق بود.'),
      });
    }
  });

  // Melipayamak Mobile OTP Authentication Endpoints
  app.post('/api/listings', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createListingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات آگهی نامعتبر است.', issues: parsed.error.issues });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const created = await createListingRecord(user.id, parsed.data);
      res.status(201).json({
        id: String(created.id),
        status: created.status,
        order: created.order ?? null,
        listing: created,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'BLACKLISTED') {
        res.status(403).json({ error: 'حساب شما به دلیل مسدودی در لیست سیاه مجاز به ثبت آگهی نیست.' });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت آگهی') });
    }
  });

  app.get('/api/me/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const reports = await getUserSafetyReports(user.id);
      res.json({ reports });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت گزارش‌ها') });
    }
  });

  app.patch('/api/listings/:id', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    const parsed = updateListingSchema.safeParse(req.body);
    if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'اطلاعات ویرایش آگهی نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const updated = await updateListingForOwner(listingId, user.id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'آگهی یافت نشد یا دسترسی ویرایش ندارید.' });
        return;
      }
      res.json({ listing: updated });
    } catch (error) {
      if (error instanceof ListingEditLimitError) {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ویرایش آگهی') });
    }
  });

  // Listing view tracking (owner dashboard statistics). Optional auth:
  // signed-in viewers dedup by user id, guests by IP+UA hash; the owner
  // and duplicate same-day views are accepted but not counted.
  app.post('/api/listings/:id/view', listingViewLimiter, optionalAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(404).json({ error: 'این آگهی یافت نشد.' });
      return;
    }
    try {
      const userId =
        req.user?.userId ??
        (req.user?.uid ? await findUserIdByUid(req.user.uid) : null) ??
        null;
      const result = await recordListingView({
        listingId,
        userId,
        anonKey: userId
          ? undefined
          : buildAnonViewerKey(req.ip ?? '', String(req.headers['user-agent'] ?? '')),
      });
      if (result.reason === 'not_found') {
        res.status(404).json({ error: 'این آگهی یافت نشد.' });
        return;
      }
      res.json({ ok: true, counted: result.counted, reason: result.reason });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت بازدید آگهی') });
    }
  });

  app.post('/api/listings/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    const parsed = reviewSchema.safeParse(req.body);
    if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'امتیاز (۱ تا ۵) و متن نظر (حداقل ۵ حرف) الزامی است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const result = await createReviewRecord(
        listingId,
        { id: user.id, fullName: user.fullName, avatarInitials: user.avatarInitials },
        parsed.data
      );
      if (!result) {
        res.status(404).json({ error: 'آگهی موردنظر یافت نشد.' });
        return;
      }
      res.status(201).json(result);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ثبت نظر') });
    }
  });

  app.delete('/api/listings/:id', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه آگهی نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const deleted = await deleteListingForOwner(listingId, user.id);
      if (!deleted) {
        res.status(404).json({ error: 'آگهی یافت نشد یا دسترسی حذف ندارید.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در حذف آگهی') });
    }
  });

  app.post('/api/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.body?.listingId);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه کالا نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const result = await toggleFavoriteRecord(user.id, listingId);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در تغییر نشان‌شده') });
    }
  });
}
