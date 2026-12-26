'use client';

import { LegalShellPage } from '@/components/shell-pages';

/**
 * Route entry point. The view itself lives in the shared shell module so
 * in-app navigation can render it directly from shell state (see
 * ActiveShellView) without a server round trip; this page keeps the URL
 * working for hard loads and crawlers.
 */
export default function ContactPage() {
  return <LegalShellPage mode='contact' />;
}
