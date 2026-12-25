'use client';

import type { ReactNode } from 'react';
import { AppFrame } from '@/components/app-frame';

/**
 * Logged-in app sections share one AppFrame instance (legacy App.tsx
 * state machine: auth bootstrap, marketplace cache, threads, requests,
 * notifications, header/footer/drawers/modals) across soft navigation.
 */
export default function ShellLayout({ children }: { children: ReactNode }) {
  return <AppFrame>{children}</AppFrame>;
}
