import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Private messaging area: keep it out of search indexes entirely.
export const metadata: Metadata = {
  title: 'پیام‌ها',
  robots: { index: false, follow: false },
};

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return children;
}
