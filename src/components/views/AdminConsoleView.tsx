import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Ban,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Edit3,
  FileText,
  Plus,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  apiAdminBulkReviewListings,
  apiAdminDeleteBlacklist,
  apiAdminDeleteListing,
  apiAdminDeleteOrder,
  apiAdminFetchCms,
  apiAdminNotifyUser,
  apiAdminReviewKyc,
  apiAdminReviewListing,
  apiAdminReviewOrder,
  apiAdminSetBlacklist,
  apiAdminUpdateListing,
  apiAdminUpdateReportStatus,
  apiAdminUpdateUserControls,
  apiFetchAdminOverview,
  apiUpdateAdminSettings,
  type AdminOverviewPayload,
} from '../../lib/api';
import type {
  MonetizationSettings,
  PaymentOrder,
  SiteCmsPayload,
  SiteCmsSettings,
} from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import type { AdminListingUpdatePatch } from '../admin/AdminListingsQueue';

// Per-tab code splitting: each admin tab panel loads on demand and
// suspends behind AdminTabFallback instead of bloating the console chunk.
const AdminContentManager = lazy(() =>
  import('../admin/AdminContentManager').then((m) => ({ default: m.AdminContentManager }))
);
const AdminGuidesManager = lazy(() =>
  import('../admin/AdminGuidesManager').then((m) => ({ default: m.AdminGuidesManager }))
);
const AdminListingsQueue = lazy(() =>
  import('../admin/AdminListingsQueue').then((m) => ({ default: m.AdminListingsQueue }))
);
const AdminPromoSmsManager = lazy(() =>
  import('../admin/AdminPromoSmsManager').then((m) => ({ default: m.AdminPromoSmsManager }))
);
const AdminRevenuePanel = lazy(() =>
  import('../admin/AdminRevenuePanel').then((m) => ({ default: m.AdminRevenuePanel }))
);
const AdminRulesManager = lazy(() =>
  import('../admin/AdminRulesManager').then((m) => ({ default: m.AdminRulesManager }))
);

/** Shown while a lazily-loaded admin tab chunk is fetching. */
function AdminTabFallback() {
  return (
    <div
      className="rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/60 p-8 animate-pulse"
      role="status"
    >
      <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mt-4 h-24 rounded bg-slate-200/70 dark:bg-slate-700/50" />
      <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
        در حال بارگذاری…
      </p>
    </div>
  );
}

interface AdminConsoleViewProps {
  onBack: () => void;
  onOpenListing?: (listingId: string) => void;
  onShowToast: (msg: string) => void;
  onSettingsUpdated?: (next: MonetizationSettings) => void;
  onCmsUpdated?: (next: SiteCmsPayload) => void;
  onMarketplaceChanged?: () => void;
}

type AdminTab =
  | 'revenue'
  | 'settings'
  | 'content'
  | 'rules'
  | 'guides'
  | 'orders'
  | 'requests'
  | 'users'
  | 'listings'
  | 'promos'
  | 'blacklist';

type OrdersFilter = 'all' | 'pending' | 'paid' | 'waived' | 'rejected';
type UsersFilter = 'all' | 'pending_kyc' | 'verified' | 'admins' | 'blacklisted';

const ORDER_TYPE_LABEL: Record<PaymentOrder['orderType'], string> = {
  listing_fee: 'ثبت آگهی',
  ladder: 'نردبان',
  pelle: 'پله آگهی',
  urgent: 'فوری',
  renew: 'تمدید',
  package_pro: 'بسته حرفه‌ای',
  package_agency: 'بسته املاک',
  rental_commission: 'کارمزد اجاره',
  wallet_topup: 'شارژ کیف پول',
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: 'در انتظار پرداخت',
  awaiting_review: 'در حال بررسی فیش',
  paid: 'تأیید و پرداخت‌شده',
  rejected: 'ردشده',
  waived: 'معاف / رایگان',
};

