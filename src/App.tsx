import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, Check, ChevronLeft, X } from 'lucide-react';
import { formatCityList, resolveDefaultSearchCities, splitCityList } from './lib/searchCity.ts';
import {
  extractOrderCodeFromNotification,
  isPaymentActionNotification,
} from './lib/paymentReminderPolicy.ts';
import {
  apiCreateListing,
  apiCreateRentalRequest,
  apiCreateReview,
  apiDeleteListing,
  apiFetchCms,
  apiFetchMonetizationSettings,
  apiLogout,
  apiLogoutAll,
  apiMarkNotificationRead,
  apiMarkNotificationsRead,
  apiOpenConversation,
  apiRequestExtension,
  apiMarkConversationRead,
  apiSendMessage,
  apiToggleFavorite,
  apiUpdateListing,
  apiUpdateProfile,
  RentalCommissionPaymentError,
  apiUpdateRequestStatus,
  fetchCurrentUserData,
  fetchExistingCookieSession,
  fetchListingDetail,
  fetchMarketplace,
  type OtpVerifyResponse,
} from './lib/api.ts';
import { sortNotificationsForDisplay } from './lib/notificationsSort.ts';
import { AuthModal } from './components/auth/AuthModal';
import type {
  AppView,
  Category,
  CategoryId,
  DesignConcept,
  Listing,
  MessageThread,
  MonetizationSettings,
  NotificationItem,
  OwnerProfile,
  RentalRequest,
  SearchFiltersSnapshot,
  SiteCmsPayload,
  UserRole,
} from './types/marketplace';
import {
  DEFAULT_ADVANCED_SEARCH_FILTERS,
  isSameSearchFilters,
} from './types/marketplace';
import { RENTAL_GUIDES } from './constants/guides';
import { toPersianDigits } from './utils/format';
import { updatePageSeo } from './utils/seo';
import { installPersianFormValidation } from './lib/persianFormValidation';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { MobilePrototypeFrame } from './components/mobile/MobilePrototypeFrame';
import { HomeView } from './components/views/HomeView';
import type { DashTab } from './components/views/DashboardView';

