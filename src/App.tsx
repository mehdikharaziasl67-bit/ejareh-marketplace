import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { X } from 'lucide-react';
import {
  INITIAL_LISTINGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_REQUESTS,
  INITIAL_THREADS,
  OWNERS as SEED_OWNERS,
} from './data/mockData';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  apiCreateListing,
  apiCreateRentalRequest,
  apiMarkNotificationsRead,
  apiOpenConversation,
  apiSendMessage,
  apiToggleFavorite,
  apiUpdateRequestStatus,
  fetchCurrentUserData,
  fetchMarketplace,
} from './lib/api.ts';
import type {
  AppView,
  CategoryId,
  DesignConcept,
  Listing,
  MessageThread,
  NotificationItem,
  OwnerProfile,
  RentalRequest,
  UserRole,
} from './types/marketplace';
import { toPersianDigits } from './utils/format';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { MobilePrototypeFrame } from './components/mobile/MobilePrototypeFrame';
import { ConceptComparisonView } from './components/views/ConceptComparisonView';
import { DashboardView } from './components/views/DashboardView';
import { HomeView } from './components/views/HomeView';
import { ListingWizardView } from './components/views/ListingWizardView';
import { MessagesView } from './components/views/MessagesView';
import { ProductDetailView } from './components/views/ProductDetailView';
import { SearchResultsView } from './components/views/SearchResultsView';
import { TrustSafetyView } from './components/views/TrustSafetyView';

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [concept, setConcept] = useState<DesignConcept>('hybrid');
  const [darkMode, setDarkMode] = useState(false);
  const [role, setRole] = useState<UserRole>('renter');
  const [mobilePreview, setMobilePreview] = useState(false);

  const [listings, setListings] = useState<Listing[]>(INITIAL_LISTINGS);
  const [owners, setOwners] = useState<Record<string, OwnerProfile>>(SEED_OWNERS);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [requests, setRequests] = useState<RentalRequest[]>(INITIAL_REQUESTS);
  const [threads, setThreads] = useState<MessageThread[]>(INITIAL_THREADS);
  const [activeThreadId, setActiveThreadId] = useState<string>(INITIAL_THREADS[0].id);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [notifOpen, setNotifOpen] = useState(false);
  const [authUser, setAuthUser] = useState<{ id?: string; fullName: string; email: string } | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  // Search params state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<CategoryId | 'all'>('all');
  const [searchCity, setSearchCity] = useState('همه شهرها');
  const [selectedListingId, setSelectedListingId] = useState<string>(INITIAL_LISTINGS[0].id);

  // Toast message
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Load public marketplace data from PostgreSQL backend
  const reloadMarketplace = async () => {
    try {
      const data = await fetchMarketplace();
      if (data.listings.length > 0) {
        setListings(data.listings);
        setOwners(data.owners);
        setSelectedListingId((prev) =>
          data.listings.some((l) => l.id === prev) ? prev : data.listings[0].id
        );
      }
      setApiError(null);
    } catch (err) {
      console.error('Failed to load marketplace from API:', err);
      setApiError(
        err instanceof Error ? err.message : 'دریافت اطلاعات از سرور با خطا مواجه شد.'
      );
    }
  };

  useEffect(() => {
    void reloadMarketplace();
  }, []);

  // Subscribe to Firebase Auth and sync user data with PostgreSQL
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setAuthUser(null);
        return;
      }
      try {
        const data = await fetchCurrentUserData();
        setAuthUser({ id: data.user.id, fullName: data.user.fullName, email: data.user.email });
        setFavorites(data.favorites);
        setRequests(data.requests);
        setNotifications(data.notifications);
        if (data.conversations.length > 0) {
          setThreads(data.conversations);
          setActiveThreadId(data.conversations[0].id);
        }
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        setAuthUser({
          fullName: fbUser.displayName || fbUser.email?.split('@')[0] || 'کاربر',
          email: fbUser.email || '',
        });
      }
    });
    return () => unsubscribe();
  }, []);

  // Sync dark mode and concept attribute on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode || concept === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-concept', concept);
  }, [darkMode, concept]);

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      showToast('با موفقیت وارد حساب کاربری شدید.');
    } catch (err) {
      console.error('Google Sign-In failed:', err);
      showToast('ورود به حساب کاربری انجام نشد.');
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setAuthUser(null);
    setFavorites([]);
    setRequests(INITIAL_REQUESTS);
    setThreads(INITIAL_THREADS);
    setNotifications(INITIAL_NOTIFICATIONS);
    showToast('از حساب کاربری خارج شدید.');
  };

  const handleToggleDarkMode = () => {
    if (concept === 'dark') {
      setConcept('hybrid');
      setDarkMode(false);
      return;
    }
    setDarkMode((prev) => !prev);
  };

  const handleSelectConcept = (next: DesignConcept) => {
    setConcept(next);
    if (next === 'dark') {
      setDarkMode(true);
    } else if (next === 'classic') {
      setDarkMode(false);
    }
    showToast(
      next === 'classic'
        ? 'کانسپت A (کلاسیک مدرن) اعمال شد.'
        : next === 'dark'
        ? 'کانسپت B (تیره پرمیوم) اعمال شد.'
        : 'کانسپت C (ترکیبی مدرن) اعمال شد.'
    );
  };

  const navigate = (view: AppView) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleFavorite = async (id: string) => {
    if (authUser && /^\d+$/.test(id)) {
      try {
        const res = await apiToggleFavorite(id);
        setFavorites((prev) =>
          res.favorited ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)
        );
        showToast(res.favorited ? 'به نشان‌شده‌ها اضافه شد.' : 'از نشان‌شده‌ها حذف شد.');
        return;
      } catch {
        showToast('ذخیره نشان‌شده با خطا مواجه شد.');
        return;
      }
    }

    setFavorites((prev) => {
      const exists = prev.includes(id);
      showToast(exists ? 'از نشان‌شده‌ها حذف شد.' : 'به نشان‌شده‌ها اضافه شد.');
      return exists ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const handleSearchSubmit = (params: {
    query: string;
    categoryId: CategoryId | 'all';
    city: string;
  }) => {
    setSearchQuery(params.query);
    setSearchCategory(params.categoryId);
    setSearchCity(params.city);
    navigate('search');
  };

  const handleSelectListing = (id: string) => {
    setSelectedListingId(id);
    navigate('detail');
  };

  const handleStartChat = async (listing: Listing) => {
    if (authUser && /^\d+$/.test(listing.id)) {
      try {
        const data = await apiOpenConversation(listing.id);
        setThreads(data.conversations);
        setActiveThreadId(data.conversationId);
        navigate('messages');
        return;
      } catch (err) {
        console.error('Failed to open conversation:', err);
      }
    }

    const existing = threads.find((t) => t.listingId === listing.id);
    if (existing) {
      setActiveThreadId(existing.id);
      navigate('messages');
      return;
    }
    const owner = owners[listing.ownerId];
    const newThread: MessageThread = {
      id: `th-${Date.now()}`,
      listingId: listing.id,
      listingTitle: listing.title,
      listingPriceDaily: listing.priceDaily,
      listingImage: listing.images[0] || '',
      listingArtType: listing.artType,
      otherOwnerId: listing.ownerId,
      otherName: owner?.name ?? 'مالک کالا',
      otherInitials: owner?.avatarInitials ?? 'مک',
      otherVerified: owner?.verified ?? false,
      otherOnline: owner?.online ?? false,
      unreadCount: 0,
      lastMessageAt: 'همین الان',
      messages: [
        {
          id: `msg-${Date.now()}`,
          sender: 'other',
          text: 'سلام، برای سوال درباره شرایط اجاره و زمان تحویل در خدمتم.',
          timestamp: 'همین الان',
        },
      ],
    };
    setThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newThread.id);
    navigate('messages');
  };

  const handleSendMessage = async (
    threadId: string,
    payload: { text?: string; imageUrl?: string; isRentalShortcut?: boolean }
  ) => {
    if (authUser && /^\d+$/.test(threadId)) {
      try {
        await apiSendMessage(threadId, payload);
      } catch (err) {
        console.error('Message API error:', err);
        showToast('ارسال پیام با خطا مواجه شد.');
        return;
      }
    }

    const now = toPersianDigits(
      `${new Date().getHours().toString().padStart(2, '0')}:${new Date()
        .getMinutes()
        .toString()
        .padStart(2, '0')}`
    );
    setThreads((prev) =>
      prev.map((th) =>
        th.id === threadId
          ? {
              ...th,
              lastMessageAt: 'همین الان',
              unreadCount: 0,
              messages: [
                ...th.messages,
                {
                  id: `m-${Date.now()}`,
                  sender: 'me',
                  text: payload.text,
                  imageUrl: payload.imageUrl,
                  timestamp: now,
                  isRentalShortcut: payload.isRentalShortcut,
                },
              ],
            }
          : th
      )
    );
  };

  const handleCreateRequest = async (req: RentalRequest) => {
    if (authUser && /^\d+$/.test(req.listingId)) {
      try {
        await apiCreateRentalRequest({
          listingId: req.listingId,
          startDateLabel: req.startDateLabel,
          endDateLabel: req.endDateLabel,
          days: req.days,
        });
        const refreshed = await fetchCurrentUserData();
        setRequests(refreshed.requests);
        setNotifications(refreshed.notifications);
        showToast('درخواست اجاره شما با موفقیت ثبت شد.');
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'ثبت درخواست ناموفق بود.');
        return;
      }
    }

    setRequests((prev) => [req, ...prev]);
    setNotifications((prev) => [
      {
        id: `nt-${Date.now()}`,
        title: 'درخواست اجاره ثبت شد',
        description: `برای «${req.listingTitle}» از ${req.startDateLabel} تا ${req.endDateLabel}. (برای ذخیره دائمی وارد حساب شوید)`,
        timeAgo: 'همین الان',
        read: false,
        type: 'request',
      },
      ...prev,
    ]);
    showToast('برای ذخیره دائمی در حساب کاربری، وارد شوید.');
  };

  const handleUpdateRequestStatus = async (id: string, status: RentalRequest['status']) => {
    if (authUser && /^\d+$/.test(id)) {
      try {
        await apiUpdateRequestStatus(id, status);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.');
        return;
      }
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    showToast(`وضعیت درخواست به «${status}» تغییر کرد.`);
  };

  const handlePublishListing = async (newListing: Listing) => {
    if (authUser) {
      try {
        const res = await apiCreateListing({
          title: newListing.title,
          categoryId: newListing.categoryId,
          city: newListing.city,
          neighborhood: newListing.neighborhood,
          description: newListing.description,
          brand: newListing.brand,
          model: newListing.model,
          condition: newListing.condition,
          priceDaily: newListing.priceDaily,
          priceWeekly: newListing.priceWeekly,
          priceMonthly: newListing.priceMonthly,
          deposit: newListing.deposit,
          minDays: newListing.minDays,
          maxDays: newListing.maxDays,
          deliveryAvailable: newListing.deliveryAvailable,
          pickupAvailable: newListing.pickupAvailable,
          images: newListing.images,
          hasVideo: Boolean(newListing.hasVideo),
          artType: newListing.artType || 'camera',
          rules: newListing.rules,
          requiredDocs: newListing.requiredDocs,
          cancellationPolicy: newListing.cancellationPolicy,
          specs: newListing.specs,
        });
        await reloadMarketplace();
        setSelectedListingId(res.id);
        showToast('آگهی جدید شما ثبت و منتشر شد.');
        navigate('detail');
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'ثبت آگهی ناموفق بود.');
        return;
      }
    }

    setListings((prev) => [newListing, ...prev]);
    setSelectedListingId(newListing.id);
    showToast('آگهی به صورت موقت نمایش داده شد. برای ذخیره دائمی وارد شوید.');
    navigate('detail');
  };

  const handleMarkAllRead = async () => {
    if (authUser) {
      try {
        await apiMarkNotificationsRead();
      } catch {
        // ignore transient error
      }
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) ?? listings[0],
    [listings, selectedListingId]
  );

  const similarListings = useMemo(
    () =>
      listings.filter(
        (l) => l.id !== selectedListing.id && l.categoryId === selectedListing.categoryId
      ).length > 0
        ? listings.filter(
            (l) => l.id !== selectedListing.id && l.categoryId === selectedListing.categoryId
          )
        : listings.filter((l) => l.id !== selectedListing.id),
    [listings, selectedListing]
  );

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  const unreadMessages = threads.reduce((acc, t) => acc + t.unreadCount, 0);

  const renderActiveView = (compactMobile: boolean) => {
    switch (currentView) {
      case 'concepts':
        return (
          <ConceptComparisonView
            activeConcept={concept}
            onSelectConcept={handleSelectConcept}
            sampleListing={listings[0]}
            onOpenMarketplace={() => navigate('home')}
          />
        );
      case 'search':
        return (
          <SearchResultsView
            key={`${searchQuery}-${searchCategory}-${searchCity}`}
            listings={listings}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            initialQuery={searchQuery}
            initialCategory={searchCategory}
            initialCity={searchCity}
            concept={concept}
            compactMobile={compactMobile}
          />
        );
      case 'detail':
        return (
          <ProductDetailView
            listing={selectedListing}
            owner={owners[selectedListing.ownerId]}
            similarListings={similarListings}
            owners={owners}
            isFavorite={favorites.includes(selectedListing.id)}
            onToggleFavorite={handleToggleFavorite}
            onBack={() => navigate('search')}
            onSelectListing={handleSelectListing}
            onStartChat={handleStartChat}
            onCreateRequest={handleCreateRequest}
            onReportListing={() => navigate('safety')}
            concept={concept}
            compactMobile={compactMobile}
          />
        );
      case 'wizard':
        return (
          <ListingWizardView
            onPublish={handlePublishListing}
            onCancel={() => navigate('home')}
            compactMobile={compactMobile}
          />
        );
      case 'dashboard':
        return (
          <DashboardView
            role={role}
            onToggleRole={setRole}
            listings={listings}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            requests={requests}
            onUpdateRequestStatus={handleUpdateRequestStatus}
            notifications={notifications}
            onMarkAllRead={handleMarkAllRead}
            onOpenWizard={() => navigate('wizard')}
            onOpenSafety={() => navigate('safety')}
            onOpenMessages={() => navigate('messages')}
            darkMode={darkMode || concept === 'dark'}
            onToggleDarkMode={handleToggleDarkMode}
            concept={concept}
            compactMobile={compactMobile}
            authUser={authUser}
          />
        );
      case 'messages':
        return (
          <MessagesView
            threads={threads}
            activeThreadId={activeThreadId}
            onSelectThread={(id) => {
              setActiveThreadId(id);
              setThreads((prev) =>
                prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t))
              );
            }}
            onSendMessage={handleSendMessage}
            onOpenListing={handleSelectListing}
            compactMobile={compactMobile}
          />
        );
      case 'safety':
        return <TrustSafetyView />;
      default:
        return (
          <HomeView
            listings={listings}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            onSearchSubmit={handleSearchSubmit}
            onOpenWizard={() => navigate('wizard')}
            onOpenConcepts={() => navigate('concepts')}
            onOpenSafety={() => navigate('safety')}
            concept={concept}
            role={role}
            onToggleRole={setRole}
            compactMobile={compactMobile}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--app-bg)] text-[var(--app-text)] transition-colors duration-200">
      <Header
        currentView={currentView}
        onNavigate={navigate}
        concept={concept}
        darkMode={darkMode || concept === 'dark'}
        onToggleDarkMode={handleToggleDarkMode}
        role={role}
        onToggleRole={setRole}
        unreadNotifications={unreadNotifications}
        unreadMessages={unreadMessages}
        favoriteCount={favorites.length}
        mobilePreview={mobilePreview}
        onToggleMobilePreview={() => setMobilePreview((prev) => !prev)}
        onOpenNotifications={() => setNotifOpen(true)}
        authUser={authUser}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {apiError && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 px-4 py-2 text-xs text-amber-900 dark:text-amber-300 text-center">
          {apiError}
        </div>
      )}

      <main className="flex-1 w-full">
        {mobilePreview ? (
          <MobilePrototypeFrame
            currentView={currentView}
            onNavigate={navigate}
            unreadMessages={unreadMessages}
            unreadNotifications={unreadNotifications}
            onOpenNotifications={() => setNotifOpen(true)}
            onExitPreview={() => setMobilePreview(false)}
          >
            {renderActiveView(true)}
          </MobilePrototypeFrame>
        ) : (
          renderActiveView(false)
        )}
      </main>

      {!mobilePreview && <Footer onNavigate={navigate} />}

      {!mobilePreview && currentView !== 'detail' && (
        <MobileBottomNav
          currentView={currentView}
          onNavigate={navigate}
          unreadMessages={unreadMessages}
        />
      )}

      {/* Notifications Slide-Over Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-sm h-full bg-white dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-[#1E293B] flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-bold text-sm">اعلان‌ها</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                >
                  خواندن همه
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="بستن"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((nt) => (
                <div
                  key={nt.id}
                  className={`p-4 space-y-1.5 ${
                    nt.read ? 'opacity-70' : 'bg-teal-50/40 dark:bg-teal-950/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-sm font-semibold">{nt.title}</strong>
                    <span className="text-[11px] text-slate-500 shrink-0">{nt.timeAgo}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {nt.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-xs font-semibold shadow-lg whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
