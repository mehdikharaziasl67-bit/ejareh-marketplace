import crypto from 'crypto';
import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  addMessageRecord,
  consumeValidOtpChallenge,
  createListingRecord,
  createOtpChallenge,
  createRentalRequestRecord,
  createReviewRecord,
  createSafetyReportRecord,
  createUserSession,
  deleteListingForOwner,
  deleteOtpChallenge,
  getFavoriteListingIds,
  getLatestOtpForPhone,
  getListingDetailData,
  getMarketplaceData,
  getOrCreateConversationRecord,
  getOrCreateUser,
  getUserConversations,
  getUserNotifications,
  getUserRequestsAndNotifications,
  getUserSafetyReports,
  markAllNotificationsRead,
  markNotificationReadAuthorized,
  revokeAllUserSessionsForUser,
  revokeUserSessionByHash,
  toggleFavoriteRecord,
  updateListingForOwner,
  updateRequestStatusAuthorized,
  updateUserProfile,
} from './src/db/repository.ts';
import {
  assertJwtSecretConfigured,
  hashOtpCode,
  verifyOtpHash,
} from './src/lib/jwt.ts';
import {
  clearSessionCookie,
  generateSessionToken,
  getSessionTokenFromRequest,
  hashSessionToken,
  isValidCsrfRequest,
  SESSION_TTL_MS,
  setSessionCookie,
} from './src/lib/session.ts';
import {
  getSmsTemplatesStatus,
  isMelipayamakConfigured,
  normalizeIranPhone,
  sendMelipayamakOtp,
} from './src/lib/melipayamak.ts';
import {
  createAdminDiscountCode,
  deleteAdminDiscountCode,
  getPublicPromoCodes,
  listAdminDiscountCodes,
  listAdminSmsLogs,
  processPendingSmsQueue,
  sendEmergencySmsToPhone,
  sendPreExpiryRenewalReminders,
  toggleAdminDiscountCode,
  validateAndComputeDiscount,
} from './src/db/promoAndSmsRepo.ts';
import { isUserAdmin, requireAdmin } from './src/lib/admin.ts';
import { sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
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
  attachGatewayAuthority,
  createPromotionOrPackageOrder,
  createRenterReviewRecord,
  expireStaleListings,
  getAdminDashboardData,
  getMonetizationSettingsRow,
  getOrderByIdForUser,
  getOrderForGatewayCallback,
  getUserOrdersAndListings,
  handleRequestExtension,
  markGatewayOrderFailed,
  saveRequestHandover,
  sendReturnReminder,
  settleGatewayOrderAtomically,
  submitOrderTrackingRef,
  submitUserKyc,
  updateMonetizationSettingsRow,
} from './src/db/trustAndRevenueRepo.ts';
import {
  createSiteGuide,
  createSiteRule,
  deleteSiteGuide,
  deleteSiteRule,
  getAdminCmsPayload,
  getPublicCmsPayload,
  updateSiteGuide,
  updateSiteRule,
  updateSiteSettingsRow,
} from './src/db/cmsRepo.ts';
import {
  getConfiguredGateways,
  initiateGatewayPayment,
  verifyGatewayPayment,
  type PaymentGatewayProvider,
} from './src/lib/paymentGateways.ts';
import { isValidIranianNationalCode, normalizeDigits } from './src/utils/nationalCode.ts';
import { RENTAL_GUIDES } from './src/constants/guides.ts';
import { CITIES } from './src/constants/marketplace.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

const reportSchema = z.object({
  reportType: z.enum(['listing', 'user', 'dispute']),
  targetRef: z.string().max(160).optional(),
  description: z.string().min(5).max(2000),
});

const messageSchema = z.object({
  text: z.string().max(2000).optional(),
  imageUrl: z.string().max(460000).optional(),
  isRentalShortcut: z.boolean().optional(),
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

const otpRequestSchema = z.object({
  phone: z.string().min(8).max(20),
});

const otpVerifySchema = z.object({
  phone: z.string().min(8).max(20),
  code: z.string().min(4).max(10),
  clientPlatform: z.enum(['web', 'mobile']).optional(),
});

// --- CORS allowlist -------------------------------------------------------
// Never reflect arbitrary Origin values with credentials: only origins that
// are explicitly configured (CORS_ALLOWED_ORIGINS / APP_URL), same-origin
// requests, and — outside production — local/preview hosts are allowed.
function getConfiguredCorsOrigins(): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw: string) => {
    const value = raw.trim().replace(/\/$/, '');
    if (!value) return;
    try {
      origins.add(new URL(value).origin);
    } catch {
      origins.add(value);
    }
  };
  (process.env.CORS_ALLOWED_ORIGINS || '').split(',').forEach(addOrigin);
  if (process.env.APP_URL) addOrigin(process.env.APP_URL);
  return origins;
}

