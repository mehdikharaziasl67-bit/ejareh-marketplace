export const SITE_NAME = 'اجاره';
export const DEFAULT_TITLE = 'اجاره — بازار هوشمند اجاره کالا، تجهیزات و املاک';
export const DEFAULT_DESCRIPTION =
  'به‌جای خرید وسایل کم‌مصرف، هوشمندانه اجاره کنید! ثبت آگهی با مدل دیوار، کارمزد ۰٪ از اجاره‌گیرنده، رسید دیجیتال، عکس قبل و بعد از تحویل و تقویم کامل شمسی.';

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

export function updatePageSeo(params: {
  title?: string;
  description?: string;
  path?: string;
}) {
  if (typeof document === 'undefined') return;
  const fullTitle = params.title ? `${params.title} | ${SITE_NAME}` : DEFAULT_TITLE;
  const description = (params.description || DEFAULT_DESCRIPTION).slice(0, 160);
  const origin = window.location.origin;
  const canonicalUrl = `${origin}${params.path ?? window.location.pathname}`;

  document.title = fullTitle;
  setMetaTag('name', 'description', description);
  setMetaTag('property', 'og:title', fullTitle);
  setMetaTag('property', 'og:description', description);
  setMetaTag('property', 'og:url', canonicalUrl);
  setMetaTag('name', 'twitter:title', fullTitle);
  setMetaTag('name', 'twitter:description', description);

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);
}
