import { AppFrame } from '@/components/app-frame';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SITE_NAME, DEFAULT_TITLE, DEFAULT_DESCRIPTION } from '@shared/utils/seo.ts';
import { getSiteBaseUrl } from '../lib/site';
// Shared design tokens/utilities with the legacy Vite app (Tailwind v4
// theme, CSS variables, fonts) so both frontends look identical.
import '../../src/index.css';

export const metadata: Metadata = {
  metadataBase: new URL(getSiteBaseUrl()),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: [
    'اجاره کالا',
    'اجاره تجهیزات',
    'اجاره ابزار',
    'اجاره وسایل',
    'بازار اجاره ایران',
    'اجاره روزانه',
    'اجاره ماهانه',
    'اجاره بدون واسطه',
  ],
  authors: [{ name: SITE_NAME }],
  alternates: { canonical: '/' },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // Set NEXT_PUBLIC_GOOGLE_VERIFICATION on the host to the token from
  // Google Search Console after claiming the property.
  ...(process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION } }
    : {}),
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: '/',
    siteName: SITE_NAME,
    locale: 'fa_IR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)] antialiased">
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@200;300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <AppFrame>{children}</AppFrame>
      </body>
    </html>
  );
}
