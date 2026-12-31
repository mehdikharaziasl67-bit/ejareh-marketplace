import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  ArrowUpCircle,
  Bell,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileCheck2,
  Flame,
  Heart,
  Layers,
  Package,
  Pencil,
  Percent,
  Plus,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { CITIES } from '../../constants/marketplace';
import {
  apiCreateOrder,
  apiFetchMyBilling,
  apiFetchMyListingStats,
  apiFetchUserSessions,
  apiRevokeOtherUserSessions,
  apiRevokeUserSession,
  apiSubmitKyc,
  type UserBillingPayload,
} from '../../lib/api';
import { MAX_LISTING_OWNER_EDITS, getListingEditsRemaining } from '../../lib/billingPolicy';
import {
  extractOrderCodeFromNotification,
  isPaymentActionNotification,
} from '../../lib/paymentReminderPolicy';
import type {
  DesignConcept,
  Listing,
  MonetizationSettings,
  MyIncomeTrend,
  MyListingStatsItem,
  UserSessionItem,
  NotificationItem,
  OwnerProfile,
  PaymentOrder,
  RentalRequest,
  UserRole,
} from '../../types/marketplace';
import { formatCompactToman, formatToman, toPersianDigits } from '../../utils/format';
import { isValidIranianNationalCode, normalizeDigits } from '../../utils/nationalCode';
import { BillingAndPromotionPanel } from '../dashboard/BillingAndPromotionPanel';
import { RentalProtocolModal } from '../dashboard/RentalProtocolModal';
import { ListingCard } from '../ui/ListingCard';

interface DashboardViewProps {
  role: UserRole;
  onToggleRole: (role: UserRole) => void;
  listings: Listing[];
  owners: Record<string, OwnerProfile>;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectListing: (id: string) => void;
  onDeleteListing?: (id: string) => Promise<void> | void;
  onUpdateListing?: (
    id: string,
    patch: { title?: string; priceDaily?: number; deposit?: number; description?: string; status?: 'active' | 'paused' }
  ) => Promise<void> | void;
  requests: RentalRequest[];
  onUpdateRequestStatus: (id: string, status: RentalRequest['status']) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onOpenWizard: () => void;
  onOpenSafety: () => void;
  onOpenMessages: () => void;
  onOpenAdmin?: () => void;
  monetizationSettings?: MonetizationSettings | null;
  onRefreshUserData?: () => Promise<void> | void;
  onShowToast?: (msg: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  concept: DesignConcept;
  compactMobile?: boolean;
  authUser?: {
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
  } | null;
  activeTab?: DashTab;
  onTabChange?: (tab: DashTab) => void;
  onLogoutAll?: () => void;
  onUpdateProfile?: (payload: {
    fullName: string;
    city: string;
    email?: string;
    role?: UserRole;
    smsOptIn?: boolean;
  }) => Promise<void> | void;
  billingFocusOrderCode?: string | null;
  billingFallbackReason?: string | null;
  onClearBillingFallback?: () => void;
  onOpenOrderPayment?: (orderCode: string | null) => void;
}

export type DashTab =
  | 'overview'
  | 'listings'
  | 'stats'
  | 'requests'
  | 'history'
  | 'billing'
  | 'favorites'
  | 'notifications'
  | 'settings';

type OverviewCardId = 'primary' | 'requests' | 'rating' | 'favorites';

const LISTING_STATUS_META: Record<string, { label: string; cls: string }> = {
  active: { label: 'فعال', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' },
  paused: { label: 'متوقف شده', cls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  pending_payment: { label: 'در انتظار پرداخت', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  pending_review: { label: 'در انتظار بررسی', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
  rejected: { label: 'رد شده', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300' },
  expired: { label: 'منقضی شده', cls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  draft: { label: 'پیش‌نویس', cls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  role,
  onToggleRole,
  listings,
  owners,
  favorites,
  onToggleFavorite,
  onSelectListing,
  onDeleteListing,
  onUpdateListing,
  requests,
  onUpdateRequestStatus,
  notifications,
  onMarkAllRead,
  onMarkNotificationRead,
  onOpenWizard,
  onOpenSafety,
  onOpenMessages,
  onOpenAdmin,
  monetizationSettings = null,
  onRefreshUserData,
  onShowToast,
  darkMode,
  onToggleDarkMode,
  concept,
  compactMobile = false,
  authUser = null,
  activeTab,
  onTabChange,
  onLogoutAll,
  onUpdateProfile,
  billingFocusOrderCode = null,
  billingFallbackReason = null,
  onClearBillingFallback,
  onOpenOrderPayment,
}) => {
  const [internalTab, setInternalTab] = useState<DashTab>('overview');
  const tab = activeTab ?? internalTab;
  const setTab = (next: DashTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [activeCard, setActiveCard] = useState<OverviewCardId | null>(null);
  const [listingStats, setListingStats] = useState<MyListingStatsItem[] | null>(null);
  const [incomeTrend, setIncomeTrend] = useState<MyIncomeTrend | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');

  const loadListingStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError('');
    try {
      const data = await apiFetchMyListingStats();
      setListingStats(data.listings);
      setIncomeTrend(data.income ?? null);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'دریافت آمار آگهی‌ها ناموفق بود.');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'stats' && listingStats === null && !statsLoading) {
      void loadListingStats();
    }
  }, [tab, listingStats, statsLoading, loadListingStats]);

  const [userSessions, setUserSessions] = useState<UserSessionItem[] | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState('');
  const [sessionsNotice, setSessionsNotice] = useState('');
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const loadUserSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError('');
    try {
      setUserSessions(await apiFetchUserSessions());
    } catch (err) {
      setSessionsError(err instanceof Error ? err.message : 'دریافت نشست‌های فعال ناموفق بود.');
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'settings' && userSessions === null && !sessionsLoading) {
      void loadUserSessions();
    }
  }, [tab, userSessions, sessionsLoading, loadUserSessions]);

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    setSessionsError('');
    setSessionsNotice('');
    try {
      await apiRevokeUserSession(sessionId);
      setUserSessions((prev) => prev?.filter((s) => s.id !== sessionId) ?? prev);
      setSessionsNotice('نشست انتخاب‌شده لغو شد و آن دستگاه دیگر دسترسی به حساب شما ندارد.');
    } catch (err) {
      setSessionsError(err instanceof Error ? err.message : 'لغو نشست ناموفق بود.');
    } finally {
      setRevokingSessionId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingOthers(true);
    setSessionsError('');
    setSessionsNotice('');
    try {
      const revoked = await apiRevokeOtherUserSessions();
      setUserSessions((prev) => prev?.filter((s) => s.isCurrent) ?? prev);
      setSessionsNotice(
        revoked > 0
          ? `${toPersianDigits(revoked)} نشست دیگر لغو شد.`
          : 'نشست دیگری (جدا از این دستگاه) برای لغو یافت نشد.'
      );
    } catch (err) {
      setSessionsError(err instanceof Error ? err.message : 'لغو نشست‌های دیگر ناموفق بود.');
    } finally {
      setRevokingOthers(false);
    }
  };
  const [openNotificationId, setOpenNotificationId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState(authUser?.fullName || 'کاربر نمونه اجاره');
  const [profileCity, setProfileCity] = useState(authUser?.city || 'تهران');
  const [profileEmail, setProfileEmail] = useState(authUser?.email || '');
  const [profileRole, setProfileRole] = useState<UserRole>(authUser?.role || role);
  const [profileSmsOptIn, setProfileSmsOptIn] = useState<boolean>(authUser?.smsOptIn ?? true);
  const [savedSettings, setSavedSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriceDaily, setEditPriceDaily] = useState('');
  const [editDeposit, setEditDeposit] = useState('');
  const [savingListing, setSavingListing] = useState(false);
  const [protocolRequest, setProtocolRequest] = useState<RentalRequest | null>(null);
  const [protocolInitialTab, setProtocolInitialTab] = useState<'contract' | 'timing'>('contract');
  const [promotingKey, setPromotingKey] = useState<string | null>(null);
  const [kycNationalCode, setKycNationalCode] = useState('');
  const [kycCardLast4, setKycCardLast4] = useState('');
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [kycMessage, setKycMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ownerListingsMeta, setOwnerListingsMeta] = useState<UserBillingPayload['listingsMeta']>([]);
  const [walletBalance, setWalletBalance] = useState(0);
  const [resubmitEditingId, setResubmitEditingId] = useState<string | null>(null);
  const [resubmitTitle, setResubmitTitle] = useState('');
  const [resubmitDesc, setResubmitDesc] = useState('');
  const [resubmitPrice, setResubmitPrice] = useState('');
  const [resubmitDeposit, setResubmitDeposit] = useState('');
  const [resubmitting, setResubmitting] = useState(false);

  const notify = (msg: string) => onShowToast?.(msg);

  const loadOwnerListingsMeta = useCallback(async () => {
    if (!authUser?.id) {
      setOwnerListingsMeta([]);
      setWalletBalance(0);
      return;
    }
    try {
      const billing = await apiFetchMyBilling();
      setOwnerListingsMeta(Array.isArray(billing.listingsMeta) ? billing.listingsMeta : []);
      setWalletBalance(Number(billing.walletBalance ?? 0));
    } catch {
      // Keep UI functional even if billing metadata cannot be loaded right now.
    }
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser?.id) {
      setOwnerListingsMeta([]);
      return;
    }
    if (tab === 'listings' || tab === 'overview') {
      void loadOwnerListingsMeta();
    }
  }, [authUser?.id, tab, listings.length, loadOwnerListingsMeta]);

  const handleQuickPromote = async (listingId: string, orderType: PaymentOrder['orderType']) => {
    const key = `${orderType}-${listingId}`;
    setPromotingKey(key);
    try {
      const res = await apiCreateOrder({ orderType, listingId });
      await onRefreshUserData?.();
      if (res.autoApplied) {
        notify(
          orderType === 'pelle'
            ? 'پله آگهی فعال شد و آگهی در صدر نتایج قرار گرفت.'
            : orderType === 'ladder'
            ? 'آگهی نردبان شد و به بالای لیست منتقل گردید.'
            : orderType === 'urgent'
            ? 'نشان فوری برای آگهی فعال شد.'
            : 'اعتبار آگهی تمدید شد.'
        );
      } else {
        notify('فاکتور ارتقا صادر شد؛ کد پیگیری را در تب «مالی و ارتقا» ثبت کنید.');
        setTab('billing');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ثبت سفارش ارتقا ناموفق بود.');
    } finally {
      setPromotingKey(null);
    }
  };

  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Partial<Record<DashTab, HTMLButtonElement | null>>>({});
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);

  const updateTabScrollIndicators = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 4) {
      setCanScrollRight(false);
      setCanScrollLeft(false);
      return;
    }
    const scrolled = Math.abs(el.scrollLeft);
    setCanScrollRight(scrolled > 4);
    setCanScrollLeft(scrolled < maxScroll - 4);
  }, []);

