import type { Express } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  findUserIdByUid,
  getListingDetailData,
  getMarketplaceData,
  getSitemapRefs,
} from '../../db/repository.ts';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { getPublicCmsPayload } from '../../db/cmsRepo.ts';
import { getPublicPromoCodes } from '../../db/promoAndSmsRepo.ts';
import { getMonetizationSettingsRow } from '../../db/trustAndRevenueRepo.ts';
import { getConfiguredGateways } from '../../lib/paymentGateways.ts';
import { getSafeClientErrorMessage } from '../../lib/httpErrors.ts';
import { getPublicBaseUrl } from '../../lib/publicUrl.ts';
import { RENTAL_GUIDES } from '../../constants/guides.ts';
import { CITIES } from '../../constants/marketplace.ts';

/**
 * Public (unauthenticated) endpoints: health, SEO files, marketplace
 * browsing/search, tariffs, promos and CMS content.
 * Extracted from server.ts during the monolith split; behaviour unchanged.
 */
export function registerPublicRoutes(app: Express): void {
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
      const urls: { loc: string; priority: string; changefreq: string; lastmod?: string }[] = [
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
        // ID-only refs: sitemap generation must not load full listing rows.
        const refs = await getSitemapRefs();
        for (const categoryId of refs.categoryIds) {
          urls.push({
            loc: `${baseUrl}/category/${encodeURIComponent(categoryId)}`,
            priority: '0.8',
            changefreq: 'daily',
          });
        }
        for (const ref of refs.listings) {
          urls.push({
            loc: `${baseUrl}/listing/${encodeURIComponent(ref.id)}`,
            priority: '0.9',
            changefreq: 'weekly',
            lastmod: ref.updatedAt.toISOString().split('T')[0],
          });
        }
        for (const combo of refs.combos) {
          urls.push({
            loc: `${baseUrl}/rent/${encodeURIComponent(combo.categoryId)}/${encodeURIComponent(combo.city)}`,
            priority: '0.8',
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
            `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod ?? today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
        ),
        '</urlset>',
      ].join('\n');

      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('application/xml; charset=utf-8').send(xml);
    } catch (error) {
      console.error('Sitemap generation failed:', error);
      res.status(500).type('text/plain; charset=utf-8').send('Failed to generate sitemap');
    }
  });

  app.get('/api/marketplace', optionalAuth, async (req: AuthRequest, res) => {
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
      const sort = (
        [
          'priority',
          'urgent',
          'pelle',
          'ladder',
          'newest',
          'cheapest',
          'popular',
          'highest-rated',
        ] as const
      ).find((s) => s === strParam(req.query['sort']));

      const idsRaw = strParam(req.query['ids']);
      const ids = idsRaw
        ? idsRaw
            .split(',')
            .map((part) => Number(part.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
            .slice(0, 100)
        : undefined;

      // Signed-in owners don't see their own ads in public browse/search.
      const viewerId =
        req.user?.userId ??
        (req.user?.uid ? await findUserIdByUid(req.user.uid) : null) ??
        undefined;

      const data = await getMarketplaceData({
        excludeOwnerId: viewerId,
        q: strParam(req.query['q']),
        category: strParam(req.query['category']),
        city: strParam(req.query['city']),
        nearby: req.query['nearby'] === '1',
        maxPrice: parseIntParam(req.query['maxPrice']),
        maxDeposit: parseIntParam(req.query['maxDeposit']),
        verifiedOnly: req.query['verifiedOnly'] === '1' || req.query['verifiedOnly'] === 'true',
        condition: strParam(req.query['condition']),
        rentalUnit: strParam(req.query['rentalUnit']),
        availableDate: strParam(req.query['availableDate']),
        sort,
        page,
        limit: limitRaw !== undefined ? Math.min(100, Math.max(1, limitRaw)) : undefined,
        ids: ids && ids.length > 0 ? ids : undefined,
        ownerId: parseIntParam(req.query['ownerId']),
        excludeId: parseIntParam(req.query['excludeId']),
        light: req.query['light'] === '1',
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
          proPackageListings: s.proPackageListings ?? 10,
          agencyPackageListings: s.agencyPackageListings ?? 35,
          listingValidityDays: s.listingValidityDays,
          reminderDaysBeforeExpiry: s.reminderDaysBeforeExpiry,
          smsNotificationsEnabled: s.smsNotificationsEnabled,
          welcomeCreditAmount: s.welcomeCreditAmount,
          firstListingFree: s.firstListingFree,
          freeListingDays: s.freeListingDays,
          freeListingMaxCount: s.freeListingMaxCount,
          freePelleDays: s.freePelleDays,
          freePellePerListingCount: s.freePellePerListingCount,
          freeLadderDays: s.freeLadderDays,
          freeLadderCount: s.freeLadderCount,
          freeUrgentDays: s.freeUrgentDays,
          freeUrgentCount: s.freeUrgentCount,
          freeRenewDays: s.freeRenewDays,
          freeRenewCount: s.freeRenewCount,
          freeApprovedRentalsPerMonth: s.freeApprovedRentalsPerMonth,
          rentalCommissionPercent: s.rentalCommissionPercent,
          renterCommissionPercent: s.renterCommissionPercent ?? 0,
          proCommissionPercent: s.proCommissionPercent ?? null,
          agencyCommissionPercent: s.agencyCommissionPercent ?? null,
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
}
