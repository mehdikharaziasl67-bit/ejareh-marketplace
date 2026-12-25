'use client';

import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLoadingSkeleton, useAppShell } from './app-frame';
import {
  ConceptComparisonView,
  GuidesView,
  HomeView,
  ProductDetailView,
  SearchResultsView,
} from './views/dynamic';
import { apiRequestExtension, fetchCurrentUserData } from '@shared/lib/api.ts';
import { toPersianDigits } from '@shared/utils/format.ts';

/**
 * Inner pages rendered inside AppFrame on the public URLs (/, /search,
 * /category/[id], /city/[city], /listing/[id], /guides,
 * /guides/[slug]). The legacy hook parses the URL into shell state on
 * mount and on soft navigation, so these components mostly mirror the
 * legacy App.tsx renderActiveView cases with context-provided props.
 */

export function HomeShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  if (shell.currentView === 'concepts') {
    return shell.listings[0] ? (
      <ConceptComparisonView
        activeConcept={shell.concept}
        onSelectConcept={shell.handleSelectConcept}
        sampleListing={shell.listings[0]}
        onOpenMarketplace={() => shell.navigate('home')}
      />
    ) : null;
  }

  return (
    <HomeView
      categories={shell.categories}
      listings={shell.listings}
      totalListings={shell.marketplaceTotal}
      owners={shell.owners}
      favorites={shell.favorites}
      onToggleFavorite={shell.handleToggleFavorite}
      onSelectListing={shell.handleSelectListing}
      onSearchSubmit={shell.handleSearchSubmit}
      onOpenWizard={() => shell.navigate('wizard')}
      onOpenGuides={() => shell.navigate('guides')}
      onOpenSafety={() => shell.navigate('safety')}
      concept={shell.concept}
      role={shell.role}
      onToggleRole={shell.handleToggleRole}
      compactMobile={false}
      heroTitle={shell.cmsData?.settings.heroTitle}
      heroSubtitle={shell.cmsData?.settings.heroSubtitle}
    />
  );
}

export function SearchShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <SearchResultsView
      key={`${shell.searchQuery}-${shell.searchCategory}-${shell.searchCity}`}
      categories={shell.categories}
      owners={shell.owners}
      favorites={shell.favorites}
      onToggleFavorite={shell.handleToggleFavorite}
      onSelectListing={shell.handleSelectListing}
      onCacheListing={shell.handleCacheListing}
      initialQuery={shell.searchQuery}
      initialCategory={shell.searchCategory}
      initialCity={shell.searchCity}
      concept={shell.concept}
      compactMobile={false}
    />
  );
}

export function ListingShellPage({ id }: { id: string }) {
  const shell = useAppShell();
  const { selectedListing, selectedListingId } = shell;

  useEffect(() => {
    if (/^\d+$/.test(id) && selectedListingId !== id) {
      void shell.handleSelectListing(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, selectedListingId]);

  if (shell.loading) return <AppLoadingSkeleton />;

  if (!selectedListing || selectedListing.id !== id) {
    if (selectedListingId === id) {
      return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="h-96 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <p className="text-xl font-bold text-neutral-800">این آگهی یافت نشد</p>
        <p className="mt-2 text-sm leading-7 text-neutral-500">
          ممکن است آگهی حذف شده باشد یا پیوند آن ناپایدار باشد.
        </p>
        <button
          type="button"
          onClick={() => shell.navigate('search')}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700"
        >
          <ArrowRight className="h-4 w-4" />
          بازگشت به نتایج جستجو
        </button>
      </div>
    );
  }

  return (
    <ProductDetailView
      listing={selectedListing}
      owner={shell.owners[selectedListing.ownerId]}
      similarListings={shell.similarListings}
      owners={shell.owners}
      favorites={shell.favorites}
      isFavorite={shell.favorites.includes(selectedListing.id)}
      onToggleFavorite={shell.handleToggleFavorite}
      onBack={() => shell.navigate('search')}
      onSelectListing={shell.handleSelectListing}
      onStartChat={shell.handleStartChat}
      onCreateRequest={shell.handleCreateRequest}
      userRequests={shell.requests}
      onExtendExistingRequest={async (requestId, extraDays) => {
        await apiRequestExtension(requestId, { action: 'request', extraDays });
        const refreshed = await fetchCurrentUserData();
        shell.setRequests(refreshed.requests);
        shell.setNotifications(refreshed.notifications);
        shell.showToast(`درخواست تمدید ${toPersianDigits(extraDays)} روزه با موفقیت ثبت شد.`);
      }}
      onCreateReview={shell.handleCreateReview}
      onReportListing={() => {
        shell.setReportTargetRef(`${selectedListing.title} (کد ${selectedListing.id})`);
        shell.navigate('safety');
      }}
      authUser={shell.authUser}
      onRequestLogin={() => shell.setAuthModalOpen(true)}
      concept={shell.concept}
      compactMobile={false}
    />
  );
}

export function GuidesShellPage({ slug }: { slug?: string | null }) {
  const shell = useAppShell();
  const { activeGuideSlug } = shell;

  useEffect(() => {
    if (slug !== undefined && activeGuideSlug !== slug) {
      shell.setActiveGuideSlug(slug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, activeGuideSlug]);

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <GuidesView
      activeSlug={activeGuideSlug ?? undefined}
      guides={shell.cmsData?.guides}
      onSelectGuide={(nextSlug) => {
        shell.setActiveGuideSlug(nextSlug);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      onBrowseCategory={(catId) =>
        shell.handleSearchSubmit({ query: '', categoryId: catId, city: 'همه شهرها' })
      }
      onOpenWizard={() => shell.navigate('wizard')}
    />
  );
}
