'use client';

import { createContext, useContext } from 'react';
import type { AppShellValue } from './app-frame';

/**
 * Shell context + shared loading UI.
 *
 * These live in their own module (instead of app-frame.tsx) so the view
 * modules can consume the shell without importing the shell component
 * itself: app-frame imports the views, so the views importing app-frame
 * back would be a runtime import cycle. `AppShellValue` is a type-only
 * import and is erased at compile time.
 */
export const AppShellContext = createContext<AppShellValue | null>(null);

export function useAppShell(): AppShellValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used within AppFrame');
  }
  return ctx;
}

/** Full-page skeleton shown while the shell bootstrap data is loading. */
export function AppLoadingSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
      <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

/** Shown while a lazily-loaded view chunk is fetching. */
export function ViewLoadingFallback() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16"
      role="status"
      aria-live="polite"
    >
      <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mt-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
          />
        ))}
      </div>
      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        در حال بارگذاری…
      </p>
    </div>
  );
}
