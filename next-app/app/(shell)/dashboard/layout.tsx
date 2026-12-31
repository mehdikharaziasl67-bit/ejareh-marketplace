import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Private account area: keep it out of search indexes entirely.
export const metadata: Metadata = {
  title: 'حساب کاربری',
  robots: { index: false, follow: false },
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return children;
}
