'use client';

import type { ReactNode } from 'react';
import { AppLoadingSkeleton, useAppShell } from '@/components/app-frame';

/**
 * Logged-in sections share the single root-layout AppFrame (shell state
 * persists across all navigation, like the legacy SPA). This gate only
 * shows the legacy bootstrap skeleton while the shell data loads.
 */
export default function ShellLayout({ children }: { children: ReactNode }) {
  const shell = useAppShell();
  return shell.loading ? <AppLoadingSkeleton /> : <>{children}</>;
}
