import type { MetadataRoute } from 'next';
import { getSitemapRefs } from '@shared/db/repository.ts';
import { CITIES } from '@shared/constants/marketplace.ts';
import { getSiteBaseUrl } from '../lib/site';
import { loadPublishedGuides } from '../lib/guides';

// Sitemap is generated from live data on each request (same content as the
// legacy Express /sitemap.xml, minus not-yet-ported static pages).
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteBaseUrl();
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/search`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/guides`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/safety`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const guides = await loadPublishedGuides();
  for (const guide of guides) {
    entries.push({
      url: `${baseUrl}/guides/${encodeURIComponent(guide.slug)}`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    });
  }

  for (const city of CITIES) {
    if (city === 'همه شهرها') continue;
    entries.push({
      url: `${baseUrl}/city/${encodeURIComponent(city)}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    });
  }

  try {
    // ID-only refs: sitemap generation must not load full listing rows.
    const refs = await getSitemapRefs();
    for (const categoryId of refs.categoryIds) {
      entries.push({
        url: `${baseUrl}/category/${encodeURIComponent(categoryId)}`,
        lastModified: now,
        changeFrequency: 'daily',
        priority: 0.8,
      });
    }
    for (const ref of refs.listings) {
      entries.push({
        url: `${baseUrl}/listing/${encodeURIComponent(ref.id)}`,
        lastModified: ref.updatedAt,
        changeFrequency: 'weekly',
        priority: 0.9,
      });
    }
    for (const combo of refs.combos) {
      entries.push({
        url: `${baseUrl}/rent/${encodeURIComponent(combo.categoryId)}/${encodeURIComponent(combo.city)}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }
  } catch {
    // DB unreachable: return the static entries only.
  }

  return entries;
}