const KYC_STATUS_LABEL: Record<string, string> = {
  unverified: 'احراز نشده',
  pending: 'در انتظار بررسی',
  verified: 'تأییدشده',
  rejected: 'ردشده',
};

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  onBack,
  onOpenListing,
  onShowToast,
  onSettingsUpdated,
  onCmsUpdated,
  onMarketplaceChanged,
}) => {
  const [tab, setTab] = useState<AdminTab>('listings');
  const [listingsInitialFilter, setListingsInitialFilter] = useState<
    'all' | 'pending_review' | 'active'
  >('all');
  const [listingsInitialQuery, setListingsInitialQuery] = useState('');
  const [listingsFocusSection, setListingsFocusSection] = useState<'listings' | 'reports'>('listings');
  const [listingsQueueKey, setListingsQueueKey] = useState(0);
  const [ordersFilter, setOrdersFilter] = useState<OrdersFilter>('all');
  const [ordersQuery, setOrdersQuery] = useState('');
  const [requestsQuery, setRequestsQuery] = useState('');
  const [usersFilter, setUsersFilter] = useState<UsersFilter>('all');
  const [usersQuery, setUsersQuery] = useState('');
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userEditForm, setUserEditForm] = useState<{
    fullName: string;
    city: string;
    email: string;
    phone: string;
    monetizationPlan: 'free' | 'pro' | 'agency';
    adCreditBalance: number;
    smsOptIn: boolean;
  } | null>(null);
  const [notifyingUserId, setNotifyingUserId] = useState<string | null>(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyDescription, setNotifyDescription] = useState('');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [cms, setCms] = useState<SiteCmsPayload | null>(null);
  const [settingsForm, setSettingsForm] = useState<MonetizationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Order admin note state
  const [orderNotes, setOrderNotes] = useState<Record<string, string>>({});

  // Two-click delete confirmations (never window.confirm)
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

  // Blacklist form state
  const [banPhone, setBanPhone] = useState('');
  const [banNationalCode, setBanNationalCode] = useState('');
  const [banReason, setBanReason] = useState('');

  const loadCms = useCallback(async () => {
    try {
      const nextCms = await apiAdminFetchCms();
      setCms(nextCms);
      onCmsUpdated?.(nextCms);
    } catch {
      // Errors surface via overview access error if unauthorized
    }
  }, [onCmsUpdated]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetchAdminOverview();
      setData(res);
      setSettingsForm(res.settings);
      const nextCms = await apiAdminFetchCms().catch(() => null);
      if (nextCms) setCms(nextCms);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دسترسی به پنل مدیریت امکان‌پذیر نیست.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setBusyKey('save-settings');
    setError('');
    try {
      await apiUpdateAdminSettings(settingsForm);
      onSettingsUpdated?.(settingsForm);
      await loadOverview();
      onShowToast('تنظیمات درآمدزایی و تعرفه‌ها با موفقیت ذخیره شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره تنظیمات ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOrderAction = async (
    orderId: string,
    action: 'approve' | 'reject' | 'waive',
    overrideNote?: string
  ) => {
    setBusyKey(`ord-${orderId}-${action}`);
    setError('');
    try {
      const note = overrideNote ?? (orderNotes[orderId]?.trim() || undefined);
      await apiAdminReviewOrder(orderId, action, note);
      await loadOverview();
      onShowToast(
        action === 'approve'
          ? 'پرداخت تأیید و خدمات فعال شد.'
          : action === 'waive'
          ? 'سفارش به‌صورت معاف/رایگان فعال شد.'
          : 'سفارش رد شد و به کاربر اطلاع داده شد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بررسی سفارش ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleKycAction = async (userId: string, action: 'verify' | 'reject') => {
    setBusyKey(`kyc-${userId}-${action}`);
    setError('');
    try {
      await apiAdminReviewKyc(userId, action);
      await loadOverview();
      onShowToast(action === 'verify' ? 'هویت کاربر تأیید شد.' : 'درخواست احراز هویت رد شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بروزرسانی احراز هویت ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleUserBan = async (
    userId: string,
    phone: string | undefined,
    nationalCode: string | undefined,
    isCurrentlyBanned: boolean,
    customReason?: string
  ) => {
    setBusyKey(`ban-${userId}`);
    setError('');
    try {
      await apiAdminSetBlacklist({
        userId,
        phone,
        nationalCode,
        reason:
          customReason?.trim() ||
          (isCurrentlyBanned
            ? 'رفع مسدودیت و فعال‌سازی مجدد حساب پس از بررسی و پیگیری با مدیریت'
            : 'غیرفعال‌سازی حساب کاربری به‌دلیل ثبت فیش نامعتبر/جعلی یا نقض قوانین اجاره'),
        ban: !isCurrentlyBanned,
      });
      await loadOverview();
      onShowToast(
        isCurrentlyBanned
          ? 'حساب کاربری مجدداً فعال شد و از لیست سیاه خارج گردید.'
          : 'حساب کاربری غیرفعال شد و تمامی نشست‌های فعال آن بسته شدند.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت حساب کاربری ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRejectAndDeactivateUser = async (order: PaymentOrder) => {
    if (!order.userId) return;
    setBusyKey(`ord-${order.id}-reject-ban`);
    setError('');
    try {
      const note =
        orderNotes[order.id]?.trim() ||
        'فیش یا کد پیگیری ارسالی جعلی/نامعتبر تشخیص داده شد و حساب کاربری غیرفعال گردید. برای پیگیری با مدیریت تماس بگیرید.';
      await apiAdminReviewOrder(order.id, 'reject', note);
      await apiAdminSetBlacklist({
        userId: order.userId,
        phone: order.userPhone,
        reason: `غیرفعال‌سازی به‌دلیل فیش جعلی/نامعتبر در سفارش ${order.orderCode}`,
        ban: true,
      });
      await loadOverview();
      onShowToast('فیش رد شد، حساب کاربر غیرفعال گردید و نشست‌های فعال آن بسته شدند.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'رد فیش و غیرفعال‌سازی حساب ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddBlacklistEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banPhone.trim() && !banNationalCode.trim()) {
      setError('حداقل شماره موبایل یا کد ملی را وارد کنید.');
      return;
    }
    if (banReason.trim().length < 3) {
      setError('دلیل ثبت در لیست سیاه را بنویسید.');
      return;
    }
    setBusyKey('add-blacklist');
    setError('');
    try {
      await apiAdminSetBlacklist({
        phone: banPhone.trim() || undefined,
        nationalCode: banNationalCode.trim() || undefined,
        reason: banReason.trim(),
        ban: true,
      });
      setBanPhone('');
      setBanNationalCode('');
      setBanReason('');
      await loadOverview();
      onShowToast('مورد جدید به لیست سیاه اضافه شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت در لیست سیاه ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveBlacklistEntry = async (entryId: string) => {
    setBusyKey(`del-bl-${entryId}`);
    setError('');
    try {
      await apiAdminDeleteBlacklist(entryId);
      await loadOverview();
      onShowToast('رکورد از لیست سیاه حذف شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف از لیست سیاه ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReportStatus = async (reportId: string, status: 'open' | 'reviewing' | 'resolved') => {
    setBusyKey(`rep-${reportId}`);
    setError('');
    try {
      await apiAdminUpdateReportStatus(reportId, status);
      await loadOverview();
      onShowToast('وضعیت گزارش بروزرسانی شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بروزرسانی گزارش ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    setBusyKey(`del-ord-${orderId}`);
    setError('');
    try {
      await apiAdminDeleteOrder(orderId);
      setConfirmDeleteOrderId(null);
      await loadOverview();
      onShowToast('سفارش حذف شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف سفارش ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleUserControl = async (
    userId: string,
    patch: {
      isAdmin?: boolean;
      adCreditDelta?: number;
      adCreditBalance?: number;
      fullName?: string;
      city?: string;
      email?: string;
      phone?: string | null;
      monetizationPlan?: 'free' | 'pro' | 'agency';
      smsOptIn?: boolean;
    },
    toastMsg: string
  ) => {
    setBusyKey(`usr-ctrl-${userId}`);
    setError('');
    try {
      await apiAdminUpdateUserControls(userId, patch);
      await loadOverview();
      onShowToast(toastMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بروزرسانی دسترسی کاربر ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendUserNotification = async (e: React.FormEvent, userId: string) => {
    e.preventDefault();
    if (notifyTitle.trim().length < 2 || notifyDescription.trim().length < 3) {
      setError('عنوان و متن اعلان را کامل وارد کنید.');
      return;
    }
    setBusyKey(`usr-notify-${userId}`);
    setError('');
    try {
      await apiAdminNotifyUser(userId, {
        title: notifyTitle.trim(),
        description: notifyDescription.trim(),
      });
      setNotifyingUserId(null);
      setNotifyTitle('');
      setNotifyDescription('');
      onShowToast('اعلان مستقیم برای کاربر ارسال شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال اعلان ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReviewListing = async (
    listingId: string,
    action: 'approve' | 'reject',
    reason?: string,
    sendEmergencySms = false
  ) => {
    setBusyKey(`rev-lst-${listingId}`);
    setError('');
    try {
      await apiAdminReviewListing(listingId, action, reason, sendEmergencySms);
      await loadOverview();
      onMarketplaceChanged?.();
      onShowToast(
        action === 'approve'
          ? 'آگهی تأیید شد و در سایت و اعلان کاربر منتشر گردید.'
          : sendEmergencySms
          ? 'آگهی رد شد و علاوه بر اعلان درون‌برنامه‌ای، پیامک اضطراری نیز ثبت شد.'
          : 'آگهی رد شد و دلیل اصلاح فقط در اعلان داخل سایت و اپلیکیشن ارسال شد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بررسی آگهی ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleModerateListing = async (
    listingId: string,
    patch: AdminListingUpdatePatch,
    toastMsg: string
  ) => {
    setBusyKey(`mod-lst-${listingId}`);
    setError('');
    try {
      await apiAdminUpdateListing(listingId, patch);
      await loadOverview();
      onMarketplaceChanged?.();
      onShowToast(toastMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بروزرسانی آگهی ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteListing = async (listingId: string) => {
    setBusyKey(`del-lst-${listingId}`);
    setError('');
    try {
      await apiAdminDeleteListing(listingId);
      await loadOverview();
      onMarketplaceChanged?.();
      onShowToast('آگهی برای همیشه حذف شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف آگهی ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkReviewListings = async (listingIds: string[], action: 'approve' | 'pause') => {
    setBusyKey(`bulk-lst-${action}`);
    setError('');
    try {
      const res = await apiAdminBulkReviewListings(listingIds, action);
      await loadOverview();
      onMarketplaceChanged?.();
      onShowToast(
        action === 'approve'
          ? `${toPersianDigits(res.count)} آگهی به‌صورت گروهی تأیید و منتشر شد.`
          : `${toPersianDigits(res.count)} آگهی به‌صورت گروهی متوقف شد.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'عملیات گروهی ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCmsSettingsSaved = (nextSettings: SiteCmsSettings) => {
    setCms((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, settings: nextSettings };
      onCmsUpdated?.(updated);
      return updated;
    });
  };

  const tabs: { id: AdminTab; label: string }[] = [
    {
      id: 'listings',
      label: `آگهی‌ها و گزارش‌ها (${toPersianDigits(data?.listings.length ?? 0)})`,
    },
    {
      id: 'users',
      label: `کاربران و احراز هویت (${toPersianDigits(data?.users.length ?? 0)})`,
    },
    {
      id: 'requests',
      label: `درخواست‌های اجاره (${toPersianDigits(data?.rentalRequests?.length ?? 0)})`,
    },
    {
      id: 'orders',
      label: `سفارش‌ها (${toPersianDigits(data?.orders.length ?? 0)})`,
    },
    { id: 'revenue', label: 'درآمد و سال مالی' },
    { id: 'settings', label: 'تنظیمات درآمدزایی' },
    { id: 'content', label: 'محتوای سایت' },
    { id: 'rules', label: `قوانین و مقررات (${toPersianDigits(cms?.rules.length ?? 0)})` },
    { id: 'guides', label: `مقالات و راهنما (${toPersianDigits(cms?.guides.length ?? 0)})` },
    {
      id: 'promos',
      label: `پیامک و تخفیف‌ها (${toPersianDigits(data?.stats.activeCouponsCount ?? 0)})`,
    },
    {
      id: 'blacklist',
      label: `لیست سیاه (${toPersianDigits(data?.stats.blacklistCount ?? 0)})`,
    },
  ];

  const filteredOrders = (data?.orders ?? []).filter((order) => {
    if (
      ordersFilter === 'pending' &&
      order.status !== 'pending' &&
      order.status !== 'awaiting_review'
    ) {
      return false;
    }
    if (ordersFilter === 'paid' && order.status !== 'paid') return false;
    if (ordersFilter === 'waived' && order.status !== 'waived') return false;
    if (ordersFilter === 'rejected' && order.status !== 'rejected') return false;
    const q = ordersQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      order.orderCode.toLowerCase().includes(q) ||
      (order.userName ?? '').toLowerCase().includes(q) ||
      (order.userPhone ?? '').toLowerCase().includes(q) ||
      (order.listingTitle ?? '').toLowerCase().includes(q) ||
      (order.trackingRef ?? '').toLowerCase().includes(q)
    );
  });

  const filteredUsers = (data?.users ?? []).filter((u) => {
    if (usersFilter === 'pending_kyc' && u.kycStatus !== 'pending') return false;
    if (usersFilter === 'verified' && !u.verified) return false;
    if (usersFilter === 'admins' && !u.isAdmin) return false;
    if (usersFilter === 'blacklisted' && !u.isBlacklisted) return false;
    const q = usersQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      (u.phone ?? '').toLowerCase().includes(q) ||
      (u.email ?? '').toLowerCase().includes(q) ||
      (u.nationalCode ?? '').toLowerCase().includes(q)
    );
  });

  const openListingsTarget = (
    nextFilter: 'all' | 'pending_review' | 'active',
    focus: 'listings' | 'reports' = 'listings',
    nextQuery = ''
  ) => {
    setListingsInitialFilter(nextFilter);
    setListingsInitialQuery(nextQuery);
    setListingsFocusSection(focus);
    setListingsQueueKey((k) => k + 1);
    setTab('listings');
  };

  const filteredRentalRequests = (data?.rentalRequests ?? []).filter((r) => {
    const q = requestsQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      r.requestCode.toLowerCase().includes(q) ||
      r.listingTitle.toLowerCase().includes(q) ||
      r.renterName.toLowerCase().includes(q) ||
      (r.renterPhone ?? '').toLowerCase().includes(q) ||
      r.ownerName.toLowerCase().includes(q) ||
      (r.ownerPhone ?? '').toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>مشاهده صفحه اصلی سایت</span>
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>پنل مدیریت جامع سایت اجاره</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            مدیریت محتوای سایت، قوانین، مقالات آموزشی، تعرفه‌ها، سفارش‌ها، کاربران، آگهی‌ها و لیست سیاه.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="p-12 text-center text-sm text-slate-500">در حال بارگذاری اطلاعات مدیریتی...</div>
      ) : data ? (
        <>
          {/* Interactive KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setTab('revenue')}
              className={`text-right rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-1 transition-all cursor-pointer ${
                tab === 'revenue'
                  ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/20'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
              }`}
            >
              <div className="text-[11px] text-slate-500 flex items-center justify-between gap-1">
                <span>کل درآمد تأییدشده</span>
                <BarChart3 className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              </div>
              <div className="text-base sm:text-lg font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                {formatToman(data.stats.totalPaidRevenue)}
              </div>
              <div className="text-[10px] text-slate-400">مشاهده گزارش ماهانه و سال مالی</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrdersFilter('pending');
                setTab('orders');
              }}
              className={`text-right rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-1 transition-all cursor-pointer ${
                tab === 'orders'
                  ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/20'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-amber-400'
              }`}
            >
              <div className="text-[11px] text-slate-500">سفارش‌های در انتظار</div>
              <div className="text-xl font-extrabold tabular-nums">
                {toPersianDigits(data.stats.pendingOrdersCount)}
              </div>
              <div className="text-[10px] text-slate-400">بررسی و تأیید پرداخت‌ها</div>
            </button>

            <div
              className={`rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-1 transition-all ${
                tab === 'listings' && listingsFocusSection === 'listings'
                  ? 'border-amber-400 ring-2 ring-amber-400/20'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-amber-400'
              }`}
            >
              <div className="text-[11px] text-slate-500">منتظر تأیید مدیر / فعال</div>
              <div className="text-xl font-extrabold tabular-nums flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openListingsTarget('pending_review', 'listings')}
                  className="text-amber-600 hover:underline cursor-pointer"
                  title="نمایش آگهی‌های در انتظار تأیید"
                >
                  {toPersianDigits(data.stats.pendingReviewListingsCount ?? 0)}
                </button>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                <button
                  type="button"
                  onClick={() => openListingsTarget('active', 'listings')}
                  className="hover:text-[#0F766E] dark:hover:text-[#2DD4BF] hover:underline cursor-pointer"
                  title="نمایش آگهی‌های فعال"
                >
                  {toPersianDigits(data.stats.activeListingsCount)}
                </button>
              </div>
              <div className="text-[10px] text-slate-400">کلیک روی هر عدد برای فیلتر صف</div>
            </div>

            <button
              type="button"
              onClick={() => {
                setUsersFilter('pending_kyc');
                setTab('users');
              }}
              className={`text-right rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-1 transition-all cursor-pointer ${
                tab === 'users'
                  ? 'border-[#14B8A6] ring-2 ring-[#14B8A6]/20'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
              }`}
            >
              <div className="text-[11px] text-slate-500">احراز هویت در انتظار</div>
              <div className="text-xl font-extrabold tabular-nums">
                {toPersianDigits(data.stats.pendingKycCount)}
              </div>
              <div className="text-[10px] text-slate-400">بررسی مدارک و کاربران</div>
            </button>

            <div
              className={`col-span-2 lg:col-span-1 rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-1 transition-all ${
                tab === 'blacklist' || (tab === 'listings' && listingsFocusSection === 'reports')
                  ? 'border-rose-400 ring-2 ring-rose-400/20'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-rose-300'
              }`}
            >
              <div className="text-[11px] text-slate-500">گزارش باز / لیست سیاه</div>
              <div className="text-xl font-extrabold tabular-nums flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openListingsTarget('all', 'reports')}
                  className="hover:text-rose-600 hover:underline cursor-pointer"
                  title="رفتن به گزارش‌های تخلف و اختلاف"
                >
                  {toPersianDigits(data.stats.openReportsCount)}
                </button>
                <span className="text-slate-300 dark:text-slate-600">/</span>
                <button
                  type="button"
                  onClick={() => setTab('blacklist')}
                  className="text-rose-600 hover:underline cursor-pointer"
                  title="رفتن به لیست سیاه"
                >
                  {toPersianDigits(data.stats.blacklistCount)}
                </button>
              </div>
              <div className="text-[10px] text-slate-400 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openListingsTarget('all', 'reports')}
                  className="hover:text-rose-600 hover:underline cursor-pointer"
                >
                  گزارش‌ها
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => setTab('blacklist')}
                  className="hover:text-rose-600 hover:underline cursor-pointer"
                >
                  لیست سیاه
                </button>
              </div>
            </div>
          </div>

          {/* Tab Bar (wraps cleanly on desktop so no tab is clipped) */}
          <div className="border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center gap-1 overflow-x-auto lg:flex-wrap lg:overflow-x-visible no-scrollbar">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'listings') {
                    setListingsFocusSection('listings');
                  }
                  setTab(t.id);
                }}
                className={`px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'border-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* TAB 0: REVENUE & FISCAL YEAR ANALYTICS */}
          {tab === 'revenue' && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminRevenuePanel
              orders={data.orders}
              onOpenOrdersTab={(nextFilter) => {
                setOrdersFilter(nextFilter);
                setTab('orders');
              }}
            />
            </Suspense>
          )}

          {/* TAB 1: MONETIZATION SETTINGS */}
          {tab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-6 text-sm"
            >
              <div className="flex items-center gap-2 font-bold">
                <CreditCard className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>تعرفه‌های ثبت آگهی، ارتقا و تنظیمات تسویه بدون درگاه</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                {(
                  [
                    ['itemListingFee', 'هزینه ثبت آگهی کالا (تومان)'],
                    ['shortStayListingFee', 'هزینه ثبت سوئیت/اتاق/ویلا (تومان)'],
                    ['longTermListingFee', 'هزینه ثبت خانه/زمین بلندمدت (تومان)'],
                    ['ladderFee', 'هزینه نردبان آگهی (تومان)'],
                    ['pelleFee', 'هزینه پله آگهی (تومان)'],
                    ['pelleDays', 'مدت ثابت‌ماندن پله (۱ تا ۵ روز)'],
                    ['urgentFee', 'هزینه نشان فوری ۷ روزه (تومان)'],
                    ['renewFee', 'هزینه تمدید آگهی (تومان)'],
                    ['proPackagePrice', 'قیمت بسته حرفه‌ای (تومان)'],
                    ['agencyPackagePrice', 'قیمت بسته املاک (تومان)'],
                    ['proPackageListings', 'تعداد آگهی بسته حرفه‌ای'],
                    ['agencyPackageListings', 'تعداد آگهی بسته املاک'],
                    ['listingValidityDays', 'مدت اعتبار هر آگهی (روز)'],
                    ['reminderDaysBeforeExpiry', 'ارسال اعلان یادآوری تمدید چند روز قبل از انقضا'],
                    ['welcomeCreditAmount', 'اعتبار هدیه ثبت‌نام کاربر جدید (تعداد آگهی)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block space-y-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{label}</span>
                    <input
                      type="number"
                      min={key === 'pelleDays' ? 1 : 0}
                      max={key === 'pelleDays' ? 5 : undefined}
                      value={settingsForm[key] ?? 0}
                      onChange={(e) =>
                        setSettingsForm((prev) => {
                          if (!prev) return prev;
                          const raw = Math.max(0, Number(e.target.value) || 0);
                          return {
                            ...prev,
                            [key]: key === 'pelleDays' ? Math.max(1, Math.min(5, Math.round(raw))) : raw,
                          };
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums focus:border-[#14B8A6]"
                    />
                  </label>
                ))}
              </div>

              {/* Dynamic Free Quota Settings */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-[#0F766E] dark:text-[#2DD4BF]">
                      مدیریت سهمیه‌های رایگان (قابل تغییر در هر زمان)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      بازه زمانی بر اساس روز پس از عضویت کاربر محاسبه می‌شود (عدد ۰ = غیرفعال). ثبت رایگان آگهی بر اساس تعداد برای هر کاربر است (پیش‌فرض: فقط اولین آگهی؛ ۰ یعنی نامحدود در طول بازه). تمدید رایگان نیز به‌ازای هر کاربر فقط یک بار (روی یکی از آگهی‌ها) است و هر تمدید حداکثر ۳۰ روز طول می‌کشد.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        title: 'ثبت آگهی جدید (رایگان)',
                        daysKey: 'freeListingDays',
                        countKey: 'freeListingMaxCount',
                        countLabel: 'سقف تعداد کل (۰ = نامحدود)',
                      },
                      {
                        title: 'پله رایگان (به‌ازای هر کاربر)',
                        daysKey: 'freePelleDays',
                        countKey: 'freePellePerListingCount',
                        countLabel: 'تعداد کل برای هر کاربر (۰ = پولی)',
                      },
                      {
                        title: 'نردبان رایگان (به‌ازای هر آگهی)',
                        daysKey: 'freeLadderDays',
                        countKey: 'freeLadderCount',
                        countLabel: 'تعداد برای هر آگهی (۰ = پولی)',
                      },
                      {
                        title: 'فوری رایگان (به‌ازای هر آگهی)',
                        daysKey: 'freeUrgentDays',
                        countKey: 'freeUrgentCount',
                        countLabel: 'تعداد برای هر آگهی (۰ = پولی)',
                      },
                      {
                        title: 'تمدید رایگان (به‌ازای هر کاربر)',
                        daysKey: 'freeRenewDays',
                        countKey: 'freeRenewCount',
                        countLabel: 'تعداد کل برای هر کاربر (۰ = پولی)',
                      },
                    ] as const
                  ).map((q) => (
                    <div
                      key={q.daysKey}
                      className="p-3.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/70 dark:border-teal-900/50 space-y-2.5"
                    >
                      <strong className="block text-[#0F766E] dark:text-[#2DD4BF]">{q.title}</strong>
                      <div className="grid grid-cols-2 gap-2">
                        {q.daysKey === 'freeRenewDays' ? (
                          <div className="space-y-1">
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                              مدت هر تمدید
                            </span>
                            <p className="flex h-9 items-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              حداکثر ۳۰ روز (ثابت)
                            </p>
                          </div>
                        ) : (
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                            بازه اعتبار (روز)
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={3650}
                            dir="ltr"
                            value={settingsForm[q.daysKey] ?? 0}
                            onChange={(e) =>
                              setSettingsForm((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [q.daysKey]: Math.max(0, Math.min(3650, Math.round(Number(e.target.value) || 0))),
                                    }
                                  : prev
                              )
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                          />
                        </label>
                        )}
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-600 dark:text-slate-300 block">
                            {q.countLabel}
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            dir="ltr"
                            value={settingsForm[q.countKey] ?? 0}
                            onChange={(e) =>
                              setSettingsForm((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      [q.countKey]: Math.max(0, Math.min(1000, Math.round(Number(e.target.value) || 0))),
                                    }
                                  : prev
                              )
                            }
                            className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Monthly Free Approved Rental Requests & Site Commission */}
                <div className="mt-4 p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 space-y-3">
                  <div>
                    <h4 className="font-bold text-sm text-amber-800 dark:text-amber-300">
                      کارمزد تأیید درخواست‌های اجاره (ماهانه به‌ازای هر کاربر)
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      تعداد درخواست‌های اجاره تأییدشده برای هر کاربر (مالک) در هر ماه شمسی و روی همهٔ آگهی‌های او شمرده می‌شود. تا سقف رایگان تعیین‌شده، تأیید درخواست رایگان است؛ پس از آن مالک پیش از تأیید اجاره باید درصد کارمزد تعیین‌شده از <strong>مبلغ اجاره</strong> (بدون احتساب ودیعه) را به سایت پرداخت کند. دارندگان بستهٔ فعال حرفه‌ای/املاک در صورت تعیین درصد تخفیفی، کارمزد کمتری می‌پردازند. سهم اجاره‌گیرنده به‌صورت پیش‌فرض ۰٪ (رایگان) است و در صورت فعال‌سازی، جدا از مبلغ اجاره در صورت‌حساب اجاره‌گیرنده نمایش داده می‌شود.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        تعداد تأیید رایگان در ماه (به‌ازای هر کاربر)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        dir="ltr"
                        value={settingsForm.freeApprovedRentalsPerMonth ?? 5}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  freeApprovedRentalsPerMonth: Math.max(
                                    0,
                                    Math.min(1000, Math.round(Number(e.target.value) || 0))
                                  ),
                                }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="text-[10px] text-slate-500 block">
                        پیش‌فرض: ۵ بار در ماه رایگان (بار ۶ به بعد مشمول کارمزد). عدد ۰ = از همان بار اول کارمزد محاسبه شود.
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        درصد کارمزد سایت از مبلغ اجاره (%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        dir="ltr"
                        value={settingsForm.rentalCommissionPercent ?? 5}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  rentalCommissionPercent: Math.max(
                                    0,
                                    Math.min(100, Number(Number(e.target.value || 0).toFixed(2)))
                                  ),
                                }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="text-[10px] text-slate-500 block">
                        پیش‌فرض: ۵٪ مبلغ اجاره (امکان واردکردن عدد اعشاری مثل ۲.۵ وجود دارد). عدد ۰ = بدون کارمزد.
                      </span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        سهم کارمزد اجاره‌گیرنده (%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        dir="ltr"
                        value={settingsForm.renterCommissionPercent ?? 0}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  renterCommissionPercent: Math.max(
                                    0,
                                    Math.min(100, Number(Number(e.target.value || 0).toFixed(2)))
                                  ),
                                }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="text-[10px] text-slate-500 block">
                        پیش‌فرض: ۰٪ = رایگان برای اجاره‌گیرنده (در صورت تعیین درصد، در صورت‌حساب او نمایش داده می‌شود).
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        کارمزد تخفیفی بسته حرفه‌ای (%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        dir="ltr"
                        placeholder="خالی = درصد استاندارد"
                        value={settingsForm.proCommissionPercent ?? ''}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  proCommissionPercent:
                                    e.target.value === ''
                                      ? null
                                      : Math.max(
                                          0,
                                          Math.min(100, Number(Number(e.target.value).toFixed(2)))
                                        ),
                                }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="text-[10px] text-slate-500 block">
                        خالی گذاشتن یعنی دارندگان بسته حرفه‌ای همان درصد استاندارد را می‌پردازند.
                      </span>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                        کارمزد تخفیفی بسته املاک (%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.1}
                        dir="ltr"
                        placeholder="خالی = درصد استاندارد"
                        value={settingsForm.agencyCommissionPercent ?? ''}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  agencyCommissionPercent:
                                    e.target.value === ''
                                      ? null
                                      : Math.max(
                                          0,
                                          Math.min(100, Number(Number(e.target.value).toFixed(2)))
                                        ),
                                }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="text-[10px] text-slate-500 block">
                        خالی گذاشتن یعنی دارندگان بسته املاک همان درصد استاندارد را می‌پردازند.
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.requirePaymentBeforePublish}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, requirePaymentBeforePublish: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 mt-0.5 accent-[#14B8A6]"
                  />
                  <span>
                    <strong className="block">الزام پرداخت پیش از انتشار آگهی</strong>
                    <span className="text-slate-500">
                      وقتی فعال باشد، آگهی تا تأیید فیش/پرداخت در وضعیت «در انتظار پرداخت» می‌ماند.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm.requireAdminApproval)}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, requireAdminApproval: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 mt-0.5 accent-[#14B8A6]"
                  />
                  <span>
                    <strong className="block">الزام تأیید محتوایی مدیر پیش از انتشار</strong>
                    <span className="text-slate-600 dark:text-slate-400">
                      وقتی فعال باشد، هر آگهی جدید تا تأیید دستی شما در تب «تأیید آگهی‌ها» نمایش عمومی ندارد.
                    </span>
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900 cursor-pointer md:col-span-3">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm.autoApproveVerifiedUsers)}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, autoApproveVerifiedUsers: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 mt-0.5 accent-[#14B8A6]"
                  />
                  <span>
                    <strong className="block">انتشار خودکار آگهی کاربران احراز هویت‌شده (نظارت هوشمند مقیاس کشوری)</strong>
                    <span className="text-slate-600 dark:text-slate-400">
                      وقتی فعال باشد، آگهی کاربران تأیید هویت‌شده (Verified) که هیچ کلمه ممنوعه یا پرچم ریسک نداشته باشند، پس از پرداخت به‌صورت خودکار منتشر می‌شود تا صف بررسی دستی فقط به کاربران جدید و آگهی‌های مشکوک اختصاص یابد.
                    </span>
                  </span>
                </label>

                <div className="md:col-span-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    تنظیمات فیلتر هوشمند کلمات ممنوعه و توقف خودکار آگهی‌های پرگزارش
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="block space-y-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        آستانه توقف خودکار با گزارش تخلف (۰ = غیرفعال)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={settingsForm.autoPauseReportThreshold ?? 3}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev
                              ? { ...prev, autoPauseReportThreshold: Math.max(0, Math.min(50, Number(e.target.value) || 0)) }
                              : prev
                          )
                        }
                        className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums focus:border-[#14B8A6]"
                      />
                      <span className="block text-[11px] text-slate-500">
                        وقتی گزارش‌های باز یک آگهی به این عدد برسد، سیستم آگهی را موقتاً مخفی می‌کند و به مدیر اعلان می‌دهد.
                      </span>
                    </label>
                    <label className="block space-y-1.5 md:col-span-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        کلمات ممنوعه و حساس اختصاصی (با ویرگول یا خط جدید جدا کنید)
                      </span>
                      <textarea
                        rows={2}
                        value={settingsForm.bannedKeywords ?? ''}
                        onChange={(e) =>
                          setSettingsForm((prev) =>
                            prev ? { ...prev, bannedKeywords: e.target.value } : prev
                          )
                        }
                        placeholder="مثال: داروی غیرمجاز، وام فوری، فروش اقساطی..."
                        className="w-full p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                      />
                      <span className="block text-[11px] text-slate-500">
                        علاوه بر فهرست پیش‌فرض سیستم (سلاح، مواد مخدر، قمار، لینک و شماره کارت در متن)، آگهی‌های حاوی این کلمات هرگز خودکار منتشر نمی‌شوند.
                      </span>
                    </label>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/70 dark:border-teal-900 cursor-pointer md:col-span-3">
                  <input
                    type="checkbox"
                    checked={Boolean(settingsForm.smsNotificationsEnabled)}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, smsNotificationsEnabled: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 mt-0.5 accent-[#14B8A6]"
                  />
                  <span>
                    <strong className="block">فعال‌سازی پیامک برای رویدادهای عادی (پیش‌فرض خاموش — حالت اصلی اعلان درون‌برنامه‌ای)</strong>
                    <span className="text-slate-600 dark:text-slate-400">
                      تمام اطلاع‌رسانی‌ها (ثبت، تأیید، رد و تمدید آگهی) همیشه در اعلان مشترک سایت و اپلیکیشن موبایل ثبت می‌شوند. پیامک به‌صورت پیش‌فرض فقط برای کد ورود و موارد اضطراری ارسال می‌شود.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="block space-y-1.5">
                  <span className="font-semibold">حالت پرداخت</span>
                  <select
                    value={settingsForm.gatewayMode}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              gatewayMode: e.target.value as MonetizationSettings['gatewayMode'],
                            }
                          : prev
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  >
                    <option value="manual">فقط کارت‌به‌کارت و تأیید دستی (بدون درگاه)</option>
                    <option value="zarinpal">
                      انتخاب کاربر: زرین‌پال یا کارت‌به‌کارت ({data.readiness?.zarinpalConfigured ? 'کلید تنظیم شده' : 'نیازمند ZARINPAL_MERCHANT_ID'})
                    </option>
                    <option value="zibal">
                      انتخاب کاربر: زیبال یا کارت‌به‌کارت ({data.readiness?.zibalConfigured ? 'کلید تنظیم شده' : 'نیازمند ZIBAL_MERCHANT_ID'})
                    </option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">شماره کارت جهت واریز دستی</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsForm.manualCardNumber}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, manualCardNumber: e.target.value } : prev
                      )
                    }
                    placeholder="6037-99xx-xxxx-xxxx"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">نام دارنده حساب / کارت</span>
                  <input
                    type="text"
                    value={settingsForm.manualAccountOwner}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, manualAccountOwner: e.target.value } : prev
                      )
                    }
                    placeholder="نام و نام خانوادگی مالک سایت"
                    className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  />
                </label>
              </div>

              {data.readiness && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    وضعیت اتصال سرویس‌های سرور برای انتشار نهایی
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px]">
                    {[
                      { label: 'پیامک ملی‌پیامک', ok: data.readiness.smsConfigured },
                      { label: 'درگاه زرین‌پال', ok: data.readiness.zarinpalConfigured },
                      { label: 'درگاه زیبال', ok: data.readiness.zibalConfigured },
                      { label: 'نشانی دامنه (APP_URL)', ok: data.readiness.appUrlConfigured },
                      { label: 'ایمیل مدیران', ok: data.readiness.adminEmailsConfigured },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                          item.ok
                            ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <span className="truncate font-medium">{item.label}</span>
                        <span className="font-bold shrink-0">{item.ok ? 'متصل' : 'خالی'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyKey === 'save-settings'}
                  className="px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyKey === 'save-settings' ? 'در حال ذخیره...' : 'ذخیره تنظیمات درآمدزایی'}
                </button>
              </div>
            </form>
          )}

          {/* TAB: SITE CONTENT MANAGER */}
          {tab === 'content' && cms && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminContentManager
              settings={cms.settings}
              onSaved={handleCmsSettingsSaved}
              onShowToast={onShowToast}
            />
            </Suspense>
          )}

          {/* TAB: RULES MANAGER */}
          {tab === 'rules' && cms && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminRulesManager
              rules={cms.rules}
              onRefresh={loadCms}
              onShowToast={onShowToast}
            />
            </Suspense>
          )}

          {/* TAB: GUIDES / ARTICLES MANAGER */}
          {tab === 'guides' && cms && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminGuidesManager
              guides={cms.guides}
              onRefresh={loadCms}
              onShowToast={onShowToast}
            />
            </Suspense>
          )}

          {/* TAB 2: ORDERS & PAYMENTS */}
          {tab === 'orders' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {(
                    [
                      ['all', `همه (${toPersianDigits(data.orders.length)})`],
                      [
                        'pending',
                        `در انتظار (${toPersianDigits(
                          data.orders.filter(
                            (o) => o.status === 'pending' || o.status === 'awaiting_review'
                          ).length
                        )})`,
                      ],
                      [
                        'paid',
                        `پرداخت‌شده (${toPersianDigits(
                          data.orders.filter((o) => o.status === 'paid').length
                        )})`,
                      ],
                      [
                        'waived',
                        `معاف (${toPersianDigits(
                          data.orders.filter((o) => o.status === 'waived').length
                        )})`,
                      ],
                      [
                        'rejected',
                        `ردشده (${toPersianDigits(
                          data.orders.filter((o) => o.status === 'rejected').length
                        )})`,
                      ],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setOrdersFilter(id)}
                      className={`px-3 py-1.5 rounded-lg border font-semibold whitespace-nowrap cursor-pointer ${
                        ordersFilter === id
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={ordersQuery}
                      onChange={(e) => setOrdersQuery(e.target.value)}
                      placeholder="جستجوی کد، کاربر، فیش..."
                      className="w-full h-9 pr-8 pl-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('revenue')}
                    className="h-9 px-3 rounded-xl border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>گزارش درآمدی</span>
                  </button>
                </div>
              </div>

              {filteredOrders.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-xs text-slate-500">
                  {ordersFilter === 'pending'
                    ? 'سفارشی در انتظار بررسی یا پرداخت وجود ندارد.'
                    : 'سفارشی با این فیلتر یافت نشد.'}
                </div>
              ) : (
                filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                          <span>
                            {ORDER_TYPE_LABEL[order.orderType]}
                            {order.listingTitle ? ` — ${order.listingTitle}` : ''}
                          </span>
                          {(order.userRejectedOrdersCount ?? 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                              هشدار: {toPersianDigits(order.userRejectedOrdersCount ?? 0)} فیش ردشده قبلی
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          کاربر: {order.userName || 'نامشخص'} {order.userPhone ? `(${order.userPhone})` : ''} · کد {order.orderCode}
                          {order.couponCode ? ` · کد تخفیف: ${order.couponCode}` : ''}
                        </div>
                        {order.trackingRef ? (
                          <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-900/60 p-2.5 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sky-900 dark:text-sky-200 font-semibold">
                              <span>
                                کد پیگیری:{' '}
                                <strong dir="ltr" className="tabular-nums font-mono select-all">
                                  {order.trackingRef}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(order.trackingRef || '');
                                  onShowToast('کد پیگیری کپی شد.');
                                }}
                                className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-800 text-[11px] cursor-pointer"
                              >
                                کپی کد
                              </button>
                              {order.payerCardLast4 && (
                                <span>
                                  کارت مبدأ: <strong dir="ltr" className="tabular-nums">****{order.payerCardLast4}</strong>
                                </span>
                              )}
                              {order.payerName && <span>صاحب کارت: <strong>{order.payerName}</strong></span>}
                              {(order.trackingAttempts ?? 0) > 0 && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  (تلاش {toPersianDigits(order.trackingAttempts ?? 0)} از ۳)
                                </span>
                              )}
                            </div>
                            {order.receiptImageUrl && (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setReceiptPreviewUrl(order.receiptImageUrl || null)}
                                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-semibold cursor-pointer"
                                >
                                  <img
                                    src={order.receiptImageUrl}
                                    alt="فیش واریزی"
                                    className="w-7 h-7 rounded object-cover"
                                  />
                                  <span>مشاهده بزرگ تصویر فیش واریزی</span>
                                </button>
                              </div>
                            )}
                            {order.status === 'awaiting_review' && (
                              <div className="text-[11px] text-amber-800 dark:text-amber-300">
                                پیش از تأیید، مبلغ دقیق ({formatToman(order.amount)})، کد پیگیری و ۴ رقم آخر کارت را با پیامک یا گردش حساب بانکی خود تطبیق دهید.
                              </div>
                            )}
                          </div>
                        ) : order.status === 'pending' ? (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            هنوز کد پیگیری واریز توسط کاربر ثبت نشده است.
                          </div>
                        ) : null}
                      </div>
                      <div className="text-left space-y-1">
                        <div className="text-sm font-extrabold tabular-nums">{formatToman(order.amount)}</div>
                        {(order.discountAmount ?? 0) > 0 && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                            تخفیف: {formatToman(order.discountAmount ?? 0)}
                          </div>
                        )}
                        <div className="font-semibold text-slate-500">
                          {ORDER_STATUS_LABEL[order.status] || order.status}
                        </div>
                        {order.userIsBlacklisted && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                            <Ban className="w-3 h-3" />
                            <span>حساب غیرفعال است</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {(order.status === 'pending' || order.status === 'awaiting_review') && (
                        <>
                          <input
                            type="text"
                            value={orderNotes[order.id] ?? ''}
                            onChange={(e) =>
                              setOrderNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            placeholder="یادداشت مدیر (مثلاً دلیل رد فیش)"
                            className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `ord-${order.id}-approve`}
                            onClick={() => void handleOrderAction(order.id, 'approve')}
                            className="h-9 px-3.5 rounded-lg bg-[#0F766E] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تأیید واریز بانکی</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `ord-${order.id}-waive`}
                            onClick={() => void handleOrderAction(order.id, 'waive')}
                            className="h-9 px-3.5 rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] font-bold cursor-pointer disabled:opacity-50"
                          >
                            معاف/رایگان
                          </button>
                          {order.trackingRef && (
                            <button
                              type="button"
                              disabled={busyKey === `ord-${order.id}-reject`}
                              onClick={() =>
                                void handleOrderAction(
                                  order.id,
                                  'reject',
                                  orderNotes[order.id]?.trim() ||
                                    'کد پیگیری یا فیش واریزی با گردش حساب بانکی مطابقت نداشت و رد شد.'
                                )
                              }
                              className="h-9 px-3.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>رد (فیش/کد نامعتبر)</span>
                            </button>
                          )}
                          {order.trackingRef && order.userId && !order.userIsBlacklisted && (
                            <button
                              type="button"
                              disabled={busyKey === `ord-${order.id}-reject-ban`}
                              onClick={() => void handleRejectAndDeactivateUser(order)}
                              className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-black dark:bg-rose-950 dark:border dark:border-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>رد فیش و غیرفعال‌سازی حساب</span>
                            </button>
                          )}
                          {order.userId && order.userIsBlacklisted && (
                            <button
                              type="button"
                              disabled={busyKey === `ban-${order.userId}`}
                              onClick={() =>
                                void handleToggleUserBan(order.userId!, order.userPhone, undefined, true)
                              }
                              className="h-9 px-3.5 rounded-lg border border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>فعال‌سازی مجدد حساب</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyKey === `ord-${order.id}-reject`}
                            onClick={() => void handleOrderAction(order.id, 'reject')}
                            className="h-9 px-3.5 rounded-lg border border-rose-300 dark:border-rose-900 text-rose-600 font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>رد</span>
                          </button>
                        </>
                      )}

                      {confirmDeleteOrderId === order.id ? (
                        <div className="inline-flex items-center gap-1.5 mr-auto">
                          <button
                            type="button"
                            disabled={busyKey === `del-ord-${order.id}`}
                            onClick={() => void handleDeleteOrder(order.id)}
                            className="h-8 px-3 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            تأیید حذف
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOrderId(null)}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            انصراف
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(order.id)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 mr-auto cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: USERS & KYC */}
          {tab === 'users' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {(
                    [
                      ['all', `همه (${toPersianDigits(data.users.length)})`],
                      [
                        'pending_kyc',
                        `در انتظار احراز هویت (${toPersianDigits(
                          data.users.filter((u) => u.kycStatus === 'pending').length
                        )})`,
                      ],
                      [
                        'verified',
                        `تأییدشده (${toPersianDigits(
                          data.users.filter((u) => u.verified).length
                        )})`,
                      ],
                      [
                        'admins',
                        `مدیران (${toPersianDigits(
                          data.users.filter((u) => u.isAdmin).length
                        )})`,
                      ],
                      [
                        'blacklisted',
                        `مسدود (${toPersianDigits(
                          data.users.filter((u) => u.isBlacklisted).length
                        )})`,
                      ],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setUsersFilter(id)}
                      className={`px-3 py-1.5 rounded-lg border font-semibold whitespace-nowrap cursor-pointer ${
                        usersFilter === id
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[220px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={usersQuery}
                    onChange={(e) => setUsersQuery(e.target.value)}
                    placeholder="جستجوی نام، موبایل، کد ملی..."
                    className="w-full h-9 pr-8 pl-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-slate-500">
                  {usersFilter === 'pending_kyc'
                    ? 'در حال حاضر درخواست احراز هویتی در انتظار بررسی نیست.'
                    : 'کاربری با این فیلتر یافت نشد.'}
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isUserExpanded = expandedUserId === u.id;
                  const isEditingThisUser = editingUserId === u.id && userEditForm;
                  const isNotifyingThisUser = notifyingUserId === u.id;
                  return (
                    <div
                      key={u.id}
                      className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-3 text-xs"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-bold text-sm">
                            <Users className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                            <span>{u.fullName}</span>
                            {u.isAdmin && (
                              <span className="inline-flex items-center gap-1 text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                                <Shield className="w-3.5 h-3.5" />
                                مدیر سایت
                              </span>
                            )}
                            {u.verified && (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                تأییدشده
                              </span>
                            )}
                            {u.isBlacklisted && (
                              <span className="inline-flex items-center gap-1 text-xs text-rose-600">
                                <Ban className="w-3.5 h-3.5" />
                                غیرفعال / مسدود
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {u.phone || 'بدون موبایل'} · {u.email || 'بدون ایمیل'} · شهر: {u.city || '—'} · کد ملی: {u.nationalCode || 'ثبت‌نشده'} · ۴ رقم کارت: {u.bankCardLast4 || '—'}
                          </div>
                          <div className="text-slate-500 tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">
                            <span>وضعیت هویت: <strong>{KYC_STATUS_LABEL[u.kycStatus] || u.kycStatus}</strong></span>
                            <span>·</span>
                            <span>آگهی‌ها: <strong>{toPersianDigits(u.listingsCount ?? 0)}</strong> ({toPersianDigits(u.activeListingsCount ?? 0)} فعال)</span>
                            <span>·</span>
                            <span>سفارش‌ها: <strong>{toPersianDigits(u.ordersCount ?? 0)}</strong> ({formatToman(u.totalSpent ?? 0)})</span>
                            <span>·</span>
                            <span>درخواست اجاره: <strong>{toPersianDigits((u.requestsAsRenter ?? 0) + (u.requestsAsOwner ?? 0))}</strong></span>
                            <span>·</span>
                            <span>اعتبار آگهی: <strong>{toPersianDigits(u.adCreditBalance)}</strong></span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setExpandedUserId(isUserExpanded ? null : u.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isUserExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            <span>{isUserExpanded ? 'بستن جزئیات' : 'جزئیات و ویرایش'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `usr-ctrl-${u.id}`}
                            onClick={() =>
                              void handleUserControl(
                                u.id,
                                { adCreditDelta: 1 },
                                `۱ اعتبار آگهی به «${u.fullName}» اضافه شد.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3 h-3" />
                            <span>۱ اعتبار</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `usr-ctrl-${u.id}`}
                            onClick={() =>
                              void handleUserControl(
                                u.id,
                                { isAdmin: !u.isAdmin },
                                u.isAdmin
                                  ? `دسترسی مدیریت «${u.fullName}» لغو شد.`
                                  : `«${u.fullName}» به مدیر سایت ارتقا یافت.`
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer disabled:opacity-50 ${
                              u.isAdmin
                                ? 'border-amber-300 text-amber-700 dark:text-amber-400'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {u.isAdmin ? 'لغو مدیریت' : 'اعطای مدیریت'}
                          </button>
                          {(u.kycStatus === 'pending' || u.kycStatus === 'rejected' || u.kycStatus === 'unverified') && (
                            <>
                              <button
                                type="button"
                                disabled={busyKey === `kyc-${u.id}-verify`}
                                onClick={() => void handleKycAction(u.id, 'verify')}
                                className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer"
                              >
                                تأیید هویت
                              </button>
                              {u.kycStatus === 'pending' && (
                                <button
                                  type="button"
                                  disabled={busyKey === `kyc-${u.id}-reject`}
                                  onClick={() => void handleKycAction(u.id, 'reject')}
                                  className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-semibold cursor-pointer"
                                >
                                  رد هویت
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            disabled={busyKey === `ban-${u.id}`}
                            onClick={() =>
                              void handleToggleUserBan(u.id, u.phone, u.nationalCode, u.isBlacklisted)
                            }
                            className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                              u.isBlacklisted
                                ? 'border border-emerald-400 text-emerald-700 dark:text-emerald-400'
                                : 'border border-rose-300 text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {u.isBlacklisted ? 'فعال‌سازی مجدد حساب' : 'غیرفعال‌سازی حساب'}
                          </button>
                        </div>
                      </div>

                      {isUserExpanded && (
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] tabular-nums">
                            <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1">
                              <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">مشخصات و هویت</div>
                              <div>شناسه کاربری: <strong>#{toPersianDigits(u.id)}</strong> · عضویت: {u.createdAt || '—'}</div>
                              <div>موبایل: <span dir="ltr">{u.phone || '—'}</span> · ایمیل: <span dir="ltr">{u.email || '—'}</span></div>
                              <div>کد ملی: <span dir="ltr">{u.nationalCode || '—'}</span> · ۴ رقم کارت: <span dir="ltr">{u.bankCardLast4 || '—'}</span></div>
                              <div>پیامک اطلاع‌رسانی: {u.smsOptIn ? 'فعال ✓' : 'غیرفعال'}</div>
                            </div>
                            <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1">
                              <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">وضعیت اشتراک و مالی</div>
                              <div>بسته فعلی: <strong>{u.monetizationPlan}</strong> {u.planExpiresAt ? `(تا ${u.planExpiresAt})` : ''}</div>
                              <div>موجودی اعتبار آگهی: <strong>{toPersianDigits(u.adCreditBalance)}</strong></div>
                              <div>مجموع پرداختی تأییدشده: <strong>{formatToman(u.totalSpent ?? 0)}</strong> ({toPersianDigits(u.ordersCount ?? 0)} سفارش)</div>
                              {u.blacklistReason && <div className="text-rose-600">دلیل مسدودیت: {u.blacklistReason}</div>}
                            </div>
                            <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1">
                              <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">فعالیت در پلتفرم</div>
                              <div>آگهی‌ها: <strong>{toPersianDigits(u.listingsCount ?? 0)}</strong> ({toPersianDigits(u.activeListingsCount ?? 0)} فعال)</div>
                              <div>درخواست به‌عنوان اجاره‌گیرنده: <strong>{toPersianDigits(u.requestsAsRenter ?? 0)}</strong></div>
                              <div>درخواست به‌عنوان صاحب کالا: <strong>{toPersianDigits(u.requestsAsOwner ?? 0)}</strong></div>
                              <div>اجاره‌های تکمیل‌شده: <strong>{toPersianDigits(u.completedRentals)}</strong> · امتیاز: {toPersianDigits(u.renterRating.toFixed(1))} ({toPersianDigits(u.renterReviewCount)})</div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openListingsTarget('all', 'listings', u.phone || u.fullName)}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:border-[#14B8A6] font-semibold cursor-pointer"
                            >
                              مشاهده آگهی‌های این کاربر ({toPersianDigits(u.listingsCount ?? 0)})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOrdersFilter('all');
                                setOrdersQuery(u.phone || u.fullName);
                                setTab('orders');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:border-[#14B8A6] font-semibold cursor-pointer"
                            >
                              مشاهده سفارش‌های این کاربر ({toPersianDigits(u.ordersCount ?? 0)})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUserId(u.id);
                                setNotifyingUserId(null);
                                setUserEditForm({
                                  fullName: u.fullName,
                                  city: u.city || 'تهران',
                                  email: u.email || '',
                                  phone: u.phone || '',
                                  monetizationPlan: (u.monetizationPlan as 'free' | 'pro' | 'agency') || 'free',
                                  adCreditBalance: u.adCreditBalance,
                                  smsOptIn: u.smsOptIn ?? true,
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>ویرایش کامل اطلاعات کاربر</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNotifyingUserId(isNotifyingThisUser ? null : u.id);
                                setEditingUserId(null);
                                setNotifyTitle('');
                                setNotifyDescription('');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5" />
                              <span>ارسال اعلان مستقیم</span>
                            </button>
                          </div>

                          {isEditingThisUser && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                await handleUserControl(
                                  u.id,
                                  {
                                    fullName: userEditForm.fullName.trim(),
                                    city: userEditForm.city.trim(),
                                    email: userEditForm.email.trim(),
                                    phone: userEditForm.phone.trim() || null,
                                    monetizationPlan: userEditForm.monetizationPlan,
                                    adCreditBalance: Math.max(0, Number(userEditForm.adCreditBalance) || 0),
                                    smsOptIn: userEditForm.smsOptIn,
                                  },
                                  `اطلاعات کاربر «${userEditForm.fullName.trim()}» با موفقیت ذخیره شد.`
                                );
                                setEditingUserId(null);
                                setUserEditForm(null);
                              }}
                              className="p-4 rounded-xl bg-white dark:bg-[#111827] border-2 border-[#14B8A6]/50 space-y-3"
                            >
                              <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                                ویرایش کامل پروفایل و بسته کاربر
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <label className="block space-y-1">
                                  <span className="font-semibold">نام کامل</span>
                                  <input
                                    type="text"
                                    required
                                    value={userEditForm.fullName}
                                    onChange={(e) => setUserEditForm({ ...userEditForm, fullName: e.target.value })}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold">شهر</span>
                                  <input
                                    type="text"
                                    required
                                    value={userEditForm.city}
                                    onChange={(e) => setUserEditForm({ ...userEditForm, city: e.target.value })}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold">شماره موبایل</span>
                                  <input
                                    type="text"
                                    dir="ltr"
                                    value={userEditForm.phone}
                                    onChange={(e) => setUserEditForm({ ...userEditForm, phone: e.target.value })}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-left tabular-nums"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold">ایمیل</span>
                                  <input
                                    type="email"
                                    dir="ltr"
                                    value={userEditForm.email}
                                    onChange={(e) => setUserEditForm({ ...userEditForm, email: e.target.value })}
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none text-left"
                                  />
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold">بسته اشتراک</span>
                                  <select
                                    value={userEditForm.monetizationPlan}
                                    onChange={(e) =>
                                      setUserEditForm({
                                        ...userEditForm,
                                        monetizationPlan: e.target.value as 'free' | 'pro' | 'agency',
                                      })
                                    }
                                    className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                                  >
                                    <option value="free">رایگان (free)</option>
                                    <option value="pro">حرفه‌ای (pro)</option>
                                    <option value="agency">املاک / سازمانی (agency)</option>
                                  </select>
                                </label>
                                <label className="block space-y-1">
                                  <span className="font-semibold">موجودی اعتبار آگهی</span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={userEditForm.adCreditBalance}
                                    onChange={(e) =>
                                      setUserEditForm({
                                        ...userEditForm,
                                        adCreditBalance: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none tabular-nums"
                                  />
                                </label>
                              </div>
                              <label className="inline-flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={userEditForm.smsOptIn}
                                  onChange={(e) => setUserEditForm({ ...userEditForm, smsOptIn: e.target.checked })}
                                  className="w-4 h-4 accent-[#14B8A6]"
                                />
                                <span>دریافت پیامک‌های اطلاع‌رسانی فعال باشد</span>
                              </label>
                              <div className="flex items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={busyKey === `usr-ctrl-${u.id}`}
                                  className="px-4 py-1.5 rounded-lg bg-[#0F766E] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>ذخیره اطلاعات</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingUserId(null);
                                    setUserEditForm(null);
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                                >
                                  انصراف
                                </button>
                              </div>
                            </form>
                          )}

                          {isNotifyingThisUser && (
                            <form
                              onSubmit={(e) => void handleSendUserNotification(e, u.id)}
                              className="p-4 rounded-xl bg-white dark:bg-[#111827] border border-[#14B8A6]/50 space-y-3"
                            >
                              <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                                ارسال اعلان مستقیم در حساب کاربری «{u.fullName}»
                              </div>
                              <input
                                type="text"
                                required
                                value={notifyTitle}
                                onChange={(e) => setNotifyTitle(e.target.value)}
                                placeholder="عنوان اعلان (مثلاً: یادآوری تکمیل مدارک)"
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              />
                              <textarea
                                rows={2}
                                required
                                value={notifyDescription}
                                onChange={(e) => setNotifyDescription(e.target.value)}
                                placeholder="متن پیام مدیر برای این کاربر..."
                                className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="submit"
                                  disabled={busyKey === `usr-notify-${u.id}`}
                                  className="px-4 py-1.5 rounded-lg bg-[#0F766E] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  <span>ارسال اعلان</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setNotifyingUserId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                                >
                                  انصراف
                                </button>
                              </div>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB: ALL RENTAL REQUESTS OVERVIEW */}
          {tab === 'requests' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>نظارت کامل بر تمام درخواست‌های اجاره ({toPersianDigits(filteredRentalRequests.length)})</span>
                  </h3>
                  <p className="text-slate-500 mt-0.5">
                    مشاهده تمامی درخواست‌های ثبت‌شده بین اجاره‌گیرندگان و مالکان همراه با شماره تماس، تاریخ و مبالغ.
                  </p>
                </div>
                <div className="relative min-w-[230px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={requestsQuery}
                    onChange={(e) => setRequestsQuery(e.target.value)}
                    placeholder="جستجوی کد، کالا، نام یا موبایل..."
                    className="w-full h-9 pr-8 pl-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </div>
              </div>

              {filteredRentalRequests.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-slate-500">
                  درخواست اجاره‌ای یافت نشد.
                </div>
              ) : (
                filteredRentalRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold text-sm flex items-center gap-2">
                          <span>{reqItem.listingTitle}</span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF]">
                            {reqItem.status}
                          </span>
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          کد درخواست: <strong>{reqItem.requestCode}</strong> · ثبت: {reqItem.createdAt} · بازه: {reqItem.startDate} تا {reqItem.endDate} ({toPersianDigits(reqItem.days)} روز) · تحویل: {reqItem.deliveryMethod}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 tabular-nums flex flex-wrap gap-x-4 gap-y-1">
                          <span>
                            اجاره‌گیرنده: <strong>{reqItem.renterName}</strong> {reqItem.renterPhone ? `(${reqItem.renterPhone})` : ''}
                          </span>
                          <span>
                            صاحب کالا: <strong>{reqItem.ownerName}</strong> {reqItem.ownerPhone ? `(${reqItem.ownerPhone})` : ''}
                          </span>
                          <span>
                            تأییدهای این ماه کاربر (مالک):{' '}
                            <strong>
                              {toPersianDigits(reqItem.monthlyApprovedCount ?? 0)} از{' '}
                              {toPersianDigits(reqItem.freeMonthlyApprovedLimit ?? 5)}
                            </strong>
                          </span>
                        </div>
                        {(reqItem.commissionAmount ?? 0) > 0 && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-[11px] tabular-nums">
                            <span>
                              کارمزد مالک: <strong>{formatToman(reqItem.commissionAmount ?? 0)}</strong> (
                              {toPersianDigits(reqItem.commissionPercent ?? 0)}٪) · سهم اجاره‌گیرنده:{' '}
                              <strong>{formatToman(reqItem.renterCommissionAmount ?? 0)}</strong> (
                              {toPersianDigits(reqItem.renterCommissionPercent ?? 0)}٪)
                            </span>
                            <span>
                              (
                              {reqItem.commissionStatus === 'paid'
                                ? 'پرداخت‌شده'
                                : reqItem.commissionStatus === 'waived'
                                ? 'معاف'
                                : 'در انتظار پرداخت'}
                              )
                            </span>
                          </div>
                        )}
                        {reqItem.note && (
                          <div className="text-slate-500 bg-slate-50 dark:bg-slate-900 p-2 rounded-lg">
                            توضیح اجاره‌گیرنده: {reqItem.note}
                          </div>
                        )}
                      </div>
                      <div className="text-left space-y-1 tabular-nums shrink-0">
                        <div className="text-sm font-extrabold text-[#0F766E] dark:text-[#2DD4BF]">
                          اجاره: {formatToman(reqItem.totalPrice)}
                        </div>
                        <div className="text-slate-500">ودیعه: {formatToman(reqItem.deposit)}</div>
                        {onOpenListing && (
                          <button
                            type="button"
                            onClick={() => onOpenListing(reqItem.listingId)}
                            className="text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                          >
                            مشاهده آگهی ←
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: LISTINGS APPROVAL QUEUE & SAFETY REPORTS */}
          {tab === 'listings' && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminListingsQueue
              key={listingsQueueKey}
              listings={data.listings}
              reports={data.reports}
              busyKey={busyKey}
              initialFilter={listingsInitialFilter}
              initialQuery={listingsInitialQuery}
              focusSection={listingsFocusSection}
              onOpenListing={onOpenListing}
              onApprove={(id) => handleReviewListing(id, 'approve')}
              onReject={(id, reason, sendEmergencySms) =>
                handleReviewListing(id, 'reject', reason, sendEmergencySms)
              }
              onModerate={handleModerateListing}
              onBulkReview={handleBulkReviewListings}
              onDelete={handleDeleteListing}
              onReportStatus={handleReportStatus}
            />
            </Suspense>
          )}

          {/* TAB: SMS NOTIFICATIONS & DISCOUNT CODES */}
          {tab === 'promos' && (
            <Suspense fallback={<AdminTabFallback />}>
            <AdminPromoSmsManager
              onShowToast={onShowToast}
              onStatsChanged={() => void loadOverview()}
            />
            </Suspense>
          )}

          {/* TAB 5: BLACKLIST */}
          {tab === 'blacklist' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddBlacklistEntry}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4 text-xs"
              >
                <div className="font-bold text-sm">افزودن شماره موبایل یا کد ملی به لیست سیاه</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    dir="ltr"
                    value={banPhone}
                    onChange={(e) => setBanPhone(e.target.value)}
                    placeholder="شماره موبایل (09xxxxxxxxx)"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={banNationalCode}
                    onChange={(e) => setBanNationalCode(e.target.value)}
                    placeholder="کد ملی ۱۰ رقمی"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums"
                  />
                  <input
                    type="text"
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                    placeholder="دلیل مسدودیت"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busyKey === 'add-blacklist'}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    ثبت در لیست سیاه
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {data.blacklist.length === 0 ? (
                  <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
                    هیچ موردی در لیست سیاه وجود ندارد.
                  </div>
                ) : (
                  data.blacklist.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="font-bold tabular-nums">
                          {entry.phone ? `موبایل: ${entry.phone}` : ''}
                          {entry.phone && entry.nationalCode ? ' · ' : ''}
                          {entry.nationalCode ? `کد ملی: ${entry.nationalCode}` : ''}
                        </div>
                        <div className="text-slate-500">{entry.reason}</div>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === `del-bl-${entry.id}`}
                        onClick={() => void handleRemoveBlacklistEntry(entry.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      ) : null}

      {receiptPreviewUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setReceiptPreviewUrl(null)}
        >
          <div
            className="max-w-2xl w-full rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm">تصویر فیش واریزی کارت‌به‌کارت</div>
              <button
                type="button"
                onClick={() => setReceiptPreviewUrl(null)}
                className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                بستن
              </button>
            </div>
            <div className="max-h-[75vh] overflow-auto flex justify-center bg-slate-100 dark:bg-slate-900 rounded-xl p-2">
              <img
                src={receiptPreviewUrl}
                alt="تصویر فیش واریزی"
                className="max-w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
