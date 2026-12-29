import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Admin console: keep it out of search indexes entirely.
export const metadata: Metadata = {
  title: 'مدیریت',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