  useEffect(() => {
    updateTabScrollIndicators();
    const el = tabsScrollRef.current;
    if (!el) return;
    const onResize = () => updateTabScrollIndicators();
    window.addEventListener('resize', onResize);
    const timer = window.setTimeout(updateTabScrollIndicators, 120);
    return () => {
      window.removeEventListener('resize', onResize);
      window.clearTimeout(timer);
    };
  }, [updateTabScrollIndicators, role, compactMobile]);

  useEffect(() => {
    const activeBtn = tabButtonRefs.current[tab];
    if (activeBtn && tabsScrollRef.current) {
      const container = tabsScrollRef.current;
      if (container.scrollWidth > container.clientWidth + 4) {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
    const timer = window.setTimeout(updateTabScrollIndicators, 320);
    return () => window.clearTimeout(timer);
  }, [tab, updateTabScrollIndicators]);

  const scrollTabs = (direction: 'right' | 'left') => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.round(el.clientWidth * 0.65));
    // In RTL, negative scrollBy moves toward the left (later tabs), positive toward the right (earlier tabs)
    el.scrollBy({ left: direction === 'left' ? -step : step, behavior: 'smooth' });
  };

  useEffect(() => {
    if (authUser) {
      setProfileName(authUser.fullName);
      setProfileCity(authUser.city || 'تهران');
      setProfileEmail(authUser.email || '');
      setProfileSmsOptIn(authUser.smsOptIn ?? true);
    }
  }, [authUser?.id, authUser?.fullName, authUser?.city, authUser?.email, authUser?.smsOptIn]);

  useEffect(() => {
    setProfileRole(authUser?.role || role);
  }, [authUser?.role, role]);

  const displayName = authUser?.fullName || profileName;
  const displayCity = authUser?.city || profileCity;
  const displayInitials = (() => {
    const cleanSource = displayName
      .trim()
      .split(/\s+/)
      .filter((p) => p && !/^\d+$/.test(p) && !/^[۰-۹]+$/.test(p));
    if (cleanSource.length === 0) return 'کا';
    if (cleanSource.length === 1) return cleanSource[0].slice(0, 2);
    return `${cleanSource[0][0]}${cleanSource[1][0]}`;
  })();
  const isPhoneVerified = Boolean(authUser?.phone);
  const isFullyVerified = Boolean(authUser?.verified);

  const favoriteListings = listings.filter((l) => favorites.includes(l.id));
  const roleRequests = requests.filter((r) => r.roleView === role);
  const activeRequests = roleRequests.filter(
    (r) => r.status === 'در انتظار تایید' || r.status === 'تایید شده' || r.status === 'در حال اجاره'
  );
  const historyRequests = roleRequests.filter(
    (r) => r.status === 'در حال اجاره' || r.status === 'پایان‌یافته' || r.status === 'لغو شده'
  );
  const myListings = listings
    .filter((l) =>
      authUser?.id
        ? l.ownerId === authUser.id
        : l.ownerId === 'owner-1' || l.ownerId === '1' || l.id.startsWith('lst-user-')
    )
    .map((l) => {
      const meta = ownerListingsMeta.find((m) => m.id === l.id);
      return meta
        ? { ...l, ownerEditCount: meta.ownerEditCount, editsRemaining: meta.editsRemaining }
        : l;
    });
  const nonActiveOwnerListings = ownerListingsMeta.filter((m) => m.status !== 'active');
  const pendingReviewCount = nonActiveOwnerListings.filter((m) => m.status === 'pending_review').length;
  const rejectedCount = nonActiveOwnerListings.filter((m) => m.status === 'rejected').length;
  const ownerRatingValue = (() => {
    if (authUser?.id && owners[authUser.id]) {
      return owners[authUser.id].rating;
    }
    if (myListings.length > 0) {
      return Number(
        (myListings.reduce((sum, item) => sum + item.rating, 0) / myListings.length).toFixed(1)
      );
    }
    return 5.0;
  })();
  const ownerRatingLabel = toPersianDigits(ownerRatingValue.toFixed(1)).replace('.', '٫');
  const ratingReviews = (
    role === 'owner' && myListings.length > 0 ? myListings : listings
  ).flatMap((item) =>
    (item.reviews ?? []).map((rv) => ({
      ...rv,
      listingId: item.id,
      listingTitle: item.title,
    }))
  );

  const tabs: { id: DashTab; label: string }[] = [
    { id: 'overview', label: 'خلاصه' },
    { id: 'listings', label: 'آگهی‌های من' },
    { id: 'stats', label: 'آمار آگهی‌ها' },
    { id: 'requests', label: role === 'owner' ? 'درخواست‌های دریافتی' : 'درخواست‌های ارسالی' },
    { id: 'history', label: 'اجاره‌های جاری و تاریخچه' },
    { id: 'billing', label: 'مالی و ارتقا' },
    { id: 'favorites', label: 'نشان‌شده‌ها' },
    { id: 'notifications', label: 'اعلان‌ها' },
    { id: 'settings', label: 'پروفایل و تنظیمات' },
  ];

