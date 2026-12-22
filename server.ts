import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addMessageRecord,
  createListingRecord,
  createRentalRequestRecord,
  createSafetyReportRecord,
  deleteListingForOwner,
  getFavoriteListingIds,
  getMarketplaceData,
  getOrCreateConversationRecord,
  getOrCreateUser,
  getUserConversations,
  getUserRequestsAndNotifications,
  markAllNotificationsRead,
  toggleFavoriteRecord,
  updateRequestStatusAuthorized,
  updateUserProfile,
} from './src/db/repository.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const createListingSchema = z.object({
  title: z.string().min(3).max(160),
  categoryId: z.string().min(1).max(60),
  city: z.string().min(1).max(60),
  neighborhood: z.string().min(1).max(80),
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
  specs: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
});

const createRequestSchema = z.object({
  listingId: z.coerce.number().int().positive(),
  startDateLabel: z.string().min(1).max(40),
  endDateLabel: z.string().min(1).max(40),
  days: z.number().int().min(1).max(365),
  notes: z.string().max(500).optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['در انتظار تایید', 'تایید شده', 'در حال اجاره', 'پایان‌یافته', 'لغو شده']),
});

const reportSchema = z.object({
  reportType: z.enum(['listing', 'user', 'dispute']),
  targetRef: z.string().max(160).optional(),
  description: z.string().min(5).max(2000),
});

const messageSchema = z.object({
  text: z.string().max(2000).optional(),
  imageUrl: z.string().max(500).optional(),
  isRentalShortcut: z.boolean().optional(),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Public Marketplace Endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/marketplace', async (_req, res) => {
    try {
      const data = await getMarketplaceData();
      res.json(data);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'خطای سرور در دریافت اطلاعات بازار',
      });
    }
  });

  app.post('/api/safety-reports', async (req, res) => {
    const parsed = reportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات گزارش ناقص یا نامعتبر است.' });
      return;
    }
    try {
      const created = await createSafetyReportRecord(null, parsed.data);
      res.status(201).json({ report: created });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'ثبت گزارش ناموفق بود.',
      });
    }
  });

  // Authenticated Endpoints (Protected by Firebase ID Token verification)
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name
      );
      const [favorites, dashboard, conversations] = await Promise.all([
        getFavoriteListingIds(user.id),
        getUserRequestsAndNotifications(user.id),
        getUserConversations(user.id),
      ]);
      res.json({
        user: {
          id: String(user.id),
          uid: user.uid,
          email: user.email,
          fullName: user.fullName,
          avatarInitials: user.avatarInitials,
          city: user.city,
          role: user.role,
          verified: user.verified,
        },
        favorites,
        requests: dashboard.requests,
        notifications: dashboard.notifications,
        conversations,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'خطا در همگام‌سازی حساب کاربری',
      });
    }
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(100).optional(),
      city: z.string().min(2).max(60).optional(),
      role: z.enum(['renter', 'owner']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات پروفایل نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateUserProfile(req.user!.uid, parsed.data);
      res.json({ user: updated });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در بروزرسانی پروفایل' });
    }
  });

  app.post('/api/listings', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createListingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات آگهی نامعتبر است.', issues: parsed.error.issues });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const created = await createListingRecord(user.id, parsed.data);
      res.status(201).json({ id: String(created.id), listing: created });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در ثبت آگهی' });
    }
  });

  app.delete('/api/listings/:id', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.params.id);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه آگهی نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const deleted = await deleteListingForOwner(listingId, user.id);
      if (!deleted) {
        res.status(404).json({ error: 'آگهی یافت نشد یا دسترسی حذف ندارید.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در حذف آگهی' });
    }
  });

  app.post('/api/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.body?.listingId);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه کالا نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const result = await toggleFavoriteRecord(user.id, listingId);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در تغییر نشان‌شده' });
    }
  });

  app.post('/api/requests', requireAuth, async (req: AuthRequest, res) => {
    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات درخواست اجاره نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const created = await createRentalRequestRecord(user.id, parsed.data);
      if (!created) {
        res.status(404).json({ error: 'کالای موردنظر یافت نشد.' });
        return;
      }
      res.status(201).json({ request: created });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در ثبت درخواست اجاره' });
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
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const updated = await updateRequestStatusAuthorized(requestId, user.id, parsed.data.status);
      if (!updated) {
        res.status(404).json({ error: 'درخواست اجاره یافت نشد.' });
        return;
      }
      res.json({ request: updated });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN') {
        res.status(403).json({ error: 'شما اجازه تغییر وضعیت این درخواست را ندارید.' });
        return;
      }
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در تغییر وضعیت' });
    }
  });

  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      await markAllNotificationsRead(user.id);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در بروزرسانی اعلان‌ها' });
    }
  });

  app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
    const listingId = Number(req.body?.listingId);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'شناسه کالا نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
      const conv = await getOrCreateConversationRecord(user.id, listingId);
      if (!conv) {
        res.status(404).json({ error: 'کالا یافت نشد.' });
        return;
      }
      const list = await getUserConversations(user.id);
      res.json({ conversationId: String(conv.id), conversations: list });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در ایجاد گفتگو' });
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
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name);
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
      res.status(500).json({ error: error instanceof Error ? error.message : 'خطا در ارسال پیام' });
    }
  });

  // Dev Vite middleware or Production static build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Ejareh server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