function isCorsOriginAllowed(origin: string, host: string | undefined): boolean {
  if (getConfiguredCorsOrigins().has(origin)) return true;
  try {
    const parsed = new URL(origin);
    if (host && parsed.host === host) return true;
    if (process.env.NODE_ENV !== 'production') {
      const hostname = parsed.hostname.toLowerCase();
      if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
      if (hostname.endsWith('.e2b.app')) return true;
    }
  } catch {
    return false;
  }
  return false;
}

// --- Safe client error messages ------------------------------------------
// Route handlers must never leak raw internal error text (PostgreSQL/driver
// messages, stack details, internal codes) to clients. Domain errors thrown
// by the repository layer with fully Persian/Arabic user-facing messages are
// safe to show; anything else is logged server-side and replaced with the
// generic Persian fallback message for that endpoint.
const SAFE_CLIENT_ERROR_PATTERN = /^[\u0600-\u06FF0-9\s\u200C«».,;:!?؟()\/\-—–·]+$/u;
function getSafeClientErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message.length > 0 && message.length <= 300 && SAFE_CLIENT_ERROR_PATTERN.test(message)) {
      return message;
    }
  }
  console.error('[api] returning generic 500 to client; internal error:', error);
  return fallback;
}

async function startServer() {
  // Fail fast in production without a stable JWT_SECRET (see src/lib/jwt.ts).
  assertJwtSecretConfigured();
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // CORS for the web app and native/hybrid mobile apps sharing this backend.
    // Credentialed cross-origin browser requests are allowed only from
    // allowlisted origins (CORS_ALLOWED_ORIGINS / APP_URL / same-origin).
    // Requests without an Origin header (native apps, curl, same-origin
    // navigation) do not need CORS headers and are unaffected.
    if (req.path.startsWith('/api/')) {
      res.setHeader('Vary', 'Origin');
      const origin = req.headers.origin;
      if (origin && isCorsOriginAllowed(origin, req.headers.host)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Client-Platform, X-Requested-With, Accept'
      );
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });
  // 5mb accommodates base64 photos: handover allows 6 photos x 460k chars
  // (~2.8MB) and listing creation up to 8 images x 450k (~3.6MB), plus JSON overhead.
  app.use(express.json({ limit: '5mb' }));

  // Lightweight zero-dependency IP rate limiter for sensitive endpoints
  const createRateLimiter = (maxRequests: number, windowMs: number, message: string) => {
    const hits = new Map<string, { count: number; resetAt: number }>();
    const cleanup = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(key);
      }
    }, Math.min(windowMs, 5 * 60_000));
    cleanup.unref?.();

    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      const current = hits.get(ip);
      if (!current || current.resetAt <= now) {
        hits.set(ip, { count: 1, resetAt: now + windowMs });
        next();
        return;
      }
      if (current.count >= maxRequests) {
        res.status(429).json({ error: message });
        return;
      }
      current.count += 1;
      next();
    };
  };

  const otpRequestLimiter = createRateLimiter(
    8,
    15 * 60_000,
    'تعداد درخواست کد تأیید بیش از حد مجاز است؛ لطفاً چند دقیقه دیگر تلاش کنید.'
  );
  const otpVerifyLimiter = createRateLimiter(
    15,
    15 * 60_000,
    'تعداد تلاش برای بررسی کد تأیید زیاد است؛ لطفاً کمی صبر کنید.'
  );
  const reportLimiter = createRateLimiter(
    10,
    15 * 60_000,
    'تعداد پیام یا گزارش ارسالی در بازه کوتاه بیش از حد مجاز است.'
  );
  const paymentInitLimiter = createRateLimiter(
    15,
    10 * 60_000,
    'تعداد درخواست اتصال به درگاه زیاد است؛ لطفاً کمی صبر کنید.'
  );
  const trackingSubmitLimiter = createRateLimiter(
    8,
    15 * 60_000,
    'تعداد تلاش ثبت کد پیگیری کارت‌به‌کارت در ۱۵ دقیقه بیش از حد مجاز است؛ لطفاً کمی صبر کنید.'
  );

  // Public Marketplace Endpoints (Health probe includes live PostgreSQL check; ?strict=1 returns 503 when DB is unreachable)
  app.get('/api/health', async (req, res) => {
    const strict = req.query.strict === '1';
    try {
      await db.execute(sql`SELECT 1`);
      res.json({ ok: true, db: 'connected' });
    } catch {
      res.status(strict ? 503 : 200).json({ ok: !strict, db: 'unreachable' });
    }
  });

  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const getPublicBaseUrl = (req: express.Request) => {
    const configured = process.env.APP_URL?.trim();
    if (configured) return configured.replace(/\/+$/, '');
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol;
    const host = req.get('host') || 'localhost:3000';
    return `${proto}://${host}`.replace(/\/+$/, '');
  };

  app.get('/robots.txt', (req, res) => {
    const baseUrl = getPublicBaseUrl(req);
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /admin',
      'Disallow: /dashboard',
      'Disallow: /messages',
      'Disallow: /wizard',
      `Sitemap: ${baseUrl}/sitemap.xml`,
    ];
    res.type('text/plain; charset=utf-8').send(lines.join('\n') + '\n');
  });

  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = getPublicBaseUrl(req);
      const today = new Date().toISOString().split('T')[0];
      const urls: { loc: string; priority: string; changefreq: string }[] = [
        { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily' },
        { loc: `${baseUrl}/search`, priority: '0.9', changefreq: 'daily' },
        { loc: `${baseUrl}/guides`, priority: '0.8', changefreq: 'weekly' },
        { loc: `${baseUrl}/safety`, priority: '0.7', changefreq: 'monthly' },
        { loc: `${baseUrl}/terms`, priority: '0.5', changefreq: 'monthly' },
        { loc: `${baseUrl}/privacy`, priority: '0.5', changefreq: 'monthly' },
        { loc: `${baseUrl}/contact`, priority: '0.6', changefreq: 'monthly' },
      ];

      let sitemapGuideSlugs = RENTAL_GUIDES.map((g) => g.slug);
      try {
        const cms = await getPublicCmsPayload();
        sitemapGuideSlugs = cms.guides.map((g) => g.slug);
      } catch {
        // Fallback to static RENTAL_GUIDES if CMS query fails
      }

      for (const slug of sitemapGuideSlugs) {
        urls.push({
          loc: `${baseUrl}/guides/${encodeURIComponent(slug)}`,
          priority: '0.8',
          changefreq: 'monthly',
        });
      }

      for (const city of CITIES) {
        if (city === 'همه شهرها') continue;
        urls.push({
          loc: `${baseUrl}/city/${encodeURIComponent(city)}`,
          priority: '0.7',
          changefreq: 'daily',
        });
      }

      try {
        const market = await getMarketplaceData();
        for (const cat of market.categories) {
          urls.push({
            loc: `${baseUrl}/category/${encodeURIComponent(cat.id)}`,
            priority: '0.8',
            changefreq: 'daily',
          });
        }
        for (const listing of market.listings) {
          urls.push({
            loc: `${baseUrl}/listing/${encodeURIComponent(listing.id)}`,
            priority: '0.9',
            changefreq: 'weekly',
          });
        }
      } catch (err) {
        console.error('Sitemap DB fetch warning:', err);
      }

      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
          (u) =>
            `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        ),
        '</urlset>',
      ].join('\n');

      res.type('application/xml; charset=utf-8').send(xml);
    } catch (error) {
      console.error('Sitemap generation failed:', error);
      res.status(500).type('text/plain; charset=utf-8').send('Failed to generate sitemap');
    }
  });

  app.get('/api/marketplace', async (req, res) => {
    try {
      const parseIntParam = (value: unknown): number | undefined => {
        if (typeof value !== 'string' || value.trim() === '') return undefined;
        const parsed = Number(value);
        return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
      };
      const strParam = (value: unknown): string | undefined =>
        typeof value === 'string' && value.trim() !== '' ? value : undefined;

      const page = parseIntParam(req.query['page']);
      const limitRaw = parseIntParam(req.query['limit']);
      const paginated = page !== undefined || limitRaw !== undefined;
      const sort = (['newest', 'cheapest', 'popular', 'highest-rated'] as const).find(
        (s) => s === strParam(req.query['sort'])
      );

      const idsRaw = strParam(req.query['ids']);
      const ids = idsRaw
        ? idsRaw
            .split(',')
            .map((part) => Number(part.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
            .slice(0, 100)
        : undefined;

      const data = await getMarketplaceData({
        q: strParam(req.query['q']),
        category: strParam(req.query['category']),
        city: strParam(req.query['city']),
        maxPrice: parseIntParam(req.query['maxPrice']),
        maxDeposit: parseIntParam(req.query['maxDeposit']),
        verifiedOnly: req.query['verifiedOnly'] === '1' || req.query['verifiedOnly'] === 'true',
        condition: strParam(req.query['condition']),
        rentalUnit: strParam(req.query['rentalUnit']),
        sort,
        page,
        limit: limitRaw !== undefined ? Math.min(100, Math.max(1, limitRaw)) : undefined,
        ids: ids && ids.length > 0 ? ids : undefined,
        ownerId: parseIntParam(req.query['ownerId']),
        excludeId: parseIntParam(req.query['excludeId']),
        // Showcase (demo data) is included for the legacy bare call and when
        // explicitly requested, but skipped on paginated/search requests.
        includeShowcase: req.query['showcase'] === '1' || (!paginated && req.query['showcase'] !== '0'),
      });
      res.json(data);
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطای سرور در دریافت اطلاعات بازار'),
      });
    }
  });

  app.get('/api/listings/:id', async (req, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(404).json({ error: 'این آگهی یافت نشد.' });
        return;
      }
      const data = await getListingDetailData(id);
      if (!data) {
        res.status(404).json({ error: 'این آگهی یافت نشد.' });
        return;
      }
      res.json(data);
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطای سرور در دریافت اطلاعات آگهی'),
      });
    }
  });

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
  app.post('/api/auth/otp/request', otpRequestLimiter, async (req, res) => {
    const parsed = otpRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شماره موبایل واردشده نامعتبر است.' });
      return;
    }

    const phone = normalizeIranPhone(parsed.data.phone);
    if (!phone) {
      res.status(400).json({ error: 'لطفاً یک شماره موبایل معتبر ایرانی (مثل 09123456789) وارد کنید.' });
      return;
    }

    if (!isMelipayamakConfigured()) {
      res.status(503).json({
        error:
          'سرویس پیامکی ملی‌پیامک هنوز پیکربندی نشده است. لطفاً اطلاعات ملی‌پیامک را در بخش تنظیمات محرمانه (Secrets) سرور وارد کنید.',
      });
      return;
    }

    try {
      const latest = await getLatestOtpForPhone(phone);
      const cooldownMs = 60 * 1000;
      if (latest) {
        const elapsed = Date.now() - latest.createdAt.getTime();
        if (elapsed >= 0 && elapsed < cooldownMs) {
          const retryAfterSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
          res.status(429).json({
            error: `لطفاً ${retryAfterSeconds} ثانیه دیگر برای ارسال مجدد کد صبر کنید.`,
            retryAfterSeconds,
          });
          return;
        }
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashOtpCode(phone, code);
      const expiresAt = new Date(Date.now() + 2 * 60 * 1000);

      const challenge = await createOtpChallenge(phone, codeHash, expiresAt);

      try {
        await sendMelipayamakOtp(phone, code);
      } catch (smsError) {
        await deleteOtpChallenge(challenge.id);
        console.error('OTP SMS delivery failed:', smsError instanceof Error ? smsError.message : smsError);
        res.status(502).json({
          error: 'ارسال پیامک از طریق ملی‌پیامک انجام نشد. لطفاً اطلاعات پنل یا موجودی پیامک را بررسی کنید.',
        });
        return;
      }

      res.json({
        ok: true,
        phone,
        expiresInSeconds: 120,
        resendAfterSeconds: 60,
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در ثبت درخواست کد تایید'),
      });
    }
  });

  app.post('/api/auth/otp/verify', otpVerifyLimiter, async (req, res) => {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات ورود ناقص است.' });
      return;
    }

    const phone = normalizeIranPhone(parsed.data.phone);
    const code = normalizeDigits(parsed.data.code);
    if (!phone || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد تایید ۶ رقمی نامعتبر است.' });
      return;
    }

    try {
      const result = await consumeValidOtpChallenge(phone, (storedHash) =>
        verifyOtpHash(phone, code, storedHash)
      );

      if (result === 'NOT_FOUND') {
        res.status(400).json({ error: 'کد تایید فعالی برای این شماره یافت نشد. دوباره درخواست دهید.' });
        return;
      }
      if (result === 'EXPIRED') {
        res.status(400).json({ error: 'کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید.' });
        return;
      }
      if (result === 'MAX_ATTEMPTS') {
        res.status(429).json({
          error: 'تعداد تلاش‌های اشتباه بیش از حد مجاز بوده است. لطفاً کد جدید دریافت کنید.',
        });
        return;
      }
      if (result === 'INVALID') {
        res.status(401).json({ error: 'کد تایید واردشده صحیح نیست.' });
        return;
      }

      const uid = `phone:${phone}`;
      const user = await getOrCreateUser(uid, '', `کاربر ${phone.slice(-4)}`, phone);

      // Create a 14-day revocable opaque session; store only SHA-256 hash in PostgreSQL
      const rawSessionToken = generateSessionToken();
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await createUserSession(
        user.id,
        hashSessionToken(rawSessionToken),
        expiresAt,
        req.headers['user-agent']
      );
      setSessionCookie(res, rawSessionToken);

      const isMobileClient =
        parsed.data.clientPlatform === 'mobile' ||
        String(req.headers['x-client-platform'] ?? '').toLowerCase() === 'mobile';

      res.json({
        ...(isMobileClient
          ? {
              sessionToken: rawSessionToken,
              expiresAt: expiresAt.toISOString(),
            }
          : {}),
        user: {
          id: String(user.id),
          uid: user.uid,
          email: user.email,
          phone: user.phone ?? phone,
          fullName: user.fullName,
          avatarInitials: user.avatarInitials,
          city: user.city,
          role: user.role,
          verified: user.verified,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در تایید کد ورود'),
      });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
    const cookieToken = getSessionTokenFromRequest(req);
    if (!bearerToken && cookieToken && !isValidCsrfRequest(req)) {
      res.status(403).json({ error: 'درخواست خروج نامعتبر است.' });
      return;
    }
    try {
      if (bearerToken && !bearerToken.includes('.')) {
        await revokeUserSessionByHash(hashSessionToken(bearerToken));
      }
      if (cookieToken) {
        await revokeUserSessionByHash(hashSessionToken(cookieToken));
      }
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در خروج از حساب کاربری'),
      });
    }
  });

  app.post('/api/auth/logout-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      await revokeAllUserSessionsForUser(user.id);
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در خروج از همه دستگاه‌ها'),
      });
    }
  });

  // Authenticated Endpoints (Protected by OTP HS256 JWT or Firebase ID Token)
  app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? '',
        req.user!.name,
        req.user!.phone
      );
      const [favorites, dashboard, conversations, adminFlag] = await Promise.all([
        getFavoriteListingIds(user.id),
        getUserRequestsAndNotifications(user.id),
        getUserConversations(user.id),
        isUserAdmin(req.user!),
      ]);
      res.json({
        user: {
          id: String(user.id),
          uid: user.uid,
          email: user.email,
          phone: user.phone ?? undefined,
          fullName: user.fullName,
          avatarInitials: user.avatarInitials,
          city: user.city,
          role: user.role,
          verified: user.verified,
          isAdmin: adminFlag,
          kycStatus: user.kycStatus,
          isBlacklisted: user.isBlacklisted,
          renterRating: user.renterRating,
          renterReviewCount: user.renterReviewCount,
          monetizationPlan: user.monetizationPlan,
          adCreditBalance: user.adCreditBalance,
          smsOptIn: user.smsOptIn,
        },
        favorites,
        requests: dashboard.requests,
        notifications: dashboard.notifications,
        conversations,
      });
    } catch (error) {
      res.status(500).json({
        error: getSafeClientErrorMessage(error, 'خطا در همگام‌سازی حساب کاربری'),
      });
    }
  });

  app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      email: z.string().trim().email().max(120).or(z.literal('')).optional(),
      city: z.string().trim().min(2).max(60).optional(),
      role: z.enum(['renter', 'owner']).optional(),
      smsOptIn: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'اطلاعات پروفایل نامعتبر است.' });
      return;
    }
    try {
      const updated = await updateUserProfile(req.user!.uid, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
        return;
      }
      res.json({
        user: {
          id: String(updated.id),
          uid: updated.uid,
          email: updated.email,
          phone: updated.phone ?? undefined,
          fullName: updated.fullName,
          avatarInitials: updated.avatarInitials,
          city: updated.city,
          role: updated.role,
          verified: updated.verified,
          smsOptIn: updated.smsOptIn,
        },
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در بروزرسانی پروفایل') });
    }
  });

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
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در ویرایش آگهی') });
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

  // Public Monetization Tariffs (safe non-secret pricing info)
  app.get('/api/monetization/settings', async (_req, res) => {
    try {
      const s = await getMonetizationSettingsRow();
      res.json({
        settings: {
          itemListingFee: Number(s.itemListingFee),
          shortStayListingFee: Number(s.shortStayListingFee),
          longTermListingFee: Number(s.longTermListingFee),
          ladderFee: Number(s.ladderFee),
          pelleFee: Number(s.pelleFee),
          pelleDays: s.pelleDays,
          urgentFee: Number(s.urgentFee),
          renewFee: Number(s.renewFee),
          proPackagePrice: Number(s.proPackagePrice),
          agencyPackagePrice: Number(s.agencyPackagePrice),
          listingValidityDays: s.listingValidityDays,
          reminderDaysBeforeExpiry: s.reminderDaysBeforeExpiry,
          smsNotificationsEnabled: s.smsNotificationsEnabled,
          welcomeCreditAmount: s.welcomeCreditAmount,
          firstListingFree: s.firstListingFree,
          requirePaymentBeforePublish: s.requirePaymentBeforePublish,
          requireAdminApproval: s.requireAdminApproval,
          gatewayMode: s.gatewayMode,
          manualCardNumber: s.manualCardNumber,
          manualAccountOwner: s.manualAccountOwner,
          configuredGateways: getConfiguredGateways(),
        },
      });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت تعرفه‌ها') });
    }
  });

  // Public active promotional incentive codes (no private codes exposed)
  app.get('/api/promos/active', async (_req, res) => {
    try {
      const promos = await getPublicPromoCodes();
      res.json({ promos });
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت طرح‌های تشویقی') });
    }
  });

  // Public CMS Content (Hero copy, announcements, support info, active rules, published guides)
  app.get('/api/cms', async (_req, res) => {
    try {
      const payload = await getPublicCmsPayload();
      res.json(payload);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت محتوای سایت') });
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
  app.get('/api/me/billing', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const data = await getUserOrdersAndListings(user.id);
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: getSafeClientErrorMessage(error, 'خطا در دریافت سوابق مالی') });
    }
  });

  app.post('/api/billing/validate-coupon', requireAuth, async (req: AuthRequest, res) => {
    const schema = z.object({
      code: z.string().trim().min(3).max(32),
      orderType: z.enum(['listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'کد تخفیف یا نوع سفارش نامعتبر است.' });
      return;
    }
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name, req.user!.phone);
      const s = await getMonetizationSettingsRow();
      const baseAmount =
        parsed.data.orderType === 'ladder'
          ? Number(s.ladderFee)
          : parsed.data.orderType === 'pelle'
          ? Number(s.pelleFee)
          : parsed.data.orderType === 'urgent'
          ? Number(s.urgentFee)
          : parsed.data.orderType === 'renew'
          ? Number(s.renewFee)
          : parsed.data.orderType === 'package_pro'
          ? Number(s.proPackagePrice)
          : parsed.data.orderType === 'package_agency'
          ? Number(s.agencyPackagePrice)
          : Number(s.itemListingFee);
      const result = await validateAndComputeDiscount(
        user.id,
        parsed.data.code,
        parsed.data.orderType,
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
      trackingRef: z.string().max(80).optional(),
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
      if (error instanceof Error && error.message === 'LISTING_NOT_FOUND') {
        res.status(404).json({ error: 'آگهی یافت نشد یا متعلق به شما نیست.' });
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
      provider: z.enum(['zarinpal', 'zibal']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'شناسه سفارش یا درگاه انتخابی نامعتبر است.' });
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
      const chosenProvider: PaymentGatewayProvider | null =
        parsed.data.provider ??
        (settings.gatewayMode === 'zarinpal' || settings.gatewayMode === 'zibal'
          ? settings.gatewayMode
          : null);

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

      await attachGatewayAuthority(order.id, initResult.trackingId);
      res.json({
        provider: chosenProvider,
        trackingId: initResult.trackingId,
        redirectUrl: initResult.redirectUrl,
      });
    } catch (error) {
      const code = getSafeClientErrorMessage(error, '');
      if (code === 'GATEWAY_NOT_CONFIGURED') {
        res.status(503).json({ error: 'کد مرچنت درگاه روی سرور تنظیم نشده است.' });
        return;
      }
      if (code === 'GATEWAY_INIT_FAILED' || code === 'GATEWAY_INVALID_REDIRECT') {
        res.status(502).json({ error: 'پاسخ معتبری از درگاه بانکی دریافت نشد؛ لطفاً دوباره تلاش کنید.' });
        return;
      }
      res.status(500).json({ error: 'خطا در اتصال به درگاه پرداخت آنلاین.' });
    }
  });

  app.get('/api/payments/callback/:provider', async (req, res) => {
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
      pelleDays: z.number().int().min(1).max(30).optional(),
      urgentFee: z.number().int().min(0).max(10_000_000).optional(),
      renewFee: z.number().int().min(0).max(10_000_000).optional(),
      proPackagePrice: z.number().int().min(0).max(50_000_000).optional(),
      agencyPackagePrice: z.number().int().min(0).max(100_000_000).optional(),
      listingValidityDays: z.number().int().min(7).max(365).optional(),
      reminderDaysBeforeExpiry: z.number().int().min(1).max(14).optional(),
      smsNotificationsEnabled: z.boolean().optional(),
      welcomeCreditAmount: z.number().int().min(0).max(20).optional(),
      firstListingFree: z.boolean().optional(),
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
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Ejareh server listening on http://0.0.0.0:${port}`);
  });

  // Automatically send pre-expiry reminders & expire stale listings on boot and every 6 hours
  const runExpirySweep = () => {
    sendPreExpiryRenewalReminders()
      .then((res) => {
        if (res.reminded > 0) console.log(`Sent ${res.reminded} pre-expiry renewal reminder(s).`);
      })
      .catch((err) => console.error('Renewal reminder sweep error:', err));
    expireStaleListings()
      .then((count) => {
        if (count > 0) console.log(`Expired ${count} stale listing(s).`);
      })
      .catch((err) => console.error('Expiry sweep error:', err));
  };
  const initialExpiryTimer = setTimeout(runExpirySweep, 10_000);
  initialExpiryTimer.unref?.();
  const periodicExpiryTimer = setInterval(runExpirySweep, 6 * 60 * 60_000);
  periodicExpiryTimer.unref?.();

  // Retry queued SMS deliveries (crash/transient-failure recovery) every 5 minutes
  const runSmsQueueSweep = () => {
    processPendingSmsQueue()
      .then((res) => {
        if (res.processed > 0) console.log(`Processed ${res.processed} queued SMS (${res.sent} sent).`);
      })
      .catch((err) => console.error('SMS queue sweep error:', err));
  };
  const initialSmsTimer = setTimeout(runSmsQueueSweep, 15_000);
  initialSmsTimer.unref?.();
  const periodicSmsTimer = setInterval(runSmsQueueSweep, 5 * 60_000);
  periodicSmsTimer.unref?.();

  // Graceful shutdown for Docker / PaaS / systemd restarts
  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down gracefully...`);
    clearTimeout(initialExpiryTimer);
    clearInterval(periodicExpiryTimer);
    clearTimeout(initialSmsTimer);
    clearInterval(periodicSmsTimer);
    server.close(() => {
      process.exit(0);
    });
    server.closeAllConnections?.();
    setTimeout(() => process.exit(0), 2_000).unref?.();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
