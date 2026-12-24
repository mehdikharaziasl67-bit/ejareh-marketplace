import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Ban,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  apiAdminDeleteBlacklist,
  apiAdminDeleteListing,
  apiAdminDeleteOrder,
  apiAdminFetchCms,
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
import { AdminContentManager } from '../admin/AdminContentManager';
import { AdminGuidesManager } from '../admin/AdminGuidesManager';
import { AdminListingsQueue } from '../admin/AdminListingsQueue';
import { AdminPromoSmsManager } from '../admin/AdminPromoSmsManager';
import { AdminRevenuePanel } from '../admin/AdminRevenuePanel';
import { AdminRulesManager } from '../admin/AdminRulesManager';

interface AdminConsoleViewProps {
  onBack: () => void;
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
  onShowToast,
  onSettingsUpdated,
  onCmsUpdated,
  onMarketplaceChanged,
}) => {
  const [tab, setTab] = useState<AdminTab>('settings');
  const [listingsInitialFilter, setListingsInitialFilter] = useState<
    'all' | 'pending_review' | 'active'
  >('all');
  const [listingsFocusSection, setListingsFocusSection] = useState<'listings' | 'reports'>('listings');
  const [listingsQueueKey, setListingsQueueKey] = useState(0);
  const [ordersFilter, setOrdersFilter] = useState<OrdersFilter>('all');
  const [ordersQuery, setOrdersQuery] = useState('');
  const [usersFilter, setUsersFilter] = useState<UsersFilter>('all');
  const [usersQuery, setUsersQuery] = useState('');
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

  const handleOrderAction = async (orderId: string, action: 'approve' | 'reject' | 'waive') => {
    setBusyKey(`ord-${orderId}-${action}`);
    setError('');
    try {
      await apiAdminReviewOrder(orderId, action, orderNotes[orderId]?.trim() || undefined);
      await loadOverview();
      onShowToast(
        action === 'approve'
          ? 'پرداخت تأیید و خدمات فعال شد.'
          : action === 'waive'
          ? 'سفارش به‌صورت معاف/رایگان فعال شد.'
          : 'سفارش رد شد.'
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

  const handleToggleUserBan = async (userId: string, phone: string | undefined, nationalCode: string | undefined, isCurrentlyBanned: boolean) => {
    setBusyKey(`ban-${userId}`);
    setError('');
    try {
      await apiAdminSetBlacklist({
        userId,
        phone,
        nationalCode,
        reason: isCurrentlyBanned ? 'رفع مسدودیت توسط مدیر سایت' : 'مسدودیت به‌دلیل نقض قوانین اجاره',
        ban: !isCurrentlyBanned,
      });
      await loadOverview();
      onShowToast(isCurrentlyBanned ? 'کاربر از لیست سیاه خارج شد.' : 'کاربر در لیست سیاه قرار گرفت.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت مسدودیت ناموفق بود.');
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
    patch: { isAdmin?: boolean; adCreditDelta?: number },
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
    patch: {
      status?: 'active' | 'paused';
      isUrgent?: boolean;
      isPelle?: boolean;
    },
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

  const handleCmsSettingsSaved = (nextSettings: SiteCmsSettings) => {
    setCms((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, settings: nextSettings };
      onCmsUpdated?.(updated);
      return updated;
    });
  };

  const pendingListingsAttention =
    (data?.stats.pendingReviewListingsCount ?? 0) + (data?.stats.openReportsCount ?? 0);

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'revenue', label: 'درآمد و سال مالی' },
    { id: 'settings', label: 'تنظیمات درآمدزایی' },
    { id: 'content', label: 'محتوای سایت' },
    { id: 'rules', label: `قوانین و مقررات (${toPersianDigits(cms?.rules.length ?? 0)})` },
    { id: 'guides', label: `مقالات و راهنما (${toPersianDigits(cms?.guides.length ?? 0)})` },
    {
      id: 'orders',
      label: `سفارش‌ها (${toPersianDigits(data?.stats.pendingOrdersCount ?? 0)})`,
    },
    {
      id: 'users',
      label: `کاربران و احراز هویت (${toPersianDigits(data?.stats.pendingKycCount ?? 0)})`,
    },
    {
      id: 'listings',
      label: `تأیید آگهی‌ها و گزارش‌ها (${toPersianDigits(pendingListingsAttention)})`,
    },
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
    focus: 'listings' | 'reports' = 'listings'
  ) => {
    setListingsInitialFilter(nextFilter);
    setListingsFocusSection(focus);
    setListingsQueueKey((k) => k + 1);
    setTab('listings');
  };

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
            <span>بازگشت به داشبورد</span>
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
            <AdminRevenuePanel
              orders={data.orders}
              onOpenOrdersTab={(nextFilter) => {
                setOrdersFilter(nextFilter);
                setTab('orders');
              }}
            />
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
                    ['pelleDays', 'مدت ثابت‌ماندن پله (روز)'],
                    ['urgentFee', 'هزینه نشان فوری ۷ روزه (تومان)'],
                    ['renewFee', 'هزینه تمدید آگهی (تومان)'],
                    ['proPackagePrice', 'قیمت بسته حرفه‌ای ۱۰ آگهی (تومان)'],
                    ['agencyPackagePrice', 'قیمت بسته املاک ۳۵ آگهی (تومان)'],
                    ['listingValidityDays', 'مدت اعتبار هر آگهی (روز)'],
                    ['reminderDaysBeforeExpiry', 'ارسال اعلان یادآوری تمدید چند روز قبل از انقضا'],
                    ['welcomeCreditAmount', 'اعتبار هدیه ثبت‌نام کاربر جدید (تعداد آگهی)'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block space-y-1.5">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{label}</span>
                    <input
                      type="number"
                      min={0}
                      value={settingsForm[key] ?? 0}
                      onChange={(e) =>
                        setSettingsForm((prev) =>
                          prev ? { ...prev, [key]: Math.max(0, Number(e.target.value) || 0) } : prev
                        )
                      }
                      className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums focus:border-[#14B8A6]"
                    />
                  </label>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.firstListingFree}
                    onChange={(e) =>
                      setSettingsForm((prev) =>
                        prev ? { ...prev, firstListingFree: e.target.checked } : prev
                      )
                    }
                    className="w-4 h-4 mt-0.5 accent-[#14B8A6]"
                  />
                  <span>
                    <strong className="block">اولین آگهی هر کاربر رایگان باشد</strong>
                    <span className="text-slate-500">برای جذب سریع آگهی‌دهندگان در شروع کار سایت</span>
                  </span>
                </label>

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
                    <option value="manual">کارت‌به‌کارت و تأیید دستی (بدون درگاه)</option>
                    <option value="zarinpal">
                      درگاه زرین‌پال ({data.readiness?.zarinpalConfigured ? 'کلید تنظیم شده' : 'نیازمند ZARINPAL_MERCHANT_ID'})
                    </option>
                    <option value="zibal">
                      درگاه زیبال ({data.readiness?.zibalConfigured ? 'کلید تنظیم شده' : 'نیازمند ZIBAL_MERCHANT_ID'})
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
            <AdminContentManager
              settings={cms.settings}
              onSaved={handleCmsSettingsSaved}
              onShowToast={onShowToast}
            />
          )}

          {/* TAB: RULES MANAGER */}
          {tab === 'rules' && cms && (
            <AdminRulesManager
              rules={cms.rules}
              onRefresh={loadCms}
              onShowToast={onShowToast}
            />
          )}

          {/* TAB: GUIDES / ARTICLES MANAGER */}
          {tab === 'guides' && cms && (
            <AdminGuidesManager
              guides={cms.guides}
              onRefresh={loadCms}
              onShowToast={onShowToast}
            />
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
                      <div className="space-y-1">
                        <div className="font-bold text-sm">
                          {ORDER_TYPE_LABEL[order.orderType]}
                          {order.listingTitle ? ` — ${order.listingTitle}` : ''}
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          کاربر: {order.userName || 'نامشخص'} {order.userPhone ? `(${order.userPhone})` : ''} · کد {order.orderCode}
                          {order.couponCode ? ` · کد تخفیف: ${order.couponCode}` : ''}
                        </div>
                        {order.trackingRef && (
                          <div className="text-sky-700 dark:text-sky-400 font-semibold">
                            کد پیگیری واریز: <span dir="ltr" className="tabular-nums">{order.trackingRef}</span>
                          </div>
                        )}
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
                            placeholder="یادداشت مدیر (اختیاری)"
                            className="flex-1 min-w-[180px] h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `ord-${order.id}-approve`}
                            onClick={() => void handleOrderAction(order.id, 'approve')}
                            className="h-9 px-3.5 rounded-lg bg-[#0F766E] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تأیید پرداخت</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `ord-${order.id}-waive`}
                            onClick={() => void handleOrderAction(order.id, 'waive')}
                            className="h-9 px-3.5 rounded-lg border border-[#0F766E] text-[#0F766E] dark:text-[#2DD4BF] font-bold cursor-pointer disabled:opacity-50"
                          >
                            معاف/رایگان
                          </button>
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
                filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                >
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
                          مسدود
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {u.phone || 'بدون موبایل'} · {u.email || 'بدون ایمیل'} · کد ملی: {u.nationalCode || 'ثبت‌نشده'} · ۴ رقم کارت: {u.bankCardLast4 || '—'}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      وضعیت هویت: <strong>{KYC_STATUS_LABEL[u.kycStatus] || u.kycStatus}</strong> · امتیاز اجاره‌گیرنده: {toPersianDigits(u.renterRating.toFixed(1))} ({toPersianDigits(u.renterReviewCount)}) · اعتبار آگهی: {toPersianDigits(u.adCreditBalance)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                          { adCreditDelta: 5 },
                          `۵ اعتبار آگهی به «${u.fullName}» اضافه شد.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3" />
                      <span>۵ اعتبار</span>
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
                    {(u.kycStatus === 'pending' || u.kycStatus === 'rejected') && (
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
                      {u.isBlacklisted ? 'رفع مسدودیت' : 'افزودن به لیست سیاه'}
                    </button>
                  </div>
                </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: LISTINGS APPROVAL QUEUE & SAFETY REPORTS */}
          {tab === 'listings' && (
            <AdminListingsQueue
              key={listingsQueueKey}
              listings={data.listings}
              reports={data.reports}
              busyKey={busyKey}
              initialFilter={listingsInitialFilter}
              focusSection={listingsFocusSection}
              onApprove={(id) => handleReviewListing(id, 'approve')}
              onReject={(id, reason, sendEmergencySms) =>
                handleReviewListing(id, 'reject', reason, sendEmergencySms)
              }
              onModerate={handleModerateListing}
              onDelete={handleDeleteListing}
              onReportStatus={handleReportStatus}
            />
          )}

          {/* TAB: SMS NOTIFICATIONS & DISCOUNT CODES */}
          {tab === 'promos' && (
            <AdminPromoSmsManager
              onShowToast={onShowToast}
              onStatsChanged={() => void loadOverview()}
            />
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
    </div>
  );
};
