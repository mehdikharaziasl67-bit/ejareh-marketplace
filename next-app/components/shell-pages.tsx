'use client';

import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLoadingSkeleton, useAppShell } from './shell-context';
import { formatCityList } from '@shared/lib/searchCity.ts';
import {
  AdminConsoleView,
  ConceptComparisonView,
  DashboardView,
  GuidesView,
  HomeView,
  LegalAndInfoView,
  MessagesView,
  ListingWizardView,
  ProductDetailView,
  SearchResultsView,
  TrustSafetyView,
} from './views/dynamic';
import { apiFetchCms, apiMarkConversationRead, apiRequestExtension, fetchCurrentUserData } from '@shared/lib/api.ts';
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
      city={formatCityList(shell.homeCities)}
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
      // Remounts only on a fresh external search (session bump); returning
      // from a listing detail reuses the restored filter snapshot instead.
      key={shell.searchSession}
      categories={shell.categories}
      owners={shell.owners}
      favorites={shell.favorites}
      onToggleFavorite={shell.handleToggleFavorite}
      onSelectListing={shell.handleSelectListing}
      onCacheListing={shell.handleCacheListing}
      initialQuery={shell.searchQuery}
      initialCategory={shell.searchCategory}
      initialCity={shell.searchCity}
      initialRentalUnit={shell.searchAdvanced.rentalUnit}
      initialMaxPrice={shell.searchAdvanced.maxPrice}
      initialMaxDeposit={shell.searchAdvanced.maxDeposit}
      initialVerifiedOnly={shell.searchAdvanced.verifiedOnly}
      initialCondition={shell.searchAdvanced.condition}
      initialAvailableDate={shell.searchAdvanced.availableDate}
      initialSortBy={shell.searchAdvanced.sortBy}
      initialViewMode={shell.searchAdvanced.viewMode}
      initialPage={shell.searchAdvanced.page}
      onFiltersChange={shell.handleSearchFiltersChange}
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
      onOpenListingStats={() => {
        shell.setDashboardTab('stats');
        shell.navigate('dashboard');
      }}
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

export function DashboardShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <DashboardView
      role={shell.role}
      onToggleRole={shell.handleToggleRole}
      listings={shell.listings}
      owners={shell.owners}
      favorites={shell.favorites}
      onToggleFavorite={shell.handleToggleFavorite}
      onSelectListing={shell.handleSelectListing}
      onDeleteListing={shell.handleDeleteListing}
      onUpdateListing={shell.handleUpdateListing}
      requests={shell.requests}
      onUpdateRequestStatus={shell.handleUpdateRequestStatus}
      notifications={shell.notifications}
      onMarkAllRead={shell.handleMarkAllRead}
      onMarkNotificationRead={shell.handleMarkNotificationRead}
      onOpenWizard={() => shell.navigate('wizard')}
      onOpenSafety={() => shell.navigate('safety')}
      onOpenMessages={() => shell.navigate('messages')}
      onOpenAdmin={() => shell.navigate('admin')}
      monetizationSettings={shell.monetizationSettings}
      onRefreshUserData={shell.refreshUserData}
      onShowToast={shell.showToast}
      darkMode={shell.darkMode || shell.concept === 'dark'}
      onToggleDarkMode={shell.handleToggleDarkMode}
      concept={shell.concept}
      compactMobile={false}
      authUser={shell.authUser}
      activeTab={shell.dashboardTab}
      onTabChange={shell.setDashboardTab}
      onLogoutAll={shell.handleLogoutAll}
      onUpdateProfile={shell.handleUpdateProfile}
      billingFocusOrderCode={shell.billingFocusOrderCode}
      billingFallbackReason={shell.billingFallbackReason}
      onClearBillingFallback={() => {
        shell.setBillingFallbackReason(null);
        shell.setBillingFocusOrderCode(null);
      }}
      onOpenOrderPayment={(orderCode) => {
        shell.setBillingFocusOrderCode(orderCode);
        shell.setDashboardTab('billing');
      }}
    />
  );
}

export function MessagesShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <MessagesView
      threads={shell.threads}
      activeThreadId={shell.activeThreadId}
      onSelectThread={(id) => {
        shell.setActiveThreadId(id);
        shell.setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t)));
        if (shell.authUser && /^\d+$/.test(id)) {
          void apiMarkConversationRead(id).catch(() => undefined);
        }
      }}
      onSendMessage={shell.handleSendMessage}
      onOpenListing={shell.handleSelectListing}
      authUser={shell.authUser}
      compactMobile={false}
    />
  );
}

export function WizardShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <ListingWizardView
      categories={shell.categories}
      monetizationSettings={shell.monetizationSettings}
      onPublish={shell.handlePublishListing}
      onCancel={() => shell.navigate('home')}
      compactMobile={false}
    />
  );
}

export function AdminShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <AdminConsoleView
      onBack={() => shell.navigate('home')}
      onOpenListing={shell.handleSelectListing}
      onShowToast={shell.showToast}
      onSettingsUpdated={(next) => shell.setMonetizationSettings(next)}
      onMarketplaceChanged={() => {
        void shell.reloadMarketplace(false);
      }}
      onCmsUpdated={() => {
        void apiFetchCms()
          .then((next) => shell.setCmsData(next))
          .catch(() => undefined);
      }}
    />
  );
}

export function SafetyShellPage() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <TrustSafetyView
      authUser={shell.authUser}
      initialReportRef={shell.reportTargetRef}
      extraRules={shell.cmsData?.rules.filter((r) => r.section === 'safety')}
      onRequestLogin={() => shell.setAuthModalOpen(true)}
    />
  );
}

export function LegalShellPage({ mode }: { mode: 'terms' | 'privacy' | 'contact' }) {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  return (
    <LegalAndInfoView
      mode={mode}
      rules={shell.cmsData?.rules}
      settings={shell.cmsData?.settings}
      onNavigateTab={shell.navigate}
    />
  );
}

/**
 * Renders the view for the shell's current state. Used by the persistent
 * AppFrame for client-side navigation: menu clicks then swap views
 * synchronously from already-loaded data instead of waiting for a server
 * (RSC) round trip. Server-rendered routes stay the entry point for hard
 * loads and crawlers, so SEO HTML is unaffected.
 */
export function ActiveShellView() {
  const shell = useAppShell();

  if (shell.loading) return <AppLoadingSkeleton />;

  switch (shell.currentView) {
    case 'home':
    case 'concepts':
      return <HomeShellPage />;
    case 'search':
      return <SearchShellPage />;
    case 'detail':
      return <ListingShellPage id={shell.selectedListingId ?? shell.selectedListing?.id ?? ''} />;
    case 'guides':
      return <GuidesShellPage slug={shell.activeGuideSlug} />;
    case 'dashboard':
      return <DashboardShellPage />;
    case 'messages':
      return <MessagesShellPage />;
    case 'wizard':
      return <WizardShellPage />;
    case 'admin':
      return <AdminShellPage />;
    case 'safety':
      return <SafetyShellPage />;
    case 'terms':
      return <LegalShellPage mode="terms" />;
    case 'privacy':
      return <LegalShellPage mode="privacy" />;
    case 'contact':
      return <LegalShellPage mode="contact" />;
    default:
      return null;
  }
}
