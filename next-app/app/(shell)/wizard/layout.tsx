import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// Listing creation flow: keep it out of search indexes entirely.
export const metadata: Metadata = {
  title: 'ثبت آگهی',
  robots: { index: false, follow: false },
};

export default function WizardLayout({ children }: { children: ReactNode }) {
  return children;
}