  return (
    <div className={`max-w-7xl mx-auto ${compactMobile ? 'px-4 py-4 pb-20' : 'px-4 sm:px-6 lg:px-8 py-8 pb-16'} space-y-6`}>
      {/* Top Profile & Role Switch Banner */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#111827] dark:bg-[#14B8A6] text-white font-bold text-lg flex items-center justify-center shrink-0">
            {displayInitials}
          </div>
          <div>
            <h1 className="text-lg font-extrabold">{displayName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{displayCity}</span>
              <span>·</span>
              {isFullyVerified ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  هویت تایید شده
                </span>
              ) : isPhoneVerified ? (
                <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  شماره موبایل تایید شده
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  احراز هویت تکمیل نشده
                </span>
              )}
            </div>
          </div>
        </div>

        {authUser && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setTab('billing')}
              title="مشاهده کیف پول و سوابق مالی"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-xs font-bold hover:border-[#14B8A6] cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>
                کیف پول: <strong className="tabular-nums">{formatToman(walletBalance)}</strong>
              </span>
            </button>
            {authUser.isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>پنل مدیر</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Horizontal Carousel Tab Bar (swipeable + arrow navigation on mobile/overflow) */}
      <div className="relative border-b border-[#E2E8F0] dark:border-[#1E293B]">
        {canScrollRight && (
          <div className="absolute right-0 inset-y-0 z-10 flex items-center pl-4 bg-gradient-to-l from-[var(--app-bg)] via-[var(--app-bg)]/90 to-transparent pointer-events-none">
            <button
              type="button"
              onClick={() => scrollTabs('right')}
              aria-label="جابه‌جایی تب‌ها به راست"
              className="pointer-events-auto w-7 h-7 rounded-full border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 shadow-xs hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          ref={tabsScrollRef}
          onScroll={updateTabScrollIndicators}
          role="tablist"
          aria-label="بخش‌های حساب کاربری"
          className={`flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar snap-x snap-proximity scroll-smooth touch-pan-x pb-px ${
            canScrollRight ? 'pr-8' : ''
          } ${canScrollLeft ? 'pl-8' : ''}`}
        >
          {tabs.map((item) => {
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(node) => {
                  tabButtonRefs.current[item.id] = node;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTab(item.id)}
                className={`snap-start px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {canScrollLeft && (
          <div className="absolute left-0 inset-y-0 z-10 flex items-center pr-4 bg-gradient-to-r from-[var(--app-bg)] via-[var(--app-bg)]/90 to-transparent pointer-events-none">
            <button
              type="button"
              onClick={() => scrollTabs('left')}
              aria-label="جابه‌جایی تب‌ها به چپ"
              className="pointer-events-auto w-7 h-7 rounded-full border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 shadow-xs hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {(pendingReviewCount > 0 || rejectedCount > 0) && (
            <div
              className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                rejectedCount > 0
                  ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/25 text-rose-900 dark:text-rose-200'
                  : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {rejectedCount > 0 ? (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                )}
                <div className="space-y-0.5 leading-relaxed">
                  {rejectedCount > 0 && (
                    <p className="font-bold">
                      {toPersianDigits(rejectedCount)} آگهی شما رد شده و نیازمند اصلاح و ارسال مجدد است.
                    </p>
                  )}
                  {pendingReviewCount > 0 && (
                    <p className={rejectedCount > 0 ? '' : 'font-bold'}>
                      {toPersianDigits(pendingReviewCount)} آگهی شما در انتظار بررسی و تأیید مدیر است.
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('listings')}
                className={`px-3.5 py-2 rounded-xl font-bold shrink-0 cursor-pointer transition-colors ${
                  rejectedCount > 0
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                مشاهده در آگهی‌های من
              </button>
            </div>
          )}
          <div className={`grid grid-cols-2 ${compactMobile ? '' : 'lg:grid-cols-4'} gap-4`}>
            {(
              [
                {
                  id: 'primary',
                  label: role === 'owner' ? 'آگهی‌های فعال من' : 'آگهی‌های من',
                  value: myListings.length,
                  icon: Package,
                },
                {
                  id: 'requests',
                  label: role === 'owner' ? 'درخواست‌های دریافتی' : 'درخواست‌های فعال',
                  value: activeRequests.length,
                  icon: Bell,
                },
                {
                  id: 'rating',
                  label: 'میانگین امتیاز',
                  value: ownerRatingLabel,
                  icon: Star,
                },
                {
                  id: 'favorites',
                  label: 'کالاهای نشان‌شده',
                  value: favorites.length,
                  icon: Heart,
                },
              ] as const
            ).map(({ id, label, value, icon: Icon }) => {
              const isSelected = activeCard === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveCard((prev) => (prev === id ? null : id))}
                  className={`w-full text-right rounded-2xl border p-4 flex items-start justify-between gap-2 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/20 bg-teal-50/40 dark:bg-teal-950/25 shadow-xs'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6]/60'
                  }`}
                >
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
                    <div className="text-2xl font-extrabold mt-2 tabular-nums">
                      {typeof value === 'number' ? toPersianDigits(value) : value}
                    </div>
                  </div>
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-colors ${
                      isSelected ? 'text-[#0F766E] dark:text-[#2DD4BF]' : 'text-[#14B8A6]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {activeCard === null ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-sm">
                    {role === 'owner' ? 'آخرین درخواست‌های دریافتی' : 'آخرین درخواست‌های اجاره شما'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('requests')}
                    className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                  >
                    مشاهده همه
                  </button>
                </div>
                {roleRequests.length === 0 ? (
                  <p className="text-xs text-slate-500">درخواستی در این بخش ثبت نشده است.</p>
                ) : (
                  <div className="space-y-3">
                    {roleRequests.slice(0, 3).map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">{req.listingTitle}</div>
                          <div className="text-slate-500 mt-1 tabular-nums">
                            {req.startDateLabel} تا {req.endDateLabel} · {req.counterpartyName}
                          </div>
                        </div>
                        <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] shrink-0">
                          {req.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
                <h2 className="font-bold text-sm">اقدامات سریع</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setTab('billing')}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] text-right hover:border-[#14B8A6] transition-colors cursor-pointer"
                  >
                    <div className="font-bold">تکمیل احراز هویت و مالی</div>
                    <div className="text-slate-500 mt-1">ارسال اطلاعات هویتی و مدیریت پرداخت‌ها</div>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenMessages}
                    className="p-3.5 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] text-right hover:border-[#14B8A6] transition-colors cursor-pointer"
                  >
                    <div className="font-bold">مدیریت گفتگوها</div>
                    <div className="text-slate-500 mt-1">پاسخ سریع به پیام‌های کاربران</div>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveCard(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>بازگشت</span>
                  </button>
                  <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                  <h2 className="font-bold text-sm">
                    {activeCard === 'primary'
                      ? role === 'owner'
                        ? `آگهی‌های فعال من (${toPersianDigits(myListings.length)})`
                        : `آگهی‌های من (${toPersianDigits(myListings.length)})`
                      : activeCard === 'requests'
                      ? role === 'owner'
                        ? `درخواست‌های دریافتی (${toPersianDigits(roleRequests.length)})`
                        : `درخواست‌های فعال (${toPersianDigits(roleRequests.length)})`
                      : activeCard === 'rating'
                      ? 'میانگین امتیاز و نظرات کاربران'
                      : `کالاهای نشان‌شده (${toPersianDigits(favoriteListings.length)})`}
                  </h2>
                </div>

                {(activeCard === 'primary' || activeCard === 'favorites' || activeCard === 'requests') && (
                  <button
                    type="button"
                    onClick={() =>
                      setTab(
                        activeCard === 'requests'
                          ? 'requests'
                          : activeCard === 'primary'
                          ? 'listings'
                          : 'favorites'
                      )
                    }
                    className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                  >
                    مشاهده همه
                  </button>
                )}
              </div>

              {activeCard === 'favorites' &&
                (favoriteListings.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    هنوز کالایی را نشان نکرده‌اید.
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4`}>
                    {favoriteListings.map((item) => (
                      <ListingCard
                        key={item.id}
                        listing={item}
                        owner={owners[item.ownerId]}
                        isFavorite
                        onToggleFavorite={onToggleFavorite}
                        onSelect={onSelectListing}
                        layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                        concept={concept}
                      />
                    ))}
                  </div>
                ))}

              {activeCard === 'primary' &&
                (myListings.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <p className="text-xs text-slate-500">هنوز آگهی فعالی ثبت نکرده‌اید.</p>
                    <button
                      type="button"
                      onClick={onOpenWizard}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>ثبت اولین آگهی</span>
                    </button>
                  </div>
                ) : (
                  <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4`}>
                    {myListings.map((item) => (
                      <ListingCard
                        key={item.id}
                        listing={item}
                        owner={owners[item.ownerId]}
                        isFavorite={favorites.includes(item.id)}
                        onToggleFavorite={onToggleFavorite}
                        onSelect={onSelectListing}
                        layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                        concept={concept}
                      />
                    ))}
                  </div>
                ))}

              {activeCard === 'requests' &&
                (roleRequests.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    درخواستی در این بخش ثبت نشده است.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {roleRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="font-bold text-sm truncate">{req.listingTitle}</div>
                          <div className="text-slate-500 tabular-nums">
                            {req.startDateLabel} تا {req.endDateLabel} ({toPersianDigits(req.days)} روز) · طرف مقابل: {req.counterpartyName}
                          </div>
                          <div className="flex flex-wrap gap-4 pt-1 tabular-nums">
                            <span>
                              اجاره‌بها: <strong>{formatToman(req.rentalFee)}</strong>
                            </span>
                            <span>
                              ودیعه: <strong>{formatToman(req.deposit)}</strong>
                            </span>
                            {role === 'owner' && req.freeMonthlyApprovedLimit !== undefined && (
                              <span
                                className={
                                  (req.monthlyApprovedCount ?? 0) >= (req.freeMonthlyApprovedLimit ?? 5) &&
                                  (req.commissionPercent ?? 0) > 0
                                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                    : 'text-slate-500'
                                }
                              >
                                تأییدهای این ماه: {toPersianDigits(req.monthlyApprovedCount ?? 0)} از{' '}
                                {toPersianDigits(req.freeMonthlyApprovedLimit ?? 5)}
                                {(req.monthlyApprovedCount ?? 0) >= (req.freeMonthlyApprovedLimit ?? 5) &&
                                (req.commissionPercent ?? 0) > 0
                                  ? ` (کارمزد ${toPersianDigits(req.commissionPercent ?? 5)}٪)`
                                  : ' (رایگان)'}
                              </span>
                            )}
                          </div>
                          {role === 'owner' &&
                            req.commissionStatus === 'pending_payment' &&
                            (req.commissionAmount ?? 0) > 0 && (
                              <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] tabular-nums">
                                <span>
                                  کارمزد تأیید اجاره: <strong>{formatToman(req.commissionAmount ?? 0)}</strong> (
                                  {toPersianDigits(req.appliedCommissionPercent ?? req.commissionPercent ?? 5)}٪ از{' '}
                                  {formatToman(req.rentalFee)}، در انتظار پرداخت)
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  سهم اجاره‌گیرنده:{' '}
                                  {(req.renterCommissionAmount ?? 0) > 0
                                    ? `${formatToman(req.renterCommissionAmount ?? 0)} (${toPersianDigits(req.renterCommissionPercent ?? 0)}٪)`
                                    : `${toPersianDigits(req.renterCommissionPercent ?? 0)}٪ (رایگان)`}
                                </span>
                                {req.commissionOrderCode && onOpenOrderPayment && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenOrderPayment(req.commissionOrderCode ?? null)}
                                    className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                                  >
                                    پرداخت کارمزد
                                  </button>
                                )}
                              </div>
                            )}
                          {role === 'renter' &&
                            req.status !== 'در انتظار تایید' &&
                            req.status !== 'لغو شده' && (
                              <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                صورت‌حساب اجاره: <strong>{formatToman(req.rentalFee)}</strong> · سهم کارمزد
                                اجاره‌گیرنده:{' '}
                                {(req.renterCommissionAmount ?? 0) > 0
                                  ? `${formatToman(req.renterCommissionAmount ?? 0)} (${toPersianDigits(req.renterCommissionPercent ?? 0)}٪)`
                                  : `${toPersianDigits(req.renterCommissionPercent ?? 0)}٪ (رایگان)`}
                              </div>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                            {req.status}
                          </span>
                          {role === 'owner' && req.status === 'در انتظار تایید' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateRequestStatus(req.id, 'تایید شده')}
                                className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer"
                              >
                                {req.commissionStatus === 'pending_payment'
                                  ? 'پرداخت کارمزد و تایید'
                                  : 'تایید درخواست'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                              >
                                رد درخواست
                              </button>
                            </>
                          )}
                          {role === 'owner' && req.status === 'تایید شده' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateRequestStatus(req.id, 'در حال اجاره')}
                                className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer"
                              >
                                شروع اجاره
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                              >
                                لغو
                              </button>
                            </>
                          )}
                          {role === 'owner' && req.status === 'در حال اجاره' && (
                            <button
                              type="button"
                              onClick={() => onUpdateRequestStatus(req.id, 'پایان‌یافته')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                            >
                              اتمام اجاره
                            </button>
                          )}
                          {role === 'renter' &&
                            (req.status === 'در انتظار تایید' ||
                              req.status === 'تایید شده' ||
                              req.status === 'در حال اجاره') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setProtocolInitialTab('timing');
                                  setProtocolRequest(req);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] font-semibold cursor-pointer"
                              >
                                <CalendarPlus className="w-3.5 h-3.5" />
                                <span>تمدید تاریخ</span>
                              </button>
                            )}
                          {role === 'renter' && req.status === 'در انتظار تایید' && (
                            <button
                              type="button"
                              onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                              className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 font-semibold cursor-pointer"
                            >
                              لغو درخواست
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}

              {activeCard === 'rating' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        امتیاز کل حساب شما
                      </div>
                      <div className="text-2xl font-extrabold mt-1 flex items-center gap-1.5 tabular-nums">
                        <span>{ownerRatingLabel}</span>
                        <span className="text-xs font-medium text-slate-500">از ۵</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-amber-400" aria-label={`امتیاز ${ownerRatingLabel} از ۵`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-5 h-5 ${i < Math.round(ownerRatingValue) ? 'fill-current' : 'text-slate-300 dark:text-slate-700'}`}
                        />
                      ))}
                    </div>
                  </div>

                  {ratingReviews.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      هنوز نظری برای نمایش ثبت نشده است.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {ratingReviews.slice(0, 4).map((rv) => (
                        <button
                          key={rv.id}
                          type="button"
                          onClick={() => onSelectListing(rv.listingId)}
                          className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] text-right transition-colors space-y-2 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold">{rv.authorName}</span>
                            <span className="inline-flex items-center gap-1 text-amber-500 font-semibold tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-current" />
                              {toPersianDigits(rv.rating)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                            {rv.comment}
                          </p>
                          <div className="text-[11px] text-slate-400 truncate">
                            {rv.listingTitle} · {rv.date}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MY LISTINGS TAB */}
      {tab === 'listings' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">
              آگهی‌های ثبت‌شده ({toPersianDigits(myListings.length + nonActiveOwnerListings.length)})
            </h2>
            <button
              type="button"
              onClick={onOpenWizard}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              + افزودن آگهی جدید
            </button>
          </div>

          {nonActiveOwnerListings.length > 0 && (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-500" />
                  <span>آگهی‌های در انتظار بررسی، ردشده یا غیرفعال ({toPersianDigits(nonActiveOwnerListings.length)})</span>
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  این موارد تا پیش از تأیید یا فعال‌سازی برای عموم نمایش داده نمی‌شوند.
                </span>
              </div>

              <div className="space-y-3">
                {nonActiveOwnerListings.map((item) => {
                  const isEditingResubmit = resubmitEditingId === item.id;
                  const isConfirmingMetaDelete = confirmDeleteId === item.id;
                  const statusMeta = (() => {
                    switch (item.status) {
                      case 'pending_review':
                        return {
                          label: 'در انتظار تأیید مدیر',
                          className: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300',
                        };
                      case 'rejected':
                        return {
                          label: 'ردشده — نیازمند اصلاح',
                          className: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300',
                        };
                      case 'pending_payment':
                        return {
                          label: 'در انتظار پرداخت',
                          className: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300',
                        };
                      case 'paused':
                        return {
                          label: 'متوقف‌شده',
                          className: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
                        };
                      case 'expired':
                        return {
                          label: 'منقضی‌شده',
                          className: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
                        };
                      default:
                        return {
                          label: item.status,
                          className: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300',
                        };
                    }
                  })();

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-slate-900/60 p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="space-y-1 min-w-0">
                          <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{item.title}</div>
                          <div className="text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                            {item.city && (
                              <span>
                                {item.city}
                                {item.neighborhood ? ` · ${item.neighborhood}` : ''}
                              </span>
                            )}
                            {typeof item.priceDaily === 'number' && (
                              <span>اجاره روزانه: {formatToman(item.priceDaily)}</span>
                            )}
                            {typeof item.deposit === 'number' && (
                              <span>ودیعه: {formatToman(item.deposit)}</span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 w-fit ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      {item.status === 'rejected' && item.rejectionReason && (
                        <div className="rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/35 p-3 text-rose-800 dark:text-rose-200 leading-relaxed flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                          <div>
                            <span className="font-bold">دلیل رد توسط مدیر: </span>
                            <span>{item.rejectionReason}</span>
                          </div>
                        </div>
                      )}

                      {item.status === 'pending_payment' && (
                        <p className="text-[11px] text-teal-800 dark:text-teal-300 leading-relaxed">
                          این آگهی هنوز منتشر نشده است. پس از پرداخت هزینه ثبت آگهی در بخش «مالی و ارتقا»، برای بررسی ۱ تا ۲۴ ساعته تطابق با قوانین پلتفرم ارسال می‌شود.
                        </p>
                      )}

                      {item.status === 'pending_review' && (
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                          آگهی شما در صف بررسی تطابق با ضوابط و قوانین پلتفرم است و طی ۱ تا ۲۴ ساعت آینده پس از تأیید تیم مدیریت به‌صورت خودکار در سایت منتشر می‌شود.
                        </p>
                      )}

                      {!isEditingResubmit ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {item.status === 'rejected' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResubmitEditingId(item.id);
                                  setResubmitTitle(item.title);
                                  setResubmitDesc(item.description || '');
                                  setResubmitPrice(item.priceDaily !== undefined ? String(item.priceDaily) : '');
                                  setResubmitDeposit(item.deposit !== undefined ? String(item.deposit) : '0');
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>ویرایش و ارسال مجدد برای تأیید</span>
                              </button>
                            )}
                            {(item.status === 'pending_payment' || item.status === 'pending_review') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setResubmitEditingId(item.id);
                                  setResubmitTitle(item.title);
                                  setResubmitDesc(item.description || '');
                                  setResubmitPrice(item.priceDaily !== undefined ? String(item.priceDaily) : '');
                                  setResubmitDeposit(item.deposit !== undefined ? String(item.deposit) : '0');
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6] text-xs font-semibold cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                                <span>ویرایش آگهی</span>
                              </button>
                            )}
                            {(item.status === 'pending_payment' || item.status === 'expired') && (
                              <button
                                type="button"
                                onClick={() => setTab('billing')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>{item.status === 'pending_payment' ? 'پرداخت و ثبت کد پیگیری' : 'تمدید در مالی و ارتقا'}</span>
                              </button>
                            )}
                          </div>

                          {isConfirmingMetaDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteListing?.(item.id);
                                  setConfirmDeleteId(null);
                                  await loadOwnerListingsMeta();
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                              >
                                تایید حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                              >
                                انصراف
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const priceNum = Number(resubmitPrice);
                            const depositNum = Number(resubmitDeposit);
                            if (resubmitTitle.trim().length < 3 || !Number.isFinite(priceNum) || priceNum <= 0) {
                              notify('عنوان (حداقل ۳ حرف) و مبلغ اجاره روزانه معتبر را وارد کنید.');
                              return;
                            }
                            setResubmitting(true);
                            try {
                              await onUpdateListing?.(item.id, {
                                title: resubmitTitle.trim(),
                                ...(resubmitDesc.trim() ? { description: resubmitDesc.trim() } : {}),
                                priceDaily: Math.round(priceNum),
                                deposit: Math.max(0, Math.round(Number.isFinite(depositNum) ? depositNum : 0)),
                              });
                              setResubmitEditingId(null);
                              await loadOwnerListingsMeta();
                              notify(
                                item.status === 'rejected'
                                  ? 'آگهی اصلاح شد و مجدداً در صف بررسی مدیر قرار گرفت.'
                                  : 'تغییرات آگهی ذخیره شد.',
                              );
                            } catch (err) {
                              notify(
                                err instanceof Error
                                  ? err.message
                                  : item.status === 'rejected'
                                    ? 'ارسال مجدد آگهی ناموفق بود.'
                                    : 'ذخیره تغییرات ناموفق بود.',
                              );
                            } finally {
                              setResubmitting(false);
                            }
                          }}
                          className="rounded-xl border border-[#14B8A6]/50 bg-white dark:bg-[#111827] p-3.5 space-y-2.5"
                        >
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">عنوان آگهی</label>
                            <input
                              type="text"
                              value={resubmitTitle}
                              onChange={(e) => setResubmitTitle(e.target.value)}
                              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                              required
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">توضیحات آگهی</label>
                            <textarea
                              value={resubmitDesc}
                              onChange={(e) => setResubmitDesc(e.target.value)}
                              rows={3}
                              placeholder="مشخصات کامل کالا و شرایط تحویل را بنویسید..."
                              className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] resize-y"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">اجاره روزانه (تومان)</label>
                              <input
                                type="number"
                                value={resubmitPrice}
                                onChange={(e) => setResubmitPrice(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] tabular-nums"
                                required
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">ودیعه (تومان)</label>
                              <input
                                type="number"
                                value={resubmitDeposit}
                                onChange={(e) => setResubmitDeposit(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] tabular-nums"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setResubmitEditingId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                            >
                              انصراف
                            </button>
                            <button
                              type="submit"
                              disabled={resubmitting}
                              className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-60"
                            >
                              {resubmitting
                                ? 'در حال ارسال...'
                                : item.status === 'rejected'
                                  ? 'ذخیره و ارسال مجدد'
                                  : 'ذخیره تغییرات'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {myListings.length === 0 && nonActiveOwnerListings.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-10 text-center space-y-3">
              <p className="text-sm text-slate-500">هنوز آگهی فعالی ثبت نکرده‌اید.</p>
              <button
                type="button"
                onClick={onOpenWizard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت اولین آگهی</span>
              </button>
            </div>
          ) : myListings.length > 0 ? (
            <div className="space-y-3">
              {nonActiveOwnerListings.length > 0 && (
                <h3 className="text-sm font-bold">آگهی‌های فعال و منتشرشده ({toPersianDigits(myListings.length)})</h3>
              )}
              <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-5`}>
              {myListings.map((item) => {
                const isEditing = editingListingId === item.id;
                const isConfirmingDelete = confirmDeleteId === item.id;
                const canManage = Boolean(authUser?.id && item.ownerId === authUser.id);
                const editsRemaining = getListingEditsRemaining(item.status, item.ownerEditCount ?? 0);
                return (
                  <div key={item.id} className="space-y-2">
                    <ListingCard
                      listing={item}
                      owner={owners[item.ownerId]}
                      isFavorite={favorites.includes(item.id)}
                      onToggleFavorite={onToggleFavorite}
                      onSelect={onSelectListing}
                      layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                      concept={concept}
                    />
                    {canManage && !isEditing && (
                      <div className="space-y-2 px-1">
                        {item.status === 'pending_payment' && (
                          <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                            <span>در انتظار تأیید هزینه ثبت آگهی</span>
                            <button
                              type="button"
                              onClick={() => setTab('billing')}
                              className="underline cursor-pointer"
                            >
                              ثبت کد پیگیری
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={promotingKey === `pelle-${item.id}`}
                            onClick={() => void handleQuickPromote(item.id, 'pelle')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 hover:border-amber-500 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>پله</span>
                          </button>
                          <button
                            type="button"
                            disabled={promotingKey === `ladder-${item.id}`}
                            onClick={() => void handleQuickPromote(item.id, 'ladder')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                            <span>نردبان</span>
                          </button>
                          <button
                            type="button"
                            disabled={promotingKey === `urgent-${item.id}`}
                            onClick={() => void handleQuickPromote(item.id, 'urgent')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-rose-400 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Flame className="w-3.5 h-3.5 text-rose-500" />
                            <span>فوری</span>
                          </button>
                          <button
                            type="button"
                            disabled={promotingKey === `renew-${item.id}`}
                            onClick={() => void handleQuickPromote(item.id, 'renew')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-sky-400 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                            <span>تمدید</span>
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={editsRemaining === 0}
                            title={
                              editsRemaining === 0
                                ? 'سقف ویرایش این آگهی تکمیل شده است (حداکثر ۳ بار)'
                                : undefined
                            }
                            onClick={() => {
                              setEditingListingId(item.id);
                              setEditTitle(item.title);
                              setEditPriceDaily(String(item.priceDaily));
                              setEditDeposit(String(item.deposit));
                              setConfirmDeleteId(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6] text-xs font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                            <span>ویرایش سریع</span>
                            {editsRemaining === null ? (
                              <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                                ویرایش نامحدود
                              </span>
                            ) : editsRemaining > 0 ? (
                              <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                                {toPersianDigits(editsRemaining)} باقی‌مانده
                              </span>
                            ) : (
                              <span>تکمیل شده</span>
                            )}
                          </button>
                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteListing?.(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                تایید حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                              >
                                انصراف
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {canManage && isEditing && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const priceNum = Number(editPriceDaily);
                          const depositNum = Number(editDeposit);
                          if (!editTitle.trim() || !Number.isFinite(priceNum) || priceNum <= 0) return;
                          setSavingListing(true);
                          try {
                            await onUpdateListing?.(item.id, {
                              title: editTitle.trim(),
                              priceDaily: Math.round(priceNum),
                              deposit: Math.max(0, Math.round(Number.isFinite(depositNum) ? depositNum : 0)),
                            });
                            await loadOwnerListingsMeta();
                            setEditingListingId(null);
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'ذخیره ویرایش ناموفق بود.');
                          } finally {
                            setSavingListing(false);
                          }
                        }}
                        className="rounded-xl border border-[#14B8A6]/50 bg-white dark:bg-[#111827] p-3 space-y-2.5 text-xs"
                      >
                        <p className="text-[11px] text-slate-500">
                          {editsRemaining === null
                            ? 'این آگهی هنوز منتشر نشده است؛ ویرایش آن نامحدود است.'
                            : `ویرایش‌های باقی‌مانده این آگهی: ${toPersianDigits(editsRemaining)} از ${toPersianDigits(MAX_LISTING_OWNER_EDITS)} بار`}
                        </p>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="عنوان آگهی"
                          className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={editPriceDaily}
                            onChange={(e) => setEditPriceDaily(e.target.value)}
                            placeholder="اجاره روزانه"
                            className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                          />
                          <input
                            type="number"
                            value={editDeposit}
                            onChange={(e) => setEditDeposit(e.target.value)}
                            placeholder="ودیعه"
                            className="h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingListingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                          >
                            انصراف
                          </button>
                          <button
                            type="submit"
                            disabled={savingListing}
                            className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer disabled:opacity-60"
                          >
                            {savingListing ? 'در حال ذخیره...' : 'ذخیره'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
            </div>
          ) : null}
        </div>
      )}

      {/* LISTING STATISTICS TAB */}
      {tab === 'stats' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="inline-flex items-center gap-2 text-base font-bold">
                <BarChart3 className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                آمار آگهی‌های شما
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                بازدید، درخواست‌های اجاره، نشان‌شده‌ها و امتیاز هر آگهی فقط به شما نمایش داده می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadListingStats()}
              disabled={statsLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold hover:border-[#14B8A6] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${statsLoading ? 'animate-spin' : ''}`} />
              به‌روزرسانی
            </button>
          </div>

          {statsLoading && (
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              در حال دریافت آمار آگهی‌ها…
            </div>
          )}

          {!statsLoading && statsError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3">
              <span>{statsError}</span>
              <button
                type="button"
                onClick={() => void loadListingStats()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {!statsLoading && !statsError && listingStats?.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-[#111827] p-10 text-center">
              <BarChart3 className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">هنوز آگهی‌ای ثبت نکرده‌اید</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                پس از انتشار اولین آگهی، آمار بازدید و درخواست‌های آن اینجا نمایش داده می‌شود.
              </p>
            </div>
          )}

          {!statsLoading && !statsError && listingStats && listingStats.length > 0 && (
            <>
              {incomeTrend && (
                <section className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="inline-flex items-center gap-2 text-sm font-bold">
                        <TrendingUp className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                        روند درآمد اجاره
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        مجموع مبلغ اجاره درخواست‌های تأییدشده در ۱۲ ماه اخیر، بر اساس ماه تأیید درخواست
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 tabular-nums">
                        مجموع درآمد: <b>{formatToman(incomeTrend.totalAllTime)}</b>
                      </span>
                      <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 px-2.5 py-1 tabular-nums">
                        این ماه: <b>{formatToman(incomeTrend.thisMonthAmount)}</b>
                      </span>
                      {incomeTrend.growthPercent !== null && (
                        <span
                          className={`rounded-full px-2.5 py-1 tabular-nums ${
                            incomeTrend.growthPercent >= 0
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          }`}
                        >
                          {incomeTrend.growthPercent >= 0 ? '▲' : '▼'}{' '}
                          {toPersianDigits(Math.abs(incomeTrend.growthPercent).toFixed(1))}٪ نسبت به
                          ماه قبل
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto pb-1" dir="rtl">
                    {(() => {
                      const maxAmount = Math.max(1, ...incomeTrend.series.map((b) => b.amount));
                      return (
                        <div className="flex items-end gap-2 h-36 min-w-[560px]">
                          {incomeTrend.series.map((b, idx) => {
                            const isCurrentMonth = idx === incomeTrend.series.length - 1;
                            return (
                              <div
                                key={b.key}
                                className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                                title={`${b.label} — ${formatToman(b.amount)}${
                                  b.requests > 0
                                    ? ` (${toPersianDigits(b.requests)} اجاره تأییدشده)`
                                    : ''
                                }`}
                              >
                                {b.amount > 0 && (
                                  <span className="text-[9px] font-bold tabular-nums whitespace-nowrap text-[#0F766E] dark:text-[#2DD4BF]">
                                    {formatCompactToman(b.amount)}
                                  </span>
                                )}
                                <div
                                  className={`w-full max-w-10 rounded-t-md ${
                                    b.amount > 0
                                      ? isCurrentMonth
                                        ? 'bg-[#0F766E]'
                                        : 'bg-[#14B8A6]'
                                      : 'bg-slate-200 dark:bg-slate-700'
                                  }`}
                                  style={{
                                    height:
                                      b.amount > 0
                                        ? `${Math.max(10, (b.amount / maxAmount) * 100)}%`
                                        : '6px',
                                  }}
                                />
                                <span className="text-[10px] tabular-nums text-slate-400 whitespace-nowrap">
                                  {b.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {incomeTrend.totalAllTime === 0 && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      هنوز درآمد اجاره‌ای ثبت نشده است؛ پس از تأیید اولین درخواست اجاره، روند درآمد
                      شما اینجا نمایش داده می‌شود.
                    </p>
                  )}
                </section>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 text-center">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">مجموع بازدیدها</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums">
                    {toPersianDigits(listingStats.reduce((s, i) => s + i.viewsTotal, 0))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 text-center">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">مجموع درخواست‌ها</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums">
                    {toPersianDigits(listingStats.reduce((s, i) => s + i.requestsCount, 0))}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 text-center">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">مجموع نشان‌شده‌ها</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums">
                    {toPersianDigits(listingStats.reduce((s, i) => s + i.favoritesCount, 0))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {listingStats.map((item) => {
                  const statusMeta =
                    LISTING_STATUS_META[item.status] ?? {
                      label: item.status,
                      cls: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                    };
                  const maxDaily = Math.max(1, ...item.dailySeries.map((d) => d.count));
                  const tiles: { label: string; icon: React.ReactNode; value: string; hint?: string }[] = [
                    { label: 'بازدید کل', icon: <Eye className="w-4 h-4" />, value: toPersianDigits(item.viewsTotal) },
                    {
                      label: 'بازدید ۷ روز اخیر',
                      icon: <BarChart3 className="w-4 h-4" />,
                      value: toPersianDigits(item.viewsLast7Days),
                    },
                    {
                      label: 'درخواست دریافتی',
                      icon: <FileCheck2 className="w-4 h-4" />,
                      value: toPersianDigits(item.requestsCount),
                    },
                    {
                      label: 'نشان‌شده‌ها',
                      icon: <Heart className="w-4 h-4" />,
                      value: toPersianDigits(item.favoritesCount),
                    },
                    {
                      label: 'امتیاز آگهی',
                      icon: <Star className="w-4 h-4 fill-amber-400 text-amber-400" />,
                      value:
                        item.reviewCount > 0
                          ? toPersianDigits(item.avgRating.toFixed(1))
                          : '—',
                      hint: item.reviewCount > 0 ? `${toPersianDigits(item.reviewCount)} نظر` : 'بدون نظر',
                    },
                    {
                      label: 'نرخ تبدیل',
                      icon: <Percent className="w-4 h-4" />,
                      value: `${toPersianDigits(item.conversionRate)}٪`,
                      hint: 'درخواست از هر بازدید',
                    },
                  ];
                  return (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3"
                    >
                      <div className="flex items-center gap-3">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.title}
                            className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#E2E8F0] dark:border-slate-700"
                            loading="lazy"
                          />
                        ) : (
                          <span className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            <Package className="w-6 h-6 text-slate-400" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="font-bold text-sm truncate">{item.title}</h4>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className={`px-2 py-0.5 rounded-full font-semibold ${statusMeta.cls}`}>
                              {statusMeta.label}
                            </span>
                            {item.expiresAt && (
                              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                انقضا:{' '}
                                {new Date(item.expiresAt).toLocaleDateString('fa-IR')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 lg:grid-cols-6 gap-2">
                        {tiles.map((tile) => (
                          <div
                            key={tile.label}
                            className="rounded-xl bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-center"
                          >
                            <div className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                              <span className="text-[#0F766E] dark:text-[#2DD4BF]">{tile.icon}</span>
                              {tile.label}
                            </div>
                            <div className="mt-0.5 text-base font-extrabold tabular-nums">{tile.value}</div>
                            {tile.hint && (
                              <div className="text-[10px] tabular-nums text-slate-400">{tile.hint}</div>
                            )}
                          </div>
                        ))}
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                          روند بازدید ۷ روز اخیر
                        </div>
                        <div className="flex items-end gap-1.5 h-20" dir="rtl">
                          {item.dailySeries.map((d) => {
                            const dayDate = new Date(`${d.date}T12:00:00Z`);
                            return (
                              <div
                                key={d.date}
                                className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                                title={`${dayDate.toLocaleDateString('fa-IR')} — ${toPersianDigits(d.count)} بازدید`}
                              >
                                {d.count > 0 && (
                                  <span className="text-[10px] font-bold tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                                    {toPersianDigits(d.count)}
                                  </span>
                                )}
                                <div
                                  className={`w-full max-w-10 rounded-t-md ${
                                    d.count > 0
                                      ? 'bg-[#14B8A6]'
                                      : 'bg-slate-200 dark:bg-slate-700'
                                  }`}
                                  style={{ height: `${Math.max(10, (d.count / maxDaily) * 100)}%` }}
                                />
                                <span className="text-[10px] tabular-nums text-slate-400">
                                  {dayDate.toLocaleDateString('fa-IR', { day: 'numeric' })}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* REQUESTS & HISTORY TABS */}
      {(tab === 'requests' || tab === 'history') && (() => {
        const listToRender = tab === 'requests' ? activeRequests : historyRequests;
        return (
          <div className="space-y-4">
            {listToRender.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-10 text-center text-sm text-slate-500">
                {tab === 'requests'
                  ? 'درخواست فعالی در این بخش ثبت نشده است.'
                  : 'موردی در تاریخچه اجاره‌های شما وجود ندارد.'}
              </div>
            ) : (
              listToRender.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {req.startDateLabel} تا {req.endDateLabel} ({toPersianDigits(req.days)} روز)
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        طرف مقابل: {req.counterpartyName}
                        {req.counterpartyVerified && (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                        )}
                      </span>
                      {req.contractCode && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums font-semibold" dir="ltr">
                            {req.contractCode}
                          </span>
                        </>
                      )}
                      {role === 'owner' && req.counterpartyRenterRating !== undefined && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 tabular-nums">
                            <Star className="w-3 h-3 fill-current" />
                            {toPersianDigits(req.counterpartyRenterRating.toFixed(1))}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-bold text-sm sm:text-base">{req.listingTitle}</h3>
                    <div className="flex flex-wrap gap-4 text-xs pt-1 tabular-nums">
                      <span>
                        اجاره‌بها: <strong>{formatToman(req.rentalFee)}</strong>
                      </span>
                      <span>
                        ودیعه: <strong>{formatToman(req.deposit)}</strong>
                      </span>
                      {role === 'owner' && req.freeMonthlyApprovedLimit !== undefined && (
                        <span
                          className={
                            (req.monthlyApprovedCount ?? 0) >= (req.freeMonthlyApprovedLimit ?? 5) &&
                            (req.commissionPercent ?? 0) > 0
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : 'text-slate-500'
                          }
                        >
                          تأییدهای این ماه: {toPersianDigits(req.monthlyApprovedCount ?? 0)} از{' '}
                          {toPersianDigits(req.freeMonthlyApprovedLimit ?? 5)}
                          {(req.monthlyApprovedCount ?? 0) >= (req.freeMonthlyApprovedLimit ?? 5) &&
                          (req.commissionPercent ?? 0) > 0
                            ? ` (کارمزد ${toPersianDigits(req.commissionPercent ?? 5)}٪)`
                            : ' (رایگان)'}
                        </span>
                      )}
                    </div>
                    {role === 'owner' &&
                      req.commissionStatus === 'pending_payment' &&
                      (req.commissionAmount ?? 0) > 0 && (
                        <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs tabular-nums">
                          <span>
                            برای تأیید این اجاره، کارمزد{' '}
                            <strong>{formatToman(req.commissionAmount ?? 0)}</strong> (
                            {toPersianDigits(req.appliedCommissionPercent ?? req.commissionPercent ?? 5)}٪ از{' '}
                            {formatToman(req.rentalFee)}) را پرداخت کنید. سهم اجاره‌گیرنده:{' '}
                            {(req.renterCommissionAmount ?? 0) > 0
                              ? `${formatToman(req.renterCommissionAmount ?? 0)} (${toPersianDigits(req.renterCommissionPercent ?? 0)}٪)`
                              : `${toPersianDigits(req.renterCommissionPercent ?? 0)}٪ (رایگان)`}
                          </span>
                          {req.commissionOrderCode && onOpenOrderPayment && (
                            <button
                              type="button"
                              onClick={() => onOpenOrderPayment(req.commissionOrderCode ?? null)}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              پرداخت کارمزد و تأیید
                            </button>
                          )}
                        </div>
                      )}
                    {role === 'owner' &&
                      (req.commissionStatus === 'paid' || req.commissionStatus === 'waived') &&
                      (req.commissionAmount ?? 0) > 0 && (
                        <div className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          کارمزد سایت ({formatToman(req.commissionAmount ?? 0)}) پرداخت شده است.
                        </div>
                      )}
                    {role === 'renter' &&
                      req.status !== 'در انتظار تایید' &&
                      req.status !== 'لغو شده' && (
                        <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          صورت‌حساب اجاره: <strong>{formatToman(req.rentalFee)}</strong> · سهم کارمزد
                          اجاره‌گیرنده:{' '}
                          {(req.renterCommissionAmount ?? 0) > 0
                            ? `${formatToman(req.renterCommissionAmount ?? 0)} (${toPersianDigits(req.renterCommissionPercent ?? 0)}٪)`
                            : `${toPersianDigits(req.renterCommissionPercent ?? 0)}٪ (رایگان)`}
                        </div>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF] ml-2">
                      {req.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setProtocolInitialTab('contract');
                        setProtocolRequest(req);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] hover:border-[#14B8A6] text-xs font-semibold cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>رسید و تحویل امن</span>
                    </button>
                    {role === 'renter' &&
                      (req.status === 'در انتظار تایید' ||
                        req.status === 'تایید شده' ||
                        req.status === 'در حال اجاره') && (
                        <button
                          type="button"
                          onClick={() => {
                            setProtocolInitialTab('timing');
                            setProtocolRequest(req);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-semibold cursor-pointer"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>تمدید تاریخ</span>
                        </button>
                      )}
                    {role === 'owner' && req.status === 'در انتظار تایید' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onUpdateRequestStatus(req.id, 'تایید شده')}
                          className="px-3.5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                        >
                          {req.commissionStatus === 'pending_payment'
                            ? 'پرداخت کارمزد و تایید'
                            : 'تایید درخواست'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          رد درخواست
                        </button>
                      </>
                    )}
                    {role === 'owner' && req.status === 'تایید شده' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onUpdateRequestStatus(req.id, 'در حال اجاره')}
                          className="px-3.5 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                        >
                          شروع اجاره
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          لغو
                        </button>
                      </>
                    )}
                    {role === 'owner' && req.status === 'در حال اجاره' && (
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'پایان‌یافته')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        اتمام اجاره
                      </button>
                    )}
                    {role === 'renter' && req.status === 'در انتظار تایید' && (
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'لغو شده')}
                        className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                      >
                        لغو درخواست
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        );
      })()}

      {/* BILLING & PROMOTION TAB */}
      {tab === 'billing' && (
        <BillingAndPromotionPanel
          settings={monetizationSettings}
          authUser={authUser}
          onShowToast={notify}
          onChanged={onRefreshUserData}
          focusOrderCode={billingFocusOrderCode}
          fallbackReason={billingFallbackReason}
          onClearFallback={onClearBillingFallback}
        />
      )}

      {/* FAVORITES TAB */}
      {tab === 'favorites' && (
        favoriteListings.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-10 text-center text-sm text-slate-500">
            هنوز کالایی را نشان نکرده‌اید.
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compactMobile ? '' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-5`}>
            {favoriteListings.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                layout={compactMobile ? 'mobile-horizontal' : 'grid'}
                concept={concept}
              />
            ))}
          </div>
        )
      )}

      {/* NOTIFICATIONS TAB */}
      {tab === 'notifications' && (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          <div className="p-4 flex items-center justify-between">
            <span className="font-bold text-sm">اعلان‌ها</span>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
            >
              علامت‌گذاری همه به عنوان خوانده‌شده
            </button>
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              اعلانی برای نمایش وجود ندارد.
            </div>
          ) : (
            notifications.map((nt) => {
              const isOpen = openNotificationId === nt.id;
              const needsPaymentAction = isPaymentActionNotification(nt);
              const linkedOrderCode = extractOrderCodeFromNotification(nt.title, nt.description);
              const typeBadge =
                needsPaymentAction
                  ? 'پرداخت'
                  : nt.type === 'request'
                  ? 'درخواست'
                  : nt.type === 'message'
                  ? 'پیام'
                  : nt.type === 'security'
                  ? 'امنیت حساب'
                  : nt.type === 'safety'
                  ? 'امنیت'
                  : 'اطلاع‌رسانی';

              return (
                <div
                  key={nt.id}
                  className={`transition-colors ${
                    isOpen
                      ? 'bg-teal-50/35 dark:bg-teal-950/20'
                      : nt.read
                      ? 'bg-white dark:bg-[#111827]'
                      : 'bg-teal-50/40 dark:bg-teal-950/20'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      const nextOpen = isOpen ? null : nt.id;
                      setOpenNotificationId(nextOpen);
                      if (!nt.read) {
                        onMarkNotificationRead?.(nt.id);
                      }
                    }}
                    className="w-full p-4 text-right space-y-1.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        {!nt.read && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#14B8A6] shrink-0"
                            aria-label="خوانده‌نشده"
                          />
                        )}
                        <strong className="font-bold text-[#0F766E] dark:text-[#2DD4BF] truncate">
                          {nt.title}
                        </strong>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-slate-500">{nt.timeAgo}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 transition-transform ${
                            isOpen ? 'rotate-180 text-[#0F766E] dark:text-[#2DD4BF]' : ''
                          }`}
                        />
                      </span>
                    </div>
                    {!isOpen && (
                      <p className="text-xs text-black dark:text-slate-100 leading-relaxed line-clamp-1">
                        {nt.description}
                      </p>
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3 border-t border-teal-100/80 dark:border-slate-800 pt-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-100/80 dark:bg-teal-900/50 text-[#0F766E] dark:text-[#2DD4BF] font-bold">
                          {typeBadge}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          وضعیت: خوانده‌شده
                        </span>
                        {linkedOrderCode && (
                          <span
                            dir="ltr"
                            className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                          >
                            {linkedOrderCode}
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-xs text-black dark:text-slate-100 leading-7 whitespace-pre-line">
                        {nt.description}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {nt.type === 'request' && (
                          <button
                            type="button"
                            onClick={() => setTab('requests')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <span>مشاهده درخواست‌ها</span>
                          </button>
                        )}
                        {nt.type === 'message' && (
                          <button
                            type="button"
                            onClick={onOpenMessages}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <span>مشاهده گفتگوها</span>
                          </button>
                        )}
                        {nt.type === 'safety' && (
                          <button
                            type="button"
                            onClick={onOpenSafety}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors"
                          >
                            <span>اعتماد و امنیت</span>
                          </button>
                        )}
                        {needsPaymentAction && (
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenOrderPayment) onOpenOrderPayment(linkedOrderCode);
                              else setTab('billing');
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                          >
                            <Wallet className="w-4 h-4" />
                            <span>پرداخت و تکمیل سفارش</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SETTINGS TAB */}
      {tab === 'settings' && (
        <>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSettingsError(null);
            setSavedSettings(false);
            const cleanName = profileName.trim();
            const cleanCity = profileCity.trim();
            const cleanEmail = profileEmail.trim();
            if (cleanName.length < 2) {
              setSettingsError('نام نمایشی باید حداقل ۲ حرف باشد.');
              return;
            }
            if (cleanCity.length < 2) {
              setSettingsError('نام شهر باید حداقل ۲ حرف باشد.');
              return;
            }
            if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
              setSettingsError('فرمت ایمیل واردشده معتبر نیست.');
              return;
            }
            setSavingSettings(true);
            try {
              if (onUpdateProfile) {
                await onUpdateProfile({
                  fullName: cleanName,
                  city: cleanCity,
                  email: cleanEmail,
                  role: profileRole,
                  smsOptIn: profileSmsOptIn,
                });
              }
              setSavedSettings(true);
              setTimeout(() => setSavedSettings(false), 3000);
            } catch (err) {
              setSettingsError(
                err instanceof Error ? err.message : 'ذخیره تغییرات با خطا مواجه شد.'
              );
            } finally {
              setSavingSettings(false);
            }
          }}
          className="max-w-2xl rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-5 text-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <Settings className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>تنظیمات حساب و نمایش</span>
            </div>
            {authUser?.phone && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                <ShieldCheck className="w-3.5 h-3.5" />
                {toPersianDigits(authUser.phone)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                نام و نام خانوادگی (نام نمایشی)
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="مثال: مهدی خرازی اصل"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20 outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                شهر پیش‌فرض
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                list="ejareh-cities-list"
                value={profileCity}
                onChange={(e) => setProfileCity(e.target.value)}
                placeholder="مثال: تهران، دهدشت، شیراز..."
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20 outline-none"
              />
              <datalist id="ejareh-cities-list">
                {CITIES.filter((c) => c !== 'همه شهرها').map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                ایمیل (اختیاری)
              </span>
              <input
                type="email"
                dir="ltr"
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                placeholder="example@email.com"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20 outline-none text-left"
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                نقش پیش‌فرض حساب
              </span>
              <div className="grid grid-cols-2 gap-2 h-11 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => setProfileRole('renter')}
                  className={`rounded-lg font-semibold transition-colors cursor-pointer ${
                    profileRole === 'renter'
                      ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  اجاره‌کننده
                </button>
                <button
                  type="button"
                  onClick={() => setProfileRole('owner')}
                  className={`rounded-lg font-semibold transition-colors cursor-pointer ${
                    profileRole === 'owner'
                      ? 'bg-white dark:bg-slate-700 text-[#0F766E] dark:text-[#2DD4BF] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  صاحب کالا
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between py-2 border-t border-slate-100 dark:border-slate-800 pt-4 cursor-pointer">
            <span>حالت تاریک (Dark Mode)</span>
            <input
              type="checkbox"
              checked={darkMode}
              onChange={onToggleDarkMode}
              className="w-4 h-4 accent-[#14B8A6]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
            <span className="space-y-0.5">
              <span className="block text-xs font-bold">دریافت پیامک در کنار اعلان درون‌برنامه‌ای (اختیاری)</span>
              <span className="block text-[11px] text-slate-500">
                تمام اعلان‌های ثبت، تأیید، رد و یادآوری تمدید آگهی همیشه در بخش اعلان‌های سایت و اپلیکیشن نمایش داده می‌شوند و پیامک فقط در صورت فعال‌سازی یا شرایط اضطراری ارسال می‌گردد.
              </span>
            </span>
            <input
              type="checkbox"
              checked={profileSmsOptIn}
              onChange={(e) => setProfileSmsOptIn(e.target.checked)}
              className="w-4 h-4 accent-[#14B8A6] shrink-0"
            />
          </label>

          {settingsError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {settingsError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingSettings}
              className="px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-xs font-bold cursor-pointer transition-colors disabled:opacity-60"
            >
              {savingSettings ? 'در حال ذخیره...' : 'ذخیره اطلاعات'}
            </button>
            {savedSettings && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                اطلاعات با موفقیت ذخیره و در تمام بخش‌ها بروزرسانی شد.
              </span>
            )}
          </div>

          {authUser && onLogoutAll && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                امنیت حساب و نشست‌ها
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                ورود شما به‌صورت امن تا ۱۴ روز روی این دستگاه باقی می‌ماند. اگر روی دستگاه دیگری وارد شده‌اید یا به حساب خود مشکوک هستید، می‌توانید همه نشست‌های فعال را هم‌زمان لغو کنید.
              </p>
              <button
                type="button"
                onClick={onLogoutAll}
                className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors cursor-pointer"
              >
                خروج از همه دستگاه‌ها
              </button>
            </div>
          )}
        </form>

        {/* Active sessions & devices */}
        <div className="max-w-2xl rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4 text-sm mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              <ShieldCheck className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>دستگاه‌ها و نشست‌های فعال</span>
            </div>
            <button
              type="button"
              onClick={() => void loadUserSessions()}
              disabled={sessionsLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold hover:border-[#14B8A6] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} />
              به‌روزرسانی
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            ورود از دستگاه یا مرورگر ناشناس با یک اعلان امنیتی به شما اطلاع داده می‌شود. اگر نشستی را
            نمی‌شناسید، آن را لغو کنید تا آن دستگاه فوراً از حساب شما خارج شود.
          </p>

          {sessionsError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
              <span>{sessionsError}</span>
              <button
                type="button"
                onClick={() => void loadUserSessions()}
                className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 cursor-pointer"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {sessionsNotice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 dark:border-teal-900/50 dark:bg-teal-950/30 px-3 py-2 text-xs text-teal-800 dark:text-teal-200">
              {sessionsNotice}
            </div>
          )}

          {sessionsLoading && (
            <p className="text-xs text-slate-500 dark:text-slate-400">در حال دریافت نشست‌های فعال…</p>
          )}

          {!sessionsLoading && userSessions !== null && userSessions.length === 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">نشست فعالی یافت نشد.</p>
          )}

          {userSessions !== null && userSessions.length > 0 && (
            <>
              <ul className="divide-y divide-[#EEF2F7] dark:divide-slate-800">
                {userSessions.map((s) => (
                  <li key={s.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm">{s.deviceLabel}</span>
                        {s.isCurrent && (
                          <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 px-2 py-0.5 text-[10px] font-bold">
                            این دستگاه
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums leading-relaxed">
                        {s.ipAddress ? (
                          <>
                            آی‌پی: <span dir="ltr">{s.ipAddress}</span>
                          </>
                        ) : (
                          'آی‌پی ثبت نشده'
                        )}
                        {' · ورود: '}
                        {new Date(s.createdAt).toLocaleString('fa-IR')}
                        {' · آخرین فعالیت: '}
                        {new Date(s.lastSeenAt).toLocaleString('fa-IR')}
                      </div>
                      {s.userAgent && (
                        <div
                          className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500 truncate max-w-md"
                          dir="ltr"
                          title={s.userAgent}
                        >
                          {s.userAgent}
                        </div>
                      )}
                    </div>
                    {!s.isCurrent && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeSession(s.id)}
                        disabled={revokingSessionId === s.id}
                        className="shrink-0 rounded-lg border border-rose-200 dark:border-rose-900/60 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-60 cursor-pointer"
                      >
                        {revokingSessionId === s.id ? 'در حال لغو…' : 'لغو نشست'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void handleRevokeOtherSessions()}
                disabled={revokingOthers}
                className="px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {revokingOthers ? 'در حال لغو…' : 'خروج از همه دستگاه‌های دیگر'}
              </button>
            </>
          )}
        </div>

        {/* Layer 1: KYC Verification Card */}
        {authUser && (
          <div className="max-w-2xl rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold">
                <ShieldCheck className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>لایه ۱ امنیت: احراز هویت (کد ملی و کارت بانکی)</span>
              </div>
              <span className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                {authUser.kycStatus === 'verified'
                  ? 'تأیید شده'
                  : authUser.kycStatus === 'pending'
                  ? 'در حال بررسی مدیر'
                  : authUser.kycStatus === 'rejected'
                  ? 'نیاز به ارسال مجدد'
                  : 'تکمیل نشده'}
              </span>
            </div>

            {authUser.kycStatus === 'verified' ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                هویت شما تأیید شده است و نشان «مالک تأیید شده» در کنار آگهی‌ها و قراردادهای شما نمایش داده می‌شود.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  برای افزایش اعتماد طرف مقابل و جلوگیری از سوءاستفاده، کد ملی ۱۰ رقمی و ۴ رقم آخر کارت بانکی به‌نام خودتان را ثبت کنید.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-semibold">کد ملی ۱۰ رقمی</span>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={10}
                      value={kycNationalCode}
                      onChange={(e) => setKycNationalCode(normalizeDigits(e.target.value).slice(0, 10))}
                      placeholder="0012345678"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums focus:border-[#14B8A6]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold">۴ رقم آخر کارت بانکی</span>
                    <input
                      type="text"
                      dir="ltr"
                      maxLength={4}
                      value={kycCardLast4}
                      onChange={(e) => setKycCardLast4(normalizeDigits(e.target.value).slice(0, 4))}
                      placeholder="1234"
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums focus:border-[#14B8A6]"
                    />
                  </label>
                </div>
                {kycMessage && (
                  <div
                    className={`p-2.5 rounded-xl border ${
                      kycMessage.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {kycMessage.text}
                  </div>
                )}
                <button
                  type="button"
                  disabled={kycSubmitting}
                  onClick={async () => {
                    setKycMessage(null);
                    if (!isValidIranianNationalCode(kycNationalCode)) {
                      setKycMessage({ type: 'err', text: 'کد ملی واردشده معتبر نیست.' });
                      return;
                    }
                    if (!/^\d{4}$/.test(kycCardLast4)) {
                      setKycMessage({ type: 'err', text: 'لطفاً دقیقاً ۴ رقم آخر کارت بانکی را وارد کنید.' });
                      return;
                    }
                    setKycSubmitting(true);
                    try {
                      await apiSubmitKyc({
                        fullName: profileName.trim() || authUser.fullName,
                        nationalCode: kycNationalCode,
                        bankCardLast4: kycCardLast4,
                      });
                      await onRefreshUserData?.();
                      setKycMessage({ type: 'ok', text: 'اطلاعات هویتی ثبت شد و برای بررسی مدیر ارسال گردید.' });
                      notify('درخواست احراز هویت ثبت شد.');
                    } catch (err) {
                      setKycMessage({
                        type: 'err',
                        text: err instanceof Error ? err.message : 'ثبت احراز هویت ناموفق بود.',
                      });
                    } finally {
                      setKycSubmitting(false);
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {kycSubmitting ? 'در حال ارسال...' : 'ثبت و ارسال برای تأیید هویت'}
                </button>
              </div>
            )}
          </div>
        )}
        </>
      )}

      {protocolRequest && (
        <RentalProtocolModal
          request={protocolRequest}
          role={role}
          initialTab={protocolInitialTab}
          onClose={() => setProtocolRequest(null)}
          onUpdated={async () => {
            await onRefreshUserData?.();
          }}
          onShowToast={notify}
        />
      )}
    </div>
  );
};