// Route-level code splitting: every non-home view is loaded on demand so
// the initial bundle only carries the landing shell (HomeView stays eager
// for first paint). Lazy views suspend behind ViewLoadingFallback.
const AdminConsoleView = lazy(() =>
  import('./components/views/AdminConsoleView').then((m) => ({ default: m.AdminConsoleView }))
);
const ConceptComparisonView = lazy(() =>
  import('./components/views/ConceptComparisonView').then((m) => ({
    default: m.ConceptComparisonView,
  }))
);
const DashboardView = lazy(() =>
  import('./components/views/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const GuidesView = lazy(() =>
  import('./components/views/GuidesView').then((m) => ({ default: m.GuidesView }))
);
const LegalAndInfoView = lazy(() =>
  import('./components/views/LegalAndInfoView').then((m) => ({ default: m.LegalAndInfoView }))
);
const ListingWizardView = lazy(() =>
  import('./components/views/ListingWizardView').then((m) => ({ default: m.ListingWizardView }))
);
const MessagesView = lazy(() =>
  import('./components/views/MessagesView').then((m) => ({ default: m.MessagesView }))
);
const ProductDetailView = lazy(() =>
  import('./components/views/ProductDetailView').then((m) => ({ default: m.ProductDetailView }))
);
const SearchResultsView = lazy(() =>
  import('./components/views/SearchResultsView').then((m) => ({ default: m.SearchResultsView }))
);
const TrustSafetyView = lazy(() =>
  import('./components/views/TrustSafetyView').then((m) => ({ default: m.TrustSafetyView }))
);

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function parseRouteFromLocation(pathname: string, search: string): {
  view: AppView;
  listingId?: string;
  guideSlug?: string | null;
  query?: string;
  categoryId?: CategoryId | 'all';
  city?: string;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (clean === '/') return { view: 'home' };
  if (clean === '/search') {
    return {
      view: 'search',
      query: params.get('q') || '',
      categoryId: (params.get('cat') as CategoryId | 'all') || 'all',
      city: params.get('city') || 'همه شهرها',
    };
  }
  if (clean.startsWith('/city/')) {
    return {
      view: 'search',
      query: '',
      categoryId: 'all',
      city: safeDecode(clean.slice('/city/'.length)) || 'همه شهرها',
    };
  }
  if (clean.startsWith('/category/')) {
    return {
      view: 'search',
      query: '',
      categoryId: (safeDecode(clean.slice('/category/'.length)) as CategoryId) || 'all',
      city: 'همه شهرها',
    };
  }
  if (clean.startsWith('/listing/')) {
    return {
      view: 'detail',
      listingId: safeDecode(clean.slice('/listing/'.length)),
    };
  }
  if (clean === '/guides') return { view: 'guides', guideSlug: null };
  if (clean.startsWith('/guides/')) {
    return {
      view: 'guides',
      guideSlug: safeDecode(clean.slice('/guides/'.length)) || null,
    };
  }
  if (clean === '/safety') return { view: 'safety' };
  if (clean === '/terms') return { view: 'terms' };
  if (clean === '/privacy') return { view: 'privacy' };
  if (clean === '/contact') return { view: 'contact' };
  if (clean === '/wizard') return { view: 'wizard' };
  if (clean === '/dashboard') return { view: 'dashboard' };
  if (clean === '/messages') return { view: 'messages' };
  if (clean === '/admin') return { view: 'admin' };
  return { view: 'home' };
}

function buildPathForState(state: {
  view: AppView;
  listingId?: string;
  guideSlug?: string | null;
  query?: string;
  categoryId?: CategoryId | 'all';
  city?: string;
}): string {
  switch (state.view) {
    case 'home':
    case 'concepts':
      return '/';
    case 'search': {
      const q = state.query?.trim() || '';
      const cat = state.categoryId || 'all';
      const city = state.city || 'همه شهرها';
      if (!q && cat === 'all' && city !== 'همه شهرها') {
        return `/city/${encodeURIComponent(city)}`;
      }
      if (!q && cat !== 'all' && city === 'همه شهرها') {
        return `/category/${encodeURIComponent(cat)}`;
      }
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (cat !== 'all') params.set('cat', cat);
      if (city !== 'همه شهرها') params.set('city', city);
      const qs = params.toString();
      return qs ? `/search?${qs}` : '/search';
    }
    case 'detail':
      return state.listingId ? `/listing/${encodeURIComponent(state.listingId)}` : '/search';
    case 'guides':
      return state.guideSlug ? `/guides/${encodeURIComponent(state.guideSlug)}` : '/guides';
    case 'safety':
      return '/safety';
    case 'terms':
      return '/terms';
    case 'privacy':
      return '/privacy';
    case 'contact':
      return '/contact';
    case 'wizard':
      return '/wizard';
    case 'dashboard':
      return '/dashboard';
    case 'messages':
      return '/messages';
    case 'admin':
      return '/admin';
    default:
      return '/';
  }
}

/** Merge incoming listings into the known-listings cache (newest wins, deduped by id). */
function mergeListingsById(prev: Listing[], incoming: Listing[]): Listing[] {
  if (incoming.length === 0) return prev;
  const byId = new Map(prev.map((l) => [l.id, l]));
  for (const item of incoming) byId.set(item.id, item);
  return Array.from(byId.values());
}

/** Shown while a lazily-loaded view chunk is fetching. */
function ViewLoadingFallback() {
  return (
    <div
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16"
      role="status"
      aria-live="polite"
    >
      <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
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

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('home');
  const [dashboardTab, setDashboardTab] = useState<DashTab>('overview');
  const [billingFocusOrderCode, setBillingFocusOrderCode] = useState<string | null>(null);
  const [billingFallbackReason, setBillingFallbackReason] = useState<string | null>(null);
  const [concept, setConcept] = useState<DesignConcept>('hybrid');
  const [darkMode, setDarkMode] = useState(false);
  const [role, setRole] = useState<UserRole>('renter');
  const [mobilePreview, setMobilePreview] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [owners, setOwners] = useState<Record<string, OwnerProfile>>({});
  const [marketplaceTotal, setMarketplaceTotal] = useState(0);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [requests, setRequests] = useState<RentalRequest[]>([]);
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);

  useEffect(() => installPersianFormValidation(), []);
  const [authUser, setAuthUser] = useState<{
    id?: string;
    fullName: string;
    email: string;
    phone?: string;
    city?: string;
    avatarInitials?: string;
    verified?: boolean;
    isAdmin?: boolean;
    kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
    isBlacklisted?: boolean;
    renterRating?: number;
    renterReviewCount?: number;
    monetizationPlan?: 'free' | 'pro' | 'agency';
    adCreditBalance?: number;
    smsOptIn?: boolean;
    role?: UserRole;
  } | null>(null);
  const [monetizationSettings, setMonetizationSettings] = useState<MonetizationSettings | null>(null);
  const [cmsData, setCmsData] = useState<SiteCmsPayload | null>(null);
  const hasCookieSessionRef = useRef(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  // Search params state. `searchQuery/searchCategory/searchCity` mirror the
  // URL-facing subset; `searchAdvanced` + `searchFiltersRef` hold the full
  // in-session snapshot reported by SearchResultsView, so returning from a
  // listing detail («بازگشت به نتایج») restores the user's exact filters
  // instead of resetting them to whatever the URL path says.
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<CategoryId | 'all'>('all');
  const [searchCity, setSearchCity] = useState('همه شهرها');
  // City shown in the home hero selector: starts from the user's last choice
  // (or profile city on first login) and is saved for the next login.
  // Cities applied to listings and search (empty = all cities).
  const [homeCities, setHomeCities] = useState<string[]>([]);
  // Mirrors homeCities for callbacks that must read the latest value without re-binding.
  const homeCitiesRef = useRef<string[]>([]);
  const handleHomeCitiesChange = (cities: string[]) => {
    if (formatCityList(cities) === formatCityList(homeCitiesRef.current)) return;
    homeCitiesRef.current = cities;
    setHomeCities(cities);
    void reloadMarketplace(false);
    if (hasCookieSessionRef.current) {
      void apiUpdateProfile({ lastSearchCity: formatCityList(cities) }).catch(() => undefined);
    }
  };
  // Header selector: also re-runs an open results view with the new cities.
  const handleHeaderCitiesChange = (cities: string[]) => {
    handleHomeCitiesChange(cities);
    if (currentView === 'search') {
      const nextCity = formatCityList(cities);
      searchFiltersRef.current = { ...searchFiltersRef.current, city: nextCity };
      setSearchCity(nextCity);
      setSearchSession((n) => n + 1);
    }
  };
  const [searchAdvanced, setSearchAdvanced] = useState(DEFAULT_ADVANCED_SEARCH_FILTERS);
  // Bumped only by fresh external searches (Home submit, URL/back-forward
  // navigation to a different search); used as the results view's key.
  const [searchSession, setSearchSession] = useState(0);
  const searchFiltersRef = useRef<SearchFiltersSnapshot>({
    query: '',
    categoryId: 'all',
    city: 'همه شهرها',
    ...DEFAULT_ADVANCED_SEARCH_FILTERS,
  });

  /** Applies filters from an external intent (Home search, URL navigation): fresh search, advanced filters reset. */
  const applyExternalSearchFilters = useCallback(
    (next: { query: string; categoryId: CategoryId | 'all'; city: string }) => {
      searchFiltersRef.current = { ...next, ...DEFAULT_ADVANCED_SEARCH_FILTERS };
      setSearchQuery(next.query);
      setSearchCategory(next.categoryId);
      setSearchCity(next.city);
      setSearchAdvanced(DEFAULT_ADVANCED_SEARCH_FILTERS);
      setSearchSession((n) => n + 1);
    },
    []
  );

  /** Receives in-session filter edits from SearchResultsView (no remount, no history spam). */
  const handleSearchFiltersChange = useCallback((next: SearchFiltersSnapshot) => {
    if (isSameSearchFilters(searchFiltersRef.current, next)) return;
    if (next.city !== searchFiltersRef.current.city) handleHomeCitiesChange(splitCityList(next.city));
    searchFiltersRef.current = next;
    setSearchQuery(next.query);
    setSearchCategory(next.categoryId);
    setSearchCity(next.city);
    setSearchAdvanced({
      rentalUnit: next.rentalUnit,
      maxPrice: next.maxPrice,
      maxDeposit: next.maxDeposit,
      verifiedOnly: next.verifiedOnly,
      condition: next.condition,
      availableDate: next.availableDate,
      sortBy: next.sortBy,
      viewMode: next.viewMode,
      page: next.page,
    });
    // Reflect q/category/city in the address bar with replaceState so a
    // refresh or share keeps them, without adding a history entry per
    // keystroke/filter tweak (the URL-sync effect then sees the URL
    // already matches and does not push again). Skipped when the URL no
    // longer describes a search page (e.g. the unmount flush while
    // navigating to a listing detail).
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const onSearchUrl =
        path === '/search' || path.startsWith('/category/') || path.startsWith('/city/');
      if (onSearchUrl) {
        const targetPath = buildPathForState({
          view: 'search',
          query: next.query,
          categoryId: next.categoryId,
          city: next.city,
        });
        const currentFull = `${window.location.pathname}${window.location.search}`;
        if (currentFull !== targetPath) {
          window.history.replaceState(null, '', targetPath);
        }
      }
    }
  }, []);
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [activeGuideSlug, setActiveGuideSlug] = useState<string | null>(null);
  const [reportTargetRef, setReportTargetRef] = useState<string>('');
  const skipHistoryPushRef = useRef(false);
  const initialRouteHydratedRef = useRef(false);

  // Toast message
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Load the first marketplace page + categories/showcase from PostgreSQL.
  // The full catalogue is no longer downloaded up front: search pages fetch
  // their own pages, and effects below merge favorites/own/detail listings
  // into the cache on demand.
  const reloadMarketplace = async (hydrateShowcase = true) => {
    try {
      const selectedCities = homeCitiesRef.current;
      const data = await fetchMarketplace({
        showcase: hydrateShowcase,
        sort: 'priority',
        page: 1,
        limit: 24,
        city: selectedCities.length ? formatCityList(selectedCities) : undefined,
        nearby: true,
      });
      setCategories(data.categories);
      setListings(data.listings);
      setOwners(data.owners);
      setMarketplaceTotal(data.pagination?.total ?? data.listings.length);
      if (data.listings.length > 0) {
        // Keep an existing selection (e.g. deep-link from URL); the detail
        // effect fetches it if it is not on this page.
        setSelectedListingId((prev) => (prev ? prev : data.listings[0].id));
      }
      if (hydrateShowcase && !hasCookieSessionRef.current && data.showcase) {
        setFavorites(data.showcase.favorites);
        setRequests(data.showcase.requests);
        setNotifications(data.showcase.notifications);
        setThreads(data.showcase.conversations);
        if (data.showcase.conversations.length > 0) {
          setActiveThreadId((prev) =>
            prev && data.showcase.conversations.some((c) => c.id === prev)
              ? prev
              : data.showcase.conversations[0].id
          );
        }
      }
      setApiError(null);
    } catch (err) {
      console.error('Failed to load marketplace from API:', err);
      setApiError(
        err instanceof Error ? err.message : 'دریافت اطلاعات از پایگاه داده با خطا مواجه شد.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void reloadMarketplace(true);
    void apiFetchMonetizationSettings()
      .then((s) => setMonetizationSettings(s))
      .catch(() => undefined);
    void apiFetchCms()
      .then((cms) => setCmsData(cms))
      .catch(() => undefined);
  }, []);

  const hydrateUserFromPayload = (data: {
    user: {
      id: string;
      fullName: string;
      email: string;
      phone?: string;
      city: string;
      lastSearchCity?: string | null;
      avatarInitials: string;
      verified: boolean;
      isAdmin?: boolean;
      kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected';
      isBlacklisted?: boolean;
      renterRating?: number;
      renterReviewCount?: number;
      monetizationPlan?: 'free' | 'pro' | 'agency';
      adCreditBalance?: number;
      smsOptIn?: boolean;
      role: UserRole;
    };
    favorites: string[];
    requests: RentalRequest[];
    notifications: NotificationItem[];
    conversations: MessageThread[];
  }) => {
    setAuthUser({
      id: data.user.id,
      fullName: data.user.fullName,
      email: data.user.email || '',
      phone: data.user.phone,
      city: data.user.city,
      avatarInitials: data.user.avatarInitials,
      verified: data.user.verified,
      isAdmin: data.user.isAdmin,
      kycStatus: data.user.kycStatus,
      isBlacklisted: data.user.isBlacklisted,
      renterRating: data.user.renterRating,
      renterReviewCount: data.user.renterReviewCount,
      monetizationPlan: data.user.monetizationPlan,
      adCreditBalance: data.user.adCreditBalance,
      smsOptIn: data.user.smsOptIn,
      role: data.user.role,
    });
    const defaultCities = resolveDefaultSearchCities(data.user);
    if (formatCityList(defaultCities) !== formatCityList(homeCitiesRef.current)) {
      homeCitiesRef.current = defaultCities;
      setHomeCities(defaultCities);
      void reloadMarketplace(false);
    }
    setRole(data.user.role);
    setFavorites(data.favorites);
    setRequests(data.requests);
    setNotifications(data.notifications);
    setThreads(data.conversations);
    setActiveThreadId((prev) =>
      prev && data.conversations.some((c) => c.id === prev) ? prev : data.conversations[0]?.id ?? ''
    );
  };

  const refreshUserData = async () => {
    await reloadMarketplace(false);
    if (hasCookieSessionRef.current) {
      const refreshed = await fetchCurrentUserData().catch(() => null);
      if (refreshed) hydrateUserFromPayload(refreshed);
    }
  };

  // Session restore: HttpOnly OTP cookie (phone login is the only login method).
  useEffect(() => {
    void (async () => {
      const cookieSession = await fetchExistingCookieSession();
      if (cookieSession) {
        hasCookieSessionRef.current = true;
        hydrateUserFromPayload(cookieSession);
        return;
      }
      hasCookieSessionRef.current = false;
      setAuthUser(null);
      void reloadMarketplace(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const handleSignIn = () => {
    setAuthModalOpen(true);
  };

  const handleOtpSuccess = async (result: OtpVerifyResponse) => {
    hasCookieSessionRef.current = true;
    let loggedInAsAdmin = Boolean(result.user.isAdmin);
    try {
      const data = await fetchCurrentUserData();
      hydrateUserFromPayload(data);
      loggedInAsAdmin = Boolean(data.user.isAdmin);
    } catch (err) {
      console.error('Failed to hydrate OTP user data:', err);
      setAuthUser({
        id: result.user.id,
        fullName: result.user.fullName,
        email: result.user.email || '',
        phone: result.user.phone,
        city: result.user.city,
        avatarInitials: result.user.avatarInitials,
        verified: result.user.verified,
        isAdmin: result.user.isAdmin,
        kycStatus: result.user.kycStatus,
        role: result.user.role,
      });
      setRole(result.user.role);
    }
    if (loggedInAsAdmin) {
      navigate('admin');
      showToast('به پنل مدیریت جامع سایت اجاره خوش آمدید.');
    } else {
      showToast('با شماره موبایل با موفقیت وارد شدید.');
    }
  };

  // Admin operates strictly as Site Manager — redirect regular user dashboard to /admin
  useEffect(() => {
    if (authUser?.isAdmin && currentView === 'dashboard') {
      navigate('admin');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.isAdmin, currentView]);

  const handleUpdateProfile = async (payload: {
    fullName: string;
    city: string;
    email?: string;
    role?: UserRole;
    smsOptIn?: boolean;
  }) => {
    const trimmedName = payload.fullName.trim();
    const trimmedCity = payload.city.trim();
    const trimmedEmail = payload.email?.trim();
    if (!authUser) {
      showToast('برای ذخیره دائمی اطلاعات، وارد حساب کاربری شوید.');
      return;
    }
    const { user } = await apiUpdateProfile({
      fullName: trimmedName,
      city: trimmedCity,
      ...(trimmedEmail !== undefined ? { email: trimmedEmail } : {}),
      ...(payload.role ? { role: payload.role } : {}),
      ...(payload.smsOptIn !== undefined ? { smsOptIn: payload.smsOptIn } : {}),
    });
    setAuthUser((prev) => ({
      ...(prev ?? {}),
      id: user.id,
      fullName: user.fullName,
      email: user.email || '',
      phone: user.phone,
      city: user.city,
      avatarInitials: user.avatarInitials,
      verified: user.verified,
      isAdmin: user.isAdmin ?? prev?.isAdmin,
      kycStatus: user.kycStatus ?? prev?.kycStatus,
      role: user.role,
      smsOptIn: user.smsOptIn ?? prev?.smsOptIn,
    }));
    if (user.role) {
      setRole(user.role);
    }
    setOwners((prev) =>
      prev[user.id]
        ? {
            ...prev,
            [user.id]: {
              ...prev[user.id],
              name: user.fullName,
              city: user.city,
              avatarInitials: user.avatarInitials,
            },
          }
        : prev
    );
    showToast('اطلاعات حساب با موفقیت ذخیره شد.');
  };

  const handleToggleRole = async (nextRole: UserRole) => {
    setRole(nextRole);
    if (!authUser) return;
    setAuthUser((prev) => (prev ? { ...prev, role: nextRole } : prev));
    try {
      await apiUpdateProfile({ role: nextRole });
    } catch {
      // Keep UI responsive even if network blips
    }
  };

  const handleSignOut = async () => {
    hasCookieSessionRef.current = false;
    await apiLogout().catch(() => undefined);
    setAuthUser(null);
    homeCitiesRef.current = [];
    setHomeCities([]);
    void reloadMarketplace(true);
    showToast('از حساب کاربری خارج شدید.');
  };

  const handleLogoutAll = async () => {
    hasCookieSessionRef.current = false;
    await apiLogoutAll().catch(() => undefined);
    setAuthUser(null);
    homeCitiesRef.current = [];
    setHomeCities([]);
    void reloadMarketplace(true);
    showToast('از همه دستگاه‌ها با موفقیت خارج شدید.');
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

  // Hydrate initial route from window.location once on mount
  useEffect(() => {
    if (initialRouteHydratedRef.current) return;
    initialRouteHydratedRef.current = true;
    const parsed = parseRouteFromLocation(window.location.pathname, window.location.search);
    skipHistoryPushRef.current = true;
    if (parsed.query !== undefined) setSearchQuery(parsed.query);
    if (parsed.categoryId !== undefined) setSearchCategory(parsed.categoryId);
    if (parsed.city !== undefined) setSearchCity(parsed.city);
    if (parsed.query !== undefined || parsed.categoryId !== undefined || parsed.city !== undefined) {
      searchFiltersRef.current = {
        query: parsed.query ?? searchFiltersRef.current.query,
        categoryId: parsed.categoryId ?? searchFiltersRef.current.categoryId,
        city: parsed.city ?? searchFiltersRef.current.city,
        ...DEFAULT_ADVANCED_SEARCH_FILTERS,
      };
    }
    if (parsed.listingId) setSelectedListingId(parsed.listingId);
    if (parsed.guideSlug !== undefined) setActiveGuideSlug(parsed.guideSlug);
    const params = new URLSearchParams(window.location.search);
    if (parsed.view === 'dashboard' && params.get('tab') === 'billing') {
      setDashboardTab('billing');
    }
    const paymentStatus = params.get('payment');
    const orderCode = params.get('order') || '';
    if (paymentStatus === 'success') {
      showToast(`پرداخت سفارش ${orderCode} با موفقیت تأیید و فعال شد.`);
    } else if (paymentStatus === 'cancelled') {
      setDashboardTab('billing');
      if (orderCode) setBillingFocusOrderCode(orderCode);
      setBillingFallbackReason(
        `پرداخت آنلاین سفارش ${orderCode || ''} ناتمام ماند یا لغو شد. در صورت بروز مشکل در درگاه، می‌توانید هزینه را از طریق کارت‌به‌کارت در زیر پرداخت و رسید واریز را ثبت کنید.`
      );
      showToast(`پرداخت سفارش ${orderCode} لغو شد؛ امکان پرداخت کارت‌به‌کارت فعال است.`);
    } else if (paymentStatus === 'failed') {
      setDashboardTab('billing');
      if (orderCode) setBillingFocusOrderCode(orderCode);
      setBillingFallbackReason(
        `تأیید پرداخت آنلاین سفارش ${orderCode || ''} در درگاه بانکی ناموفق بود. می‌توانید مجدداً با درگاه تلاش کنید یا از روش جایگزین کارت‌به‌کارت در زیر استفاده نمایید.`
      );
      showToast(`پرداخت سفارش ${orderCode} تأیید نشد؛ روش کارت‌به‌کارت در دسترس است.`);
    }
    setCurrentView(parsed.view);
  }, []);

  // Listen to browser back/forward navigation
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseRouteFromLocation(window.location.pathname, window.location.search);
      skipHistoryPushRef.current = true;
      if (
        parsed.view === 'search' &&
        parsed.query !== undefined &&
        parsed.categoryId !== undefined &&
        parsed.city !== undefined
      ) {
        const snap = searchFiltersRef.current;
        const urlMatchesSnapshot =
          snap.query === parsed.query &&
          snap.categoryId === parsed.categoryId &&
          snap.city === parsed.city;
        if (urlMatchesSnapshot) {
          // The URL already describes the filters the user has in-session
          // (returning from a listing detail, or our own replaceState
          // sync): keep them exactly as they are instead of resetting to
          // the path.
          setCurrentView(parsed.view);
          return;
        }
        // A genuinely different search in the URL (back/forward, deep link):
        // start it fresh.
        applyExternalSearchFilters({
          query: parsed.query,
          categoryId: parsed.categoryId,
          city: parsed.city,
        });
        setCurrentView(parsed.view);
        return;
      }
      if (parsed.query !== undefined) setSearchQuery(parsed.query);
      if (parsed.categoryId !== undefined) setSearchCategory(parsed.categoryId);
      if (parsed.city !== undefined) setSearchCity(parsed.city);
      if (parsed.listingId) setSelectedListingId(parsed.listingId);
      if (parsed.guideSlug !== undefined) setActiveGuideSlug(parsed.guideSlug);
      setCurrentView(parsed.view);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (view: AppView) => {
    if (view === 'wizard' && !authUser) {
      setAuthModalOpen(true);
      showToast('برای ثبت آگهی ابتدا وارد حساب کاربری شوید.');
      return;
    }
    if (view === 'guides') {
      setActiveGuideSlug(null);
    }
    if (view === 'home') {
      void reloadMarketplace(false);
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenFavorites = () => {
    setDashboardTab('favorites');
    navigate('dashboard');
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
    // A fresh search intent (Home chips/form): reset advanced filters and
    // remount the results view under a new session.
    handleHomeCitiesChange(splitCityList(params.city));
    applyExternalSearchFilters(params);
    navigate('search');
  };

  const handleSelectListing = (id: string) => {
    setSelectedListingId(id);
    navigate('detail');
  };

  const handleCacheListing = (listing: Listing, owner?: OwnerProfile) => {
    setListings((prev) => mergeListingsById(prev, [listing]));
    if (owner) {
      setOwners((prev) => ({ ...prev, [owner.id]: owner }));
    }
  };

  const handleStartChat = async (listing: Listing) => {
    if (authUser && /^\d+$/.test(listing.id)) {
      try {
        const data = await apiOpenConversation(listing.id);
        setThreads(
          data.conversations.map((th: MessageThread) =>
            th.id === data.conversationId ? { ...th, unreadCount: 0 } : th
          )
        );
        setActiveThreadId(data.conversationId);
        void apiMarkConversationRead(data.conversationId).catch(() => undefined);
        navigate('messages');
        return;
      } catch (err) {
        console.error('Failed to open conversation:', err);
      }
    }

    const existing = threads.find((t) => t.listingId === listing.id);
    if (existing) {
      setActiveThreadId(existing.id);
      setThreads((prev) =>
        prev.map((th) => (th.id === existing.id ? { ...th, unreadCount: 0 } : th))
      );
      if (/^\d+$/.test(existing.id)) {
        void apiMarkConversationRead(existing.id).catch(() => undefined);
      }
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
    } else if (!authUser) {
      showToast('برای ذخیره دائمی پیام‌ها، وارد حساب کاربری شوید.');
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
    if (!authUser) {
      setAuthModalOpen(true);
      showToast('برای ثبت درخواست اجاره ابتدا وارد حساب کاربری شوید.');
      return;
    }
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
        const msg = err instanceof Error ? err.message : 'ثبت درخواست ناموفق بود.';
        showToast(msg);
        throw err;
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
    showToast('برای ذخیره دائمی در پایگاه داده، وارد حساب کاربری شوید.');
  };

  const handleUpdateRequestStatus = async (id: string, status: RentalRequest['status']) => {
    if (authUser && /^\d+$/.test(id)) {
      try {
        await apiUpdateRequestStatus(id, status);
        const refreshed = await fetchCurrentUserData();
        setRequests(refreshed.requests);
        setNotifications(refreshed.notifications);
        if (status === 'پایان‌یافته') {
          await reloadMarketplace(false);
        }
        showToast(`وضعیت درخواست به «${status}» تغییر کرد.`);
        return;
      } catch (err) {
        if (err instanceof RentalCommissionPaymentError) {
          try {
            const refreshed = await fetchCurrentUserData();
            setRequests(refreshed.requests);
            setNotifications(refreshed.notifications);
          } catch {
            // Keep existing state if refresh fails
          }
          setBillingFocusOrderCode(err.orderCode);
          setDashboardTab('billing');
          showToast(err.message);
          return;
        }
        showToast(err instanceof Error ? err.message : 'تغییر وضعیت ناموفق بود.');
        return;
      }
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    showToast(`وضعیت درخواست به «${status}» تغییر کرد.`);
  };

  const handleDeleteListing = async (id: string) => {
    if (authUser && /^\d+$/.test(id)) {
      try {
        await apiDeleteListing(id);
        setFavorites((prev) => prev.filter((fid) => fid !== id));
        await reloadMarketplace(false);
        showToast('آگهی با موفقیت حذف شد.');
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'حذف آگهی ناموفق بود.');
        return;
      }
    }
    setListings((prev) => prev.filter((l) => l.id !== id));
    setFavorites((prev) => prev.filter((fid) => fid !== id));
    showToast('آگهی حذف شد.');
  };

  const handleUpdateListing = async (
    id: string,
    patch: { title?: string; priceDaily?: number; deposit?: number; description?: string; status?: 'active' | 'paused' }
  ) => {
    if (authUser && /^\d+$/.test(id)) {
      await apiUpdateListing(id, patch);
      await reloadMarketplace(false);
      showToast('تغییرات آگهی ذخیره شد.');
      return;
    }
    setListings((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              ...(patch.title ? { title: patch.title } : {}),
              ...(patch.priceDaily !== undefined ? { priceDaily: patch.priceDaily } : {}),
              ...(patch.deposit !== undefined ? { deposit: patch.deposit } : {}),
              ...(patch.description !== undefined ? { description: patch.description } : {}),
            }
          : l
      )
    );
    showToast('تغییرات آگهی ذخیره شد.');
  };

  const handleCreateReview = async (listingId: string, rating: number, comment: string) => {
    if (!authUser) {
      setAuthModalOpen(true);
      throw new Error('برای ثبت نظر ابتدا وارد حساب کاربری شوید.');
    }
    const result = await apiCreateReview(listingId, rating, comment);
    setListings((prev) =>
      prev.map((l) =>
        l.id === listingId
          ? {
              ...l,
              rating: result.rating,
              reviewCount: result.reviewCount,
              reviews: [result.review, ...l.reviews],
            }
          : l
      )
    );
    void reloadMarketplace(false);
    showToast('نظر و امتیاز شما با موفقیت ثبت شد.');
  };

  const handlePublishListing = async (newListing: Listing) => {
    if (authUser) {
      try {
        const res = await apiCreateListing({
          title: newListing.title,
          categoryId: newListing.categoryId,
          city: newListing.city,
          neighborhood: newListing.neighborhood,
          latitude: newListing.latitude,
          longitude: newListing.longitude,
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
          guaranteeType: newListing.guaranteeType,
          lateFeeMultiplier: newListing.lateFeeMultiplier,
          itemDeclaredValue: newListing.itemDeclaredValue,
          specs: newListing.specs,
        });
        await refreshUserData();
        const listingStatus = res.status || res.listing?.status;
        if (listingStatus === 'pending_payment') {
          const createdOrderCode = res.order?.orderCode ? String(res.order.orderCode) : null;
          const activeOnlineGateway =
            monetizationSettings?.gatewayMode === 'zarinpal' &&
            monetizationSettings.configuredGateways?.zarinpal
              ? 'zarinpal'
              : monetizationSettings?.gatewayMode === 'zibal' &&
                monetizationSettings.configuredGateways?.zibal
              ? 'zibal'
              : null;

          setBillingFocusOrderCode(createdOrderCode);
          setBillingFallbackReason(
            activeOnlineGateway
              ? `آگهی شما ذخیره شد و آماده تسویه است. لطفاً به انتخاب خود، فاکتور ${createdOrderCode ?? ''} را از طریق درگاه پرداخت آنلاین (${activeOnlineGateway === 'zarinpal' ? 'زرین‌پال' : 'زیبال'}) یا به‌صورت کارت‌به‌کارت پرداخت کنید.`
              : `آگهی شما ذخیره شد و آماده انتشار است. لطفاً هزینه ثبت آگهی را به‌صورت کارت‌به‌کارت واریز کرده و مشخصات رسید را برای فاکتور ${createdOrderCode ?? ''} ثبت کنید تا پس از تطبیق بانکی به صف بررسی ارسال شود.`
          );
          showToast(
            activeOnlineGateway
              ? 'آگهی ثبت شد. لطفاً روش پرداخت (آنلاین یا کارت‌به‌کارت) را انتخاب کنید.'
              : 'آگهی ثبت شد. لطفاً هزینه ثبت را در بخش کارت‌به‌کارت تسویه کنید.'
          );
          setDashboardTab('billing');
          navigate('dashboard');
          return;
        }
        if (listingStatus === 'pending_review') {
          showToast('آگهی ثبت شد و طی ۱ تا ۲۴ ساعت آینده برای تطابق با قوانین پلتفرم بررسی و منتشر می‌شود.');
          setDashboardTab('listings');
          navigate('dashboard');
          return;
        }
        setSelectedListingId(res.id);
        showToast('آگهی جدید شما ثبت و منتشر شد.');
        navigate('detail');
        return;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'ثبت آگهی ناموفق بود.');
        return;
      }
    }

    showToast('برای ثبت، پرداخت هزینه و بررسی آگهی، ابتدا وارد حساب کاربری شوید.');
    setAuthModalOpen(true);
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

  const handleMarkNotificationRead = async (id: string) => {
    const target = notifications.find((n) => n.id === id);
    if (!target || target.read) return;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (authUser && /^\d+$/.test(id)) {
      try {
        await apiMarkNotificationRead(id);
      } catch {
        // revert only if server fails
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
      }
    }
  };

  const handleOpenNotification = (nt: NotificationItem) => {
    setSelectedNotifId(nt.id);
    if (!nt.read) {
      void handleMarkNotificationRead(nt.id);
    }
  };

  const handleCloseNotifications = () => {
    setNotifOpen(false);
    setSelectedNotifId(null);
  };

  const selectedNotification = useMemo(
    () => notifications.find((n) => n.id === selectedNotifId) ?? null,
    [notifications, selectedNotifId]
  );

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) ?? null,
    [listings, selectedListingId]
  );

  // The app-level listings cache only holds page 1 plus on-demand merges.
  // These effects backfill it so the dashboard (favorites / my listings)
  // and the detail view (deep links, refresh) keep working.

  // Favorites that are not in the cache yet (e.g. beyond page 1).
  useEffect(() => {
    const knownIds = new Set(listings.map((l) => l.id));
    const missing = favorites.filter((id) => /^\d+$/.test(id) && !knownIds.has(id));
    if (missing.length === 0) return;
    let cancelled = false;
    fetchMarketplace({ ids: missing.join(',') })
      .then((data) => {
        if (cancelled || data.listings.length === 0) return;
        setListings((prev) => mergeListingsById(prev, data.listings));
        setOwners((prev) => ({ ...prev, ...data.owners }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [favorites, listings]);

  // The signed-in user's own listings, wherever they fall in pagination.
  const authUserNumericId =
    authUser?.id && /^\d+$/.test(authUser.id) ? authUser.id : null;
  useEffect(() => {
    if (!authUserNumericId) return;
    let cancelled = false;
    fetchMarketplace({ ownerId: authUserNumericId, limit: 100 })
      .then((data) => {
        if (cancelled || data.listings.length === 0) return;
        setListings((prev) => mergeListingsById(prev, data.listings));
        setOwners((prev) => ({ ...prev, ...data.owners }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authUserNumericId]);

  // Detail view: fetch the full record when the cache entry is missing
  // (deep link / refresh) or light (list payloads carry only the cover
  // image and no reviews). The merged full listing clears `light`, so this
  // runs once per listing open.
  useEffect(() => {
    if (currentView !== 'detail' || !selectedListingId) return;
    if (selectedListing && !selectedListing.light) return;
    if (!/^\d+$/.test(selectedListingId)) return;
    let cancelled = false;
    fetchListingDetail(selectedListingId)
      .then((data) => {
        if (cancelled) return;
        setListings((prev) => mergeListingsById(prev, [data.listing, ...data.similarListings]));
        setOwners((prev) => ({ ...prev, ...data.owners }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentView, selectedListingId, selectedListing]);

  // Sync URL with History API whenever view/route state changes
  useEffect(() => {
    if (!initialRouteHydratedRef.current) return;
    const targetPath = buildPathForState({
      view: currentView,
      listingId: selectedListingId || selectedListing?.id,
      guideSlug: activeGuideSlug,
      query: searchQuery,
      categoryId: searchCategory,
      city: searchCity,
    });
    if (skipHistoryPushRef.current) {
      skipHistoryPushRef.current = false;
      return;
    }
    const currentFull = `${window.location.pathname}${window.location.search}`;
    if (currentFull !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, [currentView, selectedListingId, selectedListing?.id, activeGuideSlug, searchQuery, searchCategory, searchCity]);

  // Sync dynamic <title>, meta description, OG tags, and canonical link
  useEffect(() => {
    const path = buildPathForState({
      view: currentView,
      listingId: selectedListing?.id || selectedListingId,
      guideSlug: activeGuideSlug,
      query: searchQuery,
      categoryId: searchCategory,
      city: searchCity,
    });

    if (currentView === 'detail' && selectedListing) {
      updatePageSeo({
        title: `${selectedListing.title} در ${selectedListing.city}`,
        description: selectedListing.description
          ? `${selectedListing.description.slice(0, 125)} — کارمزد ۰٪ از اجاره‌گیرنده در اجاره.`
          : `اجاره ${selectedListing.title} در ${selectedListing.city} با قیمت شفاف و رسید دیجیتال.`,
        path,
      });
      return;
    }

    if (currentView === 'guides') {
      const guidePool = cmsData?.guides?.length ? cmsData.guides : RENTAL_GUIDES;
      const guide = activeGuideSlug
        ? guidePool.find((g) => g.slug === activeGuideSlug)
        : null;
      if (guide) {
        updatePageSeo({
          title: guide.title,
          description: guide.summary,
          path,
        });
      } else {
        updatePageSeo({
          title: 'راهنما و مقالات اجاره ایمن',
          description:
            'چک‌لیست تحویل کالا، مدارک ضمانت، راهنمای قیمت‌گذاری املاک روزانه و ماهانه و نکات کسب درآمد از وسایل بلااستفاده.',
          path,
        });
      }
      return;
    }

    if (currentView === 'search') {
      const catName =
        searchCategory !== 'all'
          ? categories.find((c) => c.id === searchCategory)?.name
          : undefined;
      const cityLabel = searchCity !== 'همه شهرها' ? `در ${searchCity}` : '';
      const heading = [catName ? `اجاره ${catName}` : 'جستجو و مرور آگهی‌های اجاره', cityLabel]
        .filter(Boolean)
        .join(' ');
      updatePageSeo({
        title: heading,
        description: `مشاهده آگهی‌های فعال ${catName || 'کالا، تجهیزات و املاک'} ${cityLabel} با قیمت شفاف، تقویم کامل شمسی و کارمزد ۰٪ از اجاره‌گیرنده.`,
        path,
      });
      return;
    }

    const staticSeo: Partial<Record<AppView, { title: string; description: string }>> = {
      safety: {
        title: 'مرکز اعتماد و امنیت اجاره',
        description:
          'آشنایی با ۵ لایه امنیتی پلتفرم اجاره: احراز هویت، عکس قبل و بعد از تحویل، قرارداد دیجیتال، امتیازدهی دوطرفه و لیست سیاه.',
      },
      terms: {
        title: 'قوانین و شرایط استفاده',
        description:
          'شرایط استفاده از پلتفرم اجاره، شفافیت نقش واسطه معرفی، مدل درآمدی دیوار-مانند با کارمزد ۰٪ از اجاره‌گیرنده و قوانین املاک.',
      },
      privacy: {
        title: 'حریم خصوصی و امنیت اطلاعات',
        description:
          'نحوه نگهداری، رمزنگاری و حفاظت از شماره موبایل، اطلاعات احراز هویت، پیام‌ها و تصاویر کاربران در پلتفرم اجاره.',
      },
      contact: {
        title: 'درباره ما و تماس با پشتیبانی',
        description:
          'ارسال پیام مستقیم به تیم پشتیبانی پلتفرم اجاره، پیگیری گزارش‌ها و آشنایی با مأموریت ما برای اجاره ایمن و شفاف.',
      },
      wizard: {
        title: 'ثبت آگهی جدید',
        description: 'ثبت سریع آگهی اجاره کالا، تجهیزات یا املاک در پلتفرم اجاره.',
      },
      dashboard: {
        title: 'حساب کاربری',
        description: 'مدیریت آگهی‌ها، درخواست‌های اجاره، رسیدهای دیجیتال و تنظیمات حساب.',
      },
      messages: {
        title: 'پیام‌ها و گفتگوها',
        description: 'گفتگوی مستقیم بین مالک و اجاره‌گیرنده برای هماهنگی تحویل.',
      },
      admin: {
        title: 'پنل مدیریت',
        description: 'مدیریت کاربران، سفارش‌ها، گزارش‌ها و تعرفه‌های پلتفرم اجاره.',
      },
    };

    const meta = staticSeo[currentView];
    if (meta) {
      updatePageSeo({ ...meta, path });
    } else {
      updatePageSeo({ path: '/' });
    }
  }, [currentView, selectedListing, selectedListingId, activeGuideSlug, searchQuery, searchCategory, searchCity, categories, cmsData?.guides]);

  const similarListings = useMemo(() => {
    if (!selectedListing) return [];
    const sameCat = listings.filter(
      (l) => l.id !== selectedListing.id && l.categoryId === selectedListing.categoryId
    );
    return sameCat.length > 0 ? sameCat : listings.filter((l) => l.id !== selectedListing.id);
  }, [listings, selectedListing]);

  const unreadNotifications = notifications.filter((n) => !n.read).length;
  // Unread (newest first) on top; read notifications below them. Re-derived
  // on every state change so a just-read item drops down immediately.
  const sortedNotifications = useMemo(
    () => sortNotificationsForDisplay(notifications),
    [notifications],
  );
  const unreadMessages = threads.reduce((acc, t) => acc + t.unreadCount, 0);

  const renderActiveView = (compactMobile: boolean) => {
    if (loading) {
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

    switch (currentView) {
      case 'concepts':
        return listings[0] ? (
          <ConceptComparisonView
            activeConcept={concept}
            onSelectConcept={handleSelectConcept}
            sampleListing={listings[0]}
            onOpenMarketplace={() => navigate('home')}
          />
        ) : null;
      case 'search':
        return (
          <SearchResultsView
            // Remounts only on a fresh external search (session bump);
            // returning from a listing detail reuses the restored snapshot.
            key={searchSession}
            categories={categories}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            onCacheListing={handleCacheListing}
            initialQuery={searchQuery}
            initialCategory={searchCategory}
            initialCity={searchCity}
            initialRentalUnit={searchAdvanced.rentalUnit}
            initialMaxPrice={searchAdvanced.maxPrice}
            initialMaxDeposit={searchAdvanced.maxDeposit}
            initialVerifiedOnly={searchAdvanced.verifiedOnly}
            initialCondition={searchAdvanced.condition}
            initialAvailableDate={searchAdvanced.availableDate}
            initialSortBy={searchAdvanced.sortBy}
            initialViewMode={searchAdvanced.viewMode}
            initialPage={searchAdvanced.page}
            onFiltersChange={handleSearchFiltersChange}
            concept={concept}
            compactMobile={compactMobile}
          />
        );
      case 'detail':
        return selectedListing ? (
          <ProductDetailView
            listing={selectedListing}
            owner={owners[selectedListing.ownerId]}
            similarListings={similarListings}
            owners={owners}
            favorites={favorites}
            isFavorite={favorites.includes(selectedListing.id)}
            onToggleFavorite={handleToggleFavorite}
            onBack={() => navigate('search')}
            onSelectListing={handleSelectListing}
            onStartChat={handleStartChat}
            onCreateRequest={handleCreateRequest}
            userRequests={requests}
            onExtendExistingRequest={async (requestId, extraDays) => {
              await apiRequestExtension(requestId, { action: 'request', extraDays });
              const refreshed = await fetchCurrentUserData();
              setRequests(refreshed.requests);
              setNotifications(refreshed.notifications);
              showToast(`درخواست تمدید ${toPersianDigits(extraDays)} روزه با موفقیت ثبت شد.`);
            }}
            onCreateReview={handleCreateReview}
            onReportListing={() => {
              setReportTargetRef(`${selectedListing.title} (کد ${selectedListing.id})`);
              navigate('safety');
            }}
            authUser={authUser}
            onRequestLogin={() => setAuthModalOpen(true)}
            onOpenListingStats={() => {
              setDashboardTab('stats');
              navigate('dashboard');
            }}
            concept={concept}
            compactMobile={compactMobile}
          />
        ) : (
          <div className="mx-auto max-w-2xl px-4 py-24 text-center">
            <p className="text-xl font-bold text-neutral-800">این آگهی یافت نشد</p>
            <p className="mt-2 text-sm leading-7 text-neutral-500">
              ممکن است آگهی حذف شده باشد یا پیوند آن ناقص باشد.
            </p>
            <button
              type="button"
              onClick={() => navigate('search')}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-700"
            >
              <ArrowRight className="h-4 w-4" />
              بازگشت به نتایج جستجو
            </button>
          </div>
        );
      case 'wizard':
        return (
          <ListingWizardView
            categories={categories}
            monetizationSettings={monetizationSettings}
            onPublish={handlePublishListing}
            onCancel={() => navigate('home')}
            compactMobile={compactMobile}
          />
        );
      case 'dashboard':
        return (
          <DashboardView
            role={role}
            onToggleRole={handleToggleRole}
            listings={listings}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            onDeleteListing={handleDeleteListing}
            onUpdateListing={handleUpdateListing}
            requests={requests}
            onUpdateRequestStatus={handleUpdateRequestStatus}
            notifications={notifications}
            onMarkAllRead={handleMarkAllRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onOpenWizard={() => navigate('wizard')}
            onOpenSafety={() => navigate('safety')}
            onOpenMessages={() => navigate('messages')}
            onOpenAdmin={() => navigate('admin')}
            monetizationSettings={monetizationSettings}
            onRefreshUserData={refreshUserData}
            onShowToast={showToast}
            darkMode={darkMode || concept === 'dark'}
            onToggleDarkMode={handleToggleDarkMode}
            concept={concept}
            compactMobile={compactMobile}
            authUser={authUser}
            activeTab={dashboardTab}
            onTabChange={setDashboardTab}
            onLogoutAll={handleLogoutAll}
            onUpdateProfile={handleUpdateProfile}
            billingFocusOrderCode={billingFocusOrderCode}
            billingFallbackReason={billingFallbackReason}
            onClearBillingFallback={() => {
              setBillingFallbackReason(null);
              setBillingFocusOrderCode(null);
            }}
            onOpenOrderPayment={(orderCode) => {
              setBillingFocusOrderCode(orderCode);
              setDashboardTab('billing');
            }}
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
              if (authUser && /^\d+$/.test(id)) {
                void apiMarkConversationRead(id).catch(() => undefined);
              }
            }}
            onSendMessage={handleSendMessage}
            onOpenListing={handleSelectListing}
            authUser={authUser}
            compactMobile={compactMobile}
          />
        );
      case 'safety':
        return (
          <TrustSafetyView
            authUser={authUser}
            initialReportRef={reportTargetRef}
            extraRules={cmsData?.rules.filter((r) => r.section === 'safety')}
            onRequestLogin={() => setAuthModalOpen(true)}
          />
        );
      case 'guides':
        return (
          <GuidesView
            activeSlug={activeGuideSlug ?? undefined}
            guides={cmsData?.guides}
            onSelectGuide={(slug) => {
              setActiveGuideSlug(slug);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBrowseCategory={(catId) =>
              handleSearchSubmit({ query: '', categoryId: catId, city: 'همه شهرها' })
            }
            onOpenWizard={() => navigate('wizard')}
          />
        );
      case 'terms':
      case 'privacy':
      case 'contact':
        return (
          <LegalAndInfoView
            mode={currentView}
            rules={cmsData?.rules}
            settings={cmsData?.settings}
            onNavigateTab={navigate}
          />
        );
      case 'admin':
        return (
          <AdminConsoleView
            onBack={() => navigate('home')}
            onOpenListing={handleSelectListing}
            onShowToast={showToast}
            onSettingsUpdated={(next) => setMonetizationSettings(next)}
            onMarketplaceChanged={() => {
              void reloadMarketplace(false);
            }}
            onCmsUpdated={() => {
              void apiFetchCms()
                .then((next) => setCmsData(next))
                .catch(() => undefined);
            }}
          />
        );
      default:
        return (
          <HomeView
            categories={categories}
            listings={listings}
            totalListings={marketplaceTotal}
            owners={owners}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={handleSelectListing}
            onSearchSubmit={handleSearchSubmit}
            city={formatCityList(homeCities)}
            onOpenWizard={() => navigate('wizard')}
            onOpenGuides={() => navigate('guides')}
            onOpenSafety={() => navigate('safety')}
            concept={concept}
            role={role}
            onToggleRole={handleToggleRole}
            compactMobile={compactMobile}
            heroTitle={cmsData?.settings.heroTitle}
            heroSubtitle={cmsData?.settings.heroSubtitle}
          />
        );
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--app-bg)] text-[var(--app-text)] transition-colors duration-200">
      {cmsData?.settings.announcementEnabled && cmsData.settings.announcementText?.trim() && (
        <div className="bg-[#0F766E] dark:bg-[#0D9488] text-white text-xs font-semibold text-center px-4 py-2">
          {cmsData.settings.announcementText.trim()}
        </div>
      )}
      <Header
        currentView={currentView}
        selectedCities={homeCities}
        onCitiesChange={handleHeaderCitiesChange}
        onNavigate={navigate}
        concept={concept}
        darkMode={darkMode || concept === 'dark'}
        onToggleDarkMode={handleToggleDarkMode}
        role={role}
        onToggleRole={handleToggleRole}
        unreadNotifications={unreadNotifications}
        unreadMessages={unreadMessages}
        favoriteCount={favorites.length}
        mobilePreview={mobilePreview}
        onToggleMobilePreview={() => setMobilePreview((prev) => !prev)}
        onOpenNotifications={() => setNotifOpen(true)}
        onOpenFavorites={handleOpenFavorites}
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
            role={role}
            onToggleRole={handleToggleRole}
            darkMode={darkMode || concept === 'dark'}
            onToggleDarkMode={handleToggleDarkMode}
            unreadMessages={unreadMessages}
            unreadNotifications={unreadNotifications}
            favoriteCount={favorites.length}
            onOpenNotifications={() => setNotifOpen(true)}
            onOpenFavorites={handleOpenFavorites}
            authUser={authUser}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onExitPreview={() => setMobilePreview(false)}
          >
            <Suspense fallback={<ViewLoadingFallback />}>
              {renderActiveView(true)}
            </Suspense>
          </MobilePrototypeFrame>
        ) : (
          <Suspense fallback={<ViewLoadingFallback />}>{renderActiveView(false)}</Suspense>
        )}
      </main>

      {!mobilePreview && (
        <Footer
          onNavigate={navigate}
          aboutText={cmsData?.settings.footerAbout}
          supportEmail={cmsData?.settings.supportEmail}
          supportPhone={cmsData?.settings.supportPhone}
          supportHours={cmsData?.settings.supportHours}
        />
      )}

      {!mobilePreview && currentView !== 'detail' && (
        <MobileBottomNav
          currentView={currentView}
          onNavigate={navigate}
          unreadMessages={unreadMessages}
          isAdmin={Boolean(authUser?.isAdmin)}
        />
      )}

      {/* Notifications Slide-Over Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          onClick={handleCloseNotifications}
        >
          <div
            className="w-full max-w-sm h-full bg-white dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-[#1E293B] flex flex-col shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              {selectedNotification ? (
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedNotifId(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>بازگشت</span>
                  </button>
                  <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <h2 className="font-bold text-sm truncate">جزئیات اعلان</h2>
                </div>
              ) : (
                <h2 className="font-bold text-sm">اعلان‌ها</h2>
              )}
              <div className="flex items-center gap-3 shrink-0">
                {!selectedNotification && unreadNotifications > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                  >
                    خواندن همه
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseNotifications}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="بستن"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {selectedNotification ? (
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-bold leading-relaxed text-[#0F766E] dark:text-[#2DD4BF]">
                      {selectedNotification.title}
                    </h3>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span>
                        {selectedNotification.type === 'request'
                          ? 'درخواست اجاره'
                          : selectedNotification.type === 'message'
                          ? 'پیام جدید'
                          : selectedNotification.type === 'safety'
                          ? 'امنیت و پشتیبانی'
                          : selectedNotification.type === 'payment'
                          ? 'پرداخت'
                          : 'اطلاع‌رسانی'}
                      </span>
                      <span>·</span>
                      <span>{selectedNotification.timeAgo}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B]">
                  <p className="text-sm text-black dark:text-slate-100 leading-7">
                    {selectedNotification.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                  <Check className="w-4 h-4" />
                  <span>این اعلان خوانده شد.</span>
                </div>

                {selectedNotification.type === 'request' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseNotifications();
                      setDashboardTab('requests');
                      navigate('dashboard');
                    }}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    مشاهده درخواست‌های اجاره
                  </button>
                )}
                {selectedNotification.type === 'message' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseNotifications();
                      navigate('messages');
                    }}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    مشاهده گفتگوها
                  </button>
                )}
                {selectedNotification.type === 'safety' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseNotifications();
                      navigate('safety');
                    }}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    مشاهده مرکز اعتماد و امنیت
                  </button>
                )}
                {isPaymentActionNotification(selectedNotification) && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseNotifications();
                      setBillingFocusOrderCode(
                        extractOrderCodeFromNotification(
                          selectedNotification.title,
                          selectedNotification.description,
                        ),
                      );
                      setDashboardTab('billing');
                      navigate('dashboard');
                    }}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    پرداخت و تکمیل سفارش
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    اعلانی برای نمایش وجود ندارد.
                  </div>
                ) : (
                  sortedNotifications.map((nt) => (
                    <button
                      key={nt.id}
                      type="button"
                      onClick={() => handleOpenNotification(nt)}
                      className={`w-full p-4 text-right space-y-1.5 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer ${
                        nt.read ? 'bg-white dark:bg-[#111827]' : 'bg-teal-50/45 dark:bg-teal-950/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          {!nt.read && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#14B8A6] shrink-0"
                              aria-label="خوانده‌نشده"
                            />
                          )}
                          <strong className="text-sm font-bold text-[#0F766E] dark:text-[#2DD4BF] text-right leading-snug">
                            {nt.title}
                          </strong>
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0">{nt.timeAgo}</span>
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <p className="text-xs text-black dark:text-slate-100 leading-relaxed line-clamp-2 text-right">
                          {nt.description}
                        </p>
                        <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Phone OTP login modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onOtpSuccess={handleOtpSuccess}
      />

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
