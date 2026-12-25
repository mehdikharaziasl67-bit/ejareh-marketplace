'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Client-only lazy wrappers for the legacy views, mirroring the legacy
 * App.tsx code-splitting. `ssr: false` keeps these interactive,
 * auth/data-driven views out of the server bundle; the app shell shows
 * its loading skeleton while the chunk loads.
 */
function ViewFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6">
      <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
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

const loading = () => <ViewFallback />;

/**
 * Chunk loaders registered by view name. The app shell warms the chunks of
 * the main menu views right after first paint (preloadViewChunks), so
 * client-side navigation renders with no skeleton flash — JS only, no data
 * fetch and no server round trip.
 */
const chunkLoaders: Record<string, () => Promise<unknown>> = {};

function lazyView<P extends object>(
  load: () => Promise<{ [key: string]: ComponentType<P> }>,
  exportName: string,
) {
  chunkLoaders[exportName] = load;
  return dynamic(() => load().then((m) => m[exportName] as ComponentType<P>), {
    ssr: false,
    loading,
  });
}

/** Warm view chunks (JS only) so later in-app navigation is instant. */
export function preloadViewChunks(exportNames: readonly string[]) {
  for (const name of exportNames) {
    const load = chunkLoaders[name];
    if (load) void load().catch(() => undefined);
  }
}

export const HomeView = lazyView(
  () => import('@shared/components/views/HomeView'),
  'HomeView',
);
export const SearchResultsView = lazyView(
  () => import('@shared/components/views/SearchResultsView'),
  'SearchResultsView',
);
export const ProductDetailView = lazyView(
  () => import('@shared/components/views/ProductDetailView'),
  'ProductDetailView',
);
export const ListingWizardView = lazyView(
  () => import('@shared/components/views/ListingWizardView'),
  'ListingWizardView',
);
export const DashboardView = lazyView(
  () => import('@shared/components/views/DashboardView'),
  'DashboardView',
);
export const MessagesView = lazyView(
  () => import('@shared/components/views/MessagesView'),
  'MessagesView',
);
export const TrustSafetyView = lazyView(
  () => import('@shared/components/views/TrustSafetyView'),
  'TrustSafetyView',
);
export const GuidesView = lazyView(
  () => import('@shared/components/views/GuidesView'),
  'GuidesView',
);
export const LegalAndInfoView = lazyView(
  () => import('@shared/components/views/LegalAndInfoView'),
  'LegalAndInfoView',
);
export const AdminConsoleView = lazyView(
  () => import('@shared/components/views/AdminConsoleView'),
  'AdminConsoleView',
);
export const ConceptComparisonView = lazyView(
  () => import('@shared/components/views/ConceptComparisonView'),
  'ConceptComparisonView',
);
