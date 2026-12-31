import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '../lib/site';

// Mirrors the legacy Express /robots.txt rules (src/server/routes/public.ts).
// Force dynamic so APP_URL is read per-request instead of baked at build time.
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/admin', '/dashboard', '/messages', '/wizard', '/search?'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
