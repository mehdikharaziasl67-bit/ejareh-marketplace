import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Layers,
  PauseCircle,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { AdminOverviewPayload } from '../../lib/api';
import { formatToman, toPersianDigits } from '../../utils/format';

type ListingItem = AdminOverviewPayload['listings'][number];
type ReportItem = AdminOverviewPayload['reports'][number];

export type AdminListingUpdatePatch = {
  title?: string;
  description?: string;
  city?: string;
  neighborhood?: string;
  priceDaily?: number;
  priceWeekly?: number | null;
  priceMonthly?: number | null;
  deposit?: number;
  status?: 'active' | 'paused' | 'expired' | 'pending_payment' | 'pending_review' | 'rejected';
  isUrgent?: boolean;
  isPelle?: boolean;
  paymentStatus?: 'paid' | 'pending_payment' | 'waived';
  extendDays?: number;
};

type FilterKey =
  | 'all'
  | 'pending_review'
  | 'active'
  | 'rejected'
  | 'pending_payment'
  | 'inactive';

const LISTING_STATUS_META: Record<string, { label: string; cls: string }> = {
  active: {
    label: 'فعال و منتشرشده',
    cls: 'text-emerald-700 dark:text-emerald-400',
  },
  pending_review: {
    label: 'در انتظار تأیید مدیر',
    cls: 'text-amber-700 dark:text-amber-400',
  },
  rejected: {
    label: 'ردشده (نیازمند اصلاح)',
    cls: 'text-rose-700 dark:text-rose-400',
  },
  pending_payment: {
    label: 'در انتظار پرداخت',
    cls: 'text-sky-700 dark:text-sky-400',
  },
  paused: {
    label: 'متوقف‌شده',
    cls: 'text-slate-600 dark:text-slate-400',
  },
  expired: {
    label: 'منقضی‌شده',
    cls: 'text-slate-500 dark:text-slate-400',
  },
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  paid: 'پرداخت‌شده',
  pending_payment: 'پرداخت‌نشده',
  waived: 'معاف / رایگان',
};

const REPORT_TYPE_LABEL: Record<string, string> = {
  listing: 'گزارش آگهی',
  user: 'تخلف کاربر',
  dispute: 'اختلاف / پشتیبانی',
};

const QUICK_REJECTION_REASONS = [
  'تصاویر نامناسب، بی‌کیفیت یا ناقص است.',
  'قیمت یا مبلغ ودیعه غیرواقعی و گمراه‌کننده است.',
  'توضیحات کالا و شرایط تحویل ناقص است.',
  'این کالا/آگهی مغایر با قوانین انتشار سایت است.',
];

interface AdminListingsQueueProps {
  listings: ListingItem[];
  reports: ReportItem[];
  busyKey: string | null;
  initialFilter?: FilterKey;
  initialQuery?: string;
  focusSection?: 'listings' | 'reports';
  onOpenListing?: (listingId: string) => void;
  onApprove: (listingId: string) => Promise<void>;
  onReject: (listingId: string, reason: string, sendEmergencySms?: boolean) => Promise<void>;
  onModerate: (
    listingId: string,
    patch: AdminListingUpdatePatch,
    toastMsg: string
  ) => Promise<void>;
  onBulkReview?: (listingIds: string[], action: 'approve' | 'pause') => Promise<void>;
  onDelete: (listingId: string) => Promise<void>;
  onReportStatus: (reportId: string, status: 'open' | 'reviewing' | 'resolved') => Promise<void>;
}

export const AdminListingsQueue: React.FC<AdminListingsQueueProps> = ({
  listings,
  reports,
  busyKey,
  initialFilter = 'all',
  initialQuery = '',
  focusSection = 'listings',
  onOpenListing,
  onApprove,
  onReject,
  onModerate,
  onBulkReview,
  onDelete,
  onReportStatus,
}) => {
  const reportsRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<FilterKey>(initialFilter);
  const [query, setQuery] = useState(initialQuery);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    title: string;
    city: string;
    neighborhood: string;
    priceDaily: number;
    priceWeekly: string;
    priceMonthly: string;
    deposit: number;
    description: string;
    status: 'active' | 'paused' | 'expired' | 'pending_payment' | 'pending_review' | 'rejected';
    paymentStatus: 'paid' | 'pending_payment' | 'waived';
  } | null>(null);

  const openEditForm = (item: ListingItem) => {
    setEditingId(item.id);
    setExpandedId(item.id);
    setRejectingId(null);
    setEditForm({
      title: item.title,
      city: item.city,
      neighborhood: item.neighborhood ?? '',
      priceDaily: item.priceDaily ?? 0,
      priceWeekly: item.priceWeekly ? String(item.priceWeekly) : '',
      priceMonthly: item.priceMonthly ? String(item.priceMonthly) : '',
      deposit: item.deposit ?? 0,
      description: item.description ?? '',
      status: item.status as 'active' | 'paused' | 'expired' | 'pending_payment' | 'pending_review' | 'rejected',
      paymentStatus: (item.paymentStatus as 'paid' | 'pending_payment' | 'waived') || 'paid',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent, listingId: string) => {
    e.preventDefault();
    if (!editForm) return;
    await onModerate(
      listingId,
      {
        title: editForm.title.trim(),
        city: editForm.city.trim(),
        neighborhood: editForm.neighborhood.trim(),
        priceDaily: Math.max(0, Number(editForm.priceDaily) || 0),
        priceWeekly: editForm.priceWeekly.trim() ? Math.max(0, Number(editForm.priceWeekly) || 0) : null,
        priceMonthly: editForm.priceMonthly.trim() ? Math.max(0, Number(editForm.priceMonthly) || 0) : null,
        deposit: Math.max(0, Number(editForm.deposit) || 0),
        description: editForm.description.trim(),
        status: editForm.status,
        paymentStatus: editForm.paymentStatus,
      },
      'تغییرات کامل آگهی با موفقیت ذخیره شد.'
    );
    setEditingId(null);
    setEditForm(null);
  };

  useEffect(() => {
    if (focusSection === 'reports' && reportsRef.current) {
      reportsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusSection]);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectEmergencySms, setRejectEmergencySms] = useState(false);
  const [rejectError, setRejectError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'risky'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'risk' | 'reports'>('newest');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reportCategory, setReportCategory] = useState<'all' | 'abuse' | 'support' | 'feedback'>('all');

  const classifyReport = (rep: AdminOverviewPayload['reports'][number]): 'abuse' | 'support' | 'feedback' => {
    const ref = (rep.targetRef || '').trim();
    if (ref.startsWith('بازخورد')) return 'feedback';
    if (ref.startsWith('پشتیبانی') || ref.includes('تماس با پشتیبانی')) return 'support';
    return 'abuse';
  };

  const reportCounts = useMemo(() => {
    const counts = { all: reports.length, abuse: 0, support: 0, feedback: 0 };
    for (const r of reports) {
      counts[classifyReport(r)] += 1;
    }
    return counts;
  }, [reports]);

  const filteredReports = useMemo(
    () => (reportCategory === 'all' ? reports : reports.filter((r) => classifyReport(r) === reportCategory)),
    [reports, reportCategory]
  );

  const availableCities = useMemo(
    () => Array.from(new Set(listings.map((l) => l.city).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fa')),
    [listings]
  );

  const counts = useMemo(() => {
    const c = {
      all: listings.length,
      pending_review: 0,
      active: 0,
      rejected: 0,
      pending_payment: 0,
      inactive: 0,
      risky: 0,
    };
    for (const item of listings) {
      if (item.status === 'pending_review') c.pending_review += 1;
      else if (item.status === 'active') c.active += 1;
      else if (item.status === 'rejected') c.rejected += 1;
      else if (item.status === 'pending_payment') c.pending_payment += 1;
      else c.inactive += 1;
      if (item.moderation && item.moderation.riskLevel !== 'low') c.risky += 1;
    }
    return c;
  }, [listings]);

  const filteredListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = listings.filter((item) => {
      if (filter === 'pending_review' && item.status !== 'pending_review') return false;
      if (filter === 'active' && item.status !== 'active') return false;
      if (filter === 'rejected' && item.status !== 'rejected') return false;
      if (filter === 'pending_payment' && item.status !== 'pending_payment') return false;
      if (filter === 'inactive' && item.status !== 'paused' && item.status !== 'expired') {
        return false;
      }
      if (cityFilter !== 'all' && item.city !== cityFilter) return false;
      if (riskFilter === 'risky' && (!item.moderation || item.moderation.riskLevel === 'low')) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q) ||
        (item.ownerPhone ?? '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'risk') {
      return [...list].sort((a, b) => (b.moderation?.score ?? 0) - (a.moderation?.score ?? 0));
    }
    if (sortBy === 'reports') {
      return [...list].sort((a, b) => (b.openReportsCount ?? 0) - (a.openReportsCount ?? 0));
    }
    return list;
  }, [listings, filter, cityFilter, riskFilter, sortBy, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const allFilteredSelected =
    filteredListings.length > 0 && filteredListings.every((l) => selectedIds.includes(l.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredListings.map((l) => l.id));
    }
  };

  const handleBulkAction = async (action: 'approve' | 'pause') => {
    if (!onBulkReview || selectedIds.length === 0) return;
    await onBulkReview(selectedIds, action);
    setSelectedIds([]);
  };

  const openRejectForm = (item: ListingItem) => {
    setRejectingId(item.id);
    setRejectReason(item.rejectionReason ?? '');
    setRejectEmergencySms(false);
    setRejectError('');
    setConfirmDeleteId(null);
  };

  const handleConfirmReject = async (listingId: string) => {
    if (rejectReason.trim().length < 3) {
      setRejectError('لطفاً دلیل رد آگهی را بنویسید یا یکی از گزینه‌های آماده را انتخاب کنید.');
      return;
    }
    setRejectError('');
    await onReject(listingId, rejectReason.trim(), rejectEmergencySms);
    setRejectingId(null);
    setRejectReason('');
    setRejectEmergencySms(false);
  };

  const filterButtons: { id: FilterKey; label: string; count: number }[] = [
    { id: 'pending_review', label: 'در انتظار تأیید', count: counts.pending_review },
    { id: 'all', label: 'همه آگهی‌ها', count: counts.all },
    { id: 'active', label: 'تأییدشده / فعال', count: counts.active },
    { id: 'rejected', label: 'ردشده', count: counts.rejected },
    { id: 'pending_payment', label: 'در انتظار پرداخت', count: counts.pending_payment },
    { id: 'inactive', label: 'متوقف / منقضی', count: counts.inactive },
  ];

  return (
    <div className="space-y-8 text-xs">
      {/* LISTING APPROVAL & MODERATION QUEUE */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm">
              صف بررسی، تأیید یا رد آگهی‌های اجاره‌دهندگان
            </h3>
            <p className="text-slate-500 mt-0.5">
              می‌توانید جزئیات و تصاویر هر آگهی را ببینید و با ثبت دلیل آن را تأیید، رد، متوقف یا حذف کنید.
            </p>
          </div>
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی عنوان، مالک، شهر..."
              className="w-full h-9 pr-9 pl-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
            />
          </div>
        </div>

        {/* Status Filter Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`px-3 py-1.5 rounded-lg border font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                filter === btn.id
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]'
              }`}
            >
              {btn.label} ({toPersianDigits(btn.count)})
            </button>
          ))}
        </div>

        {/* City, Auto-Moderation Risk, Sort & Bulk Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B]">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              aria-label="فیلتر بر اساس شهر"
            >
              <option value="all">همه شهرها ({toPersianDigits(availableCities.length)})</option>
              {availableCities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setRiskFilter((prev) => (prev === 'risky' ? 'all' : 'risky'))}
              className={`h-8 px-3 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                riskFilter === 'risky'
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-rose-400'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>مشکوک / پرریسک ({toPersianDigits(counts.risky)})</span>
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'risk' | 'reports')}
              className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              aria-label="مرتب‌سازی صف"
            >
              <option value="newest">مرتب‌سازی: جدیدترین</option>
              <option value="risk">مرتب‌سازی: پرریسک‌ترین (فیلتر هوشمند)</option>
              <option value="reports">مرتب‌سازی: بیشترین گزارش تخلف</option>
            </select>
          </div>

          {onBulkReview && filteredListings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={toggleSelectAllFiltered}
                  className="w-4 h-4 accent-[#14B8A6]"
                />
                <span>انتخاب همه ({toPersianDigits(filteredListings.length)})</span>
              </label>

              {selectedIds.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={busyKey === 'bulk-lst-approve'}
                    onClick={() => void handleBulkAction('approve')}
                    className="h-8 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تأیید گروهی ({toPersianDigits(selectedIds.length)})</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === 'bulk-lst-pause'}
                    onClick={() => void handleBulkAction('pause')}
                    className="h-8 px-3 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-400 bg-white dark:bg-[#111827] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                    <span>توقف گروهی</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {filteredListings.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-slate-500">
            {filter === 'pending_review'
              ? 'در حال حاضر آگهی‌ای در صف انتظار تأیید وجود ندارد.'
              : 'آگهی‌ای با این فیلتر یافت نشد.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredListings.map((item) => {
              const meta = LISTING_STATUS_META[item.status] ?? {
                label: item.status,
                cls: 'text-slate-600',
              };
              const isExpanded = expandedId === item.id;
              const isRejecting = rejectingId === item.id;
              const thumb = item.images && item.images.length > 0 ? item.images[0] : '';

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-3 ${
                    item.status === 'pending_review'
                      ? 'border-amber-300 dark:border-amber-800'
                      : 'border-[#E2E8F0] dark:border-[#1E293B]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row gap-3.5">
                    {onBulkReview && (
                      <div className="flex items-start pt-1 shrink-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                          aria-label={`انتخاب آگهی ${item.title}`}
                          className="w-4 h-4 accent-[#14B8A6] cursor-pointer"
                        />
                      </div>
                    )}
                    {/* Thumbnail */}
                    <div className="w-full sm:w-24 h-28 sm:h-auto sm:aspect-[100/80] rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-6 h-6 text-slate-400" />
                      )}
                    </div>

                    {/* Core info */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm leading-snug">{item.title}</span>
                          {item.moderation && item.moderation.riskLevel === 'high' && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                              پرریسک (امتیاز {toPersianDigits(item.moderation.score)})
                            </span>
                          )}
                          {item.moderation && item.moderation.riskLevel === 'medium' && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                              نیازمند دقت ({toPersianDigits(item.moderation.score)})
                            </span>
                          )}
                          {(item.openReportsCount ?? 0) > 0 && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                              {toPersianDigits(item.openReportsCount ?? 0)} گزارش تخلف باز
                            </span>
                          )}
                        </div>
                        <span className={`font-bold shrink-0 ${meta.cls}`}>{meta.label}</span>
                      </div>

                      {item.moderation && item.moderation.flags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.moderation.flags.map((flag, idx) => (
                            <span
                              key={`${item.id}-flag-${idx}`}
                              className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[10px] font-semibold"
                            >
                              ⚠ {flag}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-500 tabular-nums">
                        <span>
                          مالک: <strong className="text-slate-700 dark:text-slate-200">{item.ownerName}</strong>
                          {item.ownerPhone ? ` (${item.ownerPhone})` : ''}
                        </span>
                        <span>·</span>
                        <span>
                          {item.city}
                          {item.neighborhood ? `، ${item.neighborhood}` : ''}
                        </span>
                        <span>·</span>
                        <span>ثبت: {item.createdAt}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                        {item.priceDaily !== undefined && (
                          <span>
                            اجاره: <strong>{formatToman(item.priceDaily)}</strong>
                          </span>
                        )}
                        {item.deposit !== undefined && (
                          <span>
                            ودیعه: <strong>{formatToman(item.deposit)}</strong>
                          </span>
                        )}
                        <span>
                          پرداخت: <strong>{PAYMENT_STATUS_LABEL[item.paymentStatus] || item.paymentStatus}</strong>
                        </span>
                        {item.isPelle && (
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">
                            پله فعال{item.pelleUntil ? ` تا ${item.pelleUntil}` : ''}
                          </span>
                        )}
                        {item.isUrgent && <span className="font-bold text-rose-600">فوری</span>}
                        {item.ladderCount && item.ladderCount > 0 ? (
                          <span className="text-slate-500">نردبان: {item.ladderCount} بار</span>
                        ) : null}
                        {item.expiresAt && <span className="text-slate-400">اعتبار تا {item.expiresAt}</span>}
                      </div>

                      {item.status === 'rejected' && item.rejectionReason && (
                        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
                          <strong>دلیل رد:</strong> {item.rejectionReason}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expandable Complete Listing Details & Inline Full Editor */}
                  {isExpanded && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-4 text-slate-700 dark:text-slate-200">
                      {/* Full Photos Gallery */}
                      {item.images && item.images.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-bold text-slate-600 dark:text-slate-300">
                            گالری تصاویر آگهی ({toPersianDigits(item.images.length)} تصویر):
                          </div>
                          <div className="flex items-center gap-2 overflow-x-auto pb-1">
                            {item.images.map((src, i) => (
                              <a
                                key={`${item.id}-img-${i}`}
                                href={src}
                                target="_blank"
                                rel="noreferrer"
                                className="w-24 aspect-[100/80] rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 hover:ring-2 hover:ring-[#14B8A6]"
                                title="مشاهده تصویر در ابعاد کامل"
                              >
                                <img src={src} alt={`${item.title} ${i + 1}`} className="w-full h-full object-cover" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Complete Metadata Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                        <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1">
                          <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">اطلاعات کامل مالک</div>
                          <div>نام: <strong>{item.ownerName}</strong> {item.ownerVerified ? '✅ تأییدشده' : ''}</div>
                          <div>موبایل: <span dir="ltr" className="tabular-nums">{item.ownerPhone || '—'}</span></div>
                          <div>ایمیل: <span dir="ltr">{item.ownerEmail || '—'}</span></div>
                          <div>شهر مالک: {item.ownerCity || '—'} · وضعیت هویت: {item.ownerKycStatus || '—'}</div>
                        </div>

                        <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1 tabular-nums">
                          <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">قیمت‌گذاری و شرایط</div>
                          <div>روزانه: <strong>{formatToman(item.priceDaily ?? 0)}</strong></div>
                          <div>هفتگی: {item.priceWeekly ? formatToman(item.priceWeekly) : '—'} · ماهانه: {item.priceMonthly ? formatToman(item.priceMonthly) : '—'}</div>
                          <div>ودیعه: <strong>{formatToman(item.deposit ?? 0)}</strong> · ارزش اظهارشده: {item.itemDeclaredValue ? formatToman(item.itemDeclaredValue) : '—'}</div>
                          <div>بازه اجاره: {toPersianDigits(item.minDays ?? 1)} تا {toPersianDigits(item.maxDays ?? 30)} روز · ضریب دیرکرد: {toPersianDigits(item.lateFeeMultiplier ?? 1.5)}×</div>
                        </div>

                        <div className="p-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 space-y-1 tabular-nums">
                          <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">مشخصات، تحویل و آمار</div>
                          <div>برند/مدل: {[item.brand, item.model].filter(Boolean).join(' ') || '—'} · وضعیت کالا: {item.condition || '—'}</div>
                          <div>تحویل: {item.pickupAvailable ? 'حضوری ✓' : 'حضوری ✕'} · {item.deliveryAvailable ? 'ارسال ✓' : 'ارسال ✕'}</div>
                          <div>ضمانت: {item.guaranteeType || '—'} · هزینه ثبت: {formatToman(item.listingFeeAmount)}</div>
                          <div>آمار: {toPersianDigits(item.requestsCount ?? 0)} درخواست ({toPersianDigits(item.monthlyApprovedRentals ?? 0)} تأیید این ماه) · {toPersianDigits(item.reviewsCount ?? 0)} نظر · {toPersianDigits(item.favoritesCount ?? 0)} نشان‌شده</div>
                        </div>
                      </div>

                      {/* Description + Specs + Rules */}
                      <div className="space-y-2">
                        <div className="font-bold">توضیحات ثبت‌شده توسط مالک:</div>
                        <p className="leading-6 whitespace-pre-line bg-white dark:bg-[#111827] p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
                          {item.description || 'توضیحاتی ثبت نشده است.'}
                        </p>
                      </div>

                      {item.specs && item.specs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {item.specs.map((sp, i) => (
                            <span
                              key={`${item.id}-sp-${i}`}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-[11px]"
                            >
                              <span className="text-slate-500">{sp.label}:</span> <strong>{sp.value}</strong>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-1 text-slate-500 text-[11px]">
                        {item.requiredDocs && <span>مدارک لازم: <strong>{item.requiredDocs}</strong></span>}
                        {item.cancellationPolicy && <span>سیاست لغو: <strong>{item.cancellationPolicy}</strong></span>}
                        {item.reviewedAt && <span>آخرین بررسی: {item.reviewedAt}</span>}
                        {item.rules && item.rules.length > 0 && (
                          <span>قوانین مالک: {item.rules.join(' | ')}</span>
                        )}
                      </div>

                      {/* Inline Full Edit Form for Admin */}
                      {editingId === item.id && editForm && (
                        <form
                          onSubmit={(e) => void handleSaveEdit(e, item.id)}
                          className="p-4 rounded-xl bg-white dark:bg-[#111827] border-2 border-[#14B8A6]/50 space-y-3"
                        >
                          <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF] flex items-center gap-1.5">
                            <Edit3 className="w-4 h-4" />
                            <span>ویرایش کامل آگهی توسط مدیر</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <label className="block space-y-1 sm:col-span-2">
                              <span className="font-semibold">عنوان آگهی</span>
                              <input
                                type="text"
                                required
                                value={editForm.title}
                                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#14B8A6]"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">وضعیت آگهی</span>
                              <select
                                value={editForm.status}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    status: e.target.value as typeof editForm.status,
                                  })
                                }
                                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              >
                                <option value="active">فعال و منتشرشده</option>
                                <option value="pending_review">در انتظار تأیید مدیر</option>
                                <option value="pending_payment">در انتظار پرداخت</option>
                                <option value="paused">متوقف‌شده</option>
                                <option value="rejected">ردشده</option>
                                <option value="expired">منقضی‌شده</option>
                              </select>
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">شهر</span>
                              <input
                                type="text"
                                required
                                value={editForm.city}
                                onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">محله</span>
                              <input
                                type="text"
                                value={editForm.neighborhood}
                                onChange={(e) => setEditForm({ ...editForm, neighborhood: e.target.value })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">وضعیت پرداخت</span>
                              <select
                                value={editForm.paymentStatus}
                                onChange={(e) =>
                                  setEditForm({
                                    ...editForm,
                                    paymentStatus: e.target.value as typeof editForm.paymentStatus,
                                  })
                                }
                                className="w-full h-9 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                              >
                                <option value="paid">پرداخت‌شده</option>
                                <option value="waived">معاف / رایگان</option>
                                <option value="pending_payment">پرداخت‌نشده</option>
                              </select>
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">اجاره روزانه (تومان)</span>
                              <input
                                type="number"
                                min={0}
                                value={editForm.priceDaily}
                                onChange={(e) => setEditForm({ ...editForm, priceDaily: Number(e.target.value) || 0 })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none tabular-nums"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">اجاره هفتگی (اختیاری)</span>
                              <input
                                type="number"
                                min={0}
                                value={editForm.priceWeekly}
                                onChange={(e) => setEditForm({ ...editForm, priceWeekly: e.target.value })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none tabular-nums"
                              />
                            </label>
                            <label className="block space-y-1">
                              <span className="font-semibold">ودیعه (تومان)</span>
                              <input
                                type="number"
                                min={0}
                                value={editForm.deposit}
                                onChange={(e) => setEditForm({ ...editForm, deposit: Number(e.target.value) || 0 })}
                                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none tabular-nums"
                              />
                            </label>
                          </div>
                          <label className="block space-y-1">
                            <span className="font-semibold">توضیحات آگهی</span>
                            <textarea
                              rows={3}
                              value={editForm.description}
                              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                              className="w-full p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none"
                            />
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={busyKey === `mod-lst-${item.id}`}
                              className="px-4 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>ذخیره تغییرات</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditForm(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                            >
                              انصراف
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Inline Rejection Reason Editor */}
                  {isRejecting && (
                    <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900 space-y-2.5">
                      <div className="font-bold text-rose-700 dark:text-rose-300">
                        دلیل رد یا درخواست اصلاح آگهی (در اعلان داخل سایت و اپلیکیشن برای مالک ارسال می‌شود):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_REJECTION_REASONS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setRejectReason(preset);
                              setRejectError('');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        value={rejectReason}
                        onChange={(e) => {
                          setRejectReason(e.target.value);
                          setRejectError('');
                        }}
                        placeholder="توضیح دقیق برای مالک تا آگهی را اصلاح و مجدداً ارسال کند..."
                        className="w-full p-2.5 rounded-xl bg-white dark:bg-[#111827] border border-rose-200 dark:border-rose-900 outline-none focus:border-rose-500"
                      />
                      <label className="flex items-center gap-2 text-[11px] text-rose-800 dark:text-rose-200 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={rejectEmergencySms}
                          onChange={(e) => setRejectEmergencySms(e.target.checked)}
                          className="w-3.5 h-3.5 accent-rose-600"
                        />
                        <span>ارسال پیامک اضطراری هم‌زمان (فقط برای تخلف یا موارد حساس — حالت عادی فقط اعلان درون‌برنامه‌ای است)</span>
                      </label>
                      {rejectError && <div className="text-rose-600 font-semibold">{rejectError}</div>}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `rev-lst-${item.id}`}
                          onClick={() => void handleConfirmReject(item.id)}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          ثبت رد آگهی
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectError('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {item.status !== 'active' && (
                      <button
                        type="button"
                        disabled={busyKey === `rev-lst-${item.id}`}
                        onClick={() => void onApprove(item.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>تأیید و انتشار</span>
                      </button>
                    )}

                    {item.status !== 'rejected' && !isRejecting && (
                      <button
                        type="button"
                        disabled={busyKey === `rev-lst-${item.id}`}
                        onClick={() => openRejectForm(item)}
                        className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-900 text-rose-600 dark:text-rose-400 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رد آگهی</span>
                      </button>
                    )}

                    {item.status === 'active' && (
                      <button
                        type="button"
                        disabled={busyKey === `mod-lst-${item.id}`}
                        onClick={() =>
                          void onModerate(item.id, { status: 'paused' }, 'آگهی متوقف شد.')
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-400 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>توقف</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busyKey === `mod-lst-${item.id}`}
                      onClick={() =>
                        void onModerate(
                          item.id,
                          { isPelle: !item.isPelle },
                          item.isPelle ? 'پله آگهی لغو شد.' : 'آگهی پله شد و در صدر نتایج قرار گرفت.'
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                        item.isPelle
                          ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-500" />
                      <span>{item.isPelle ? 'لغو پله' : 'پله کردن'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey === `mod-lst-${item.id}`}
                      onClick={() =>
                        void onModerate(
                          item.id,
                          { isUrgent: !item.isUrgent },
                          item.isUrgent ? 'نشان فوری برداشته شد.' : 'آگهی فوری شد.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Flame className="w-3.5 h-3.5 text-rose-500" />
                      <span>{item.isUrgent ? 'لغو فوری' : 'فوری کردن'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey === `mod-lst-${item.id}`}
                      onClick={() =>
                        void onModerate(
                          item.id,
                          { extendDays: 30, status: 'active' },
                          'اعتبار آگهی ۳۰ روز تمدید و فعال شد.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>تمدید ۳۰ روز</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>ویرایش کامل</span>
                    </button>

                    {onOpenListing && (
                      <button
                        type="button"
                        onClick={() => onOpenListing(item.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>صفحه آگهی</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {isExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>بستن جزئیات</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>جزئیات کامل آگهی</span>
                        </>
                      )}
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="inline-flex items-center gap-1.5 mr-auto">
                        <button
                          type="button"
                          disabled={busyKey === `del-lst-${item.id}`}
                          onClick={async () => {
                            await onDelete(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          تأیید حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                        >
                          انصراف
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(item.id);
                          setRejectingId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 mr-auto cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SAFETY REPORTS / SUPPORT TICKETS / SITE & APP FEEDBACK SECTION */}
      <div
        id="admin-reports-section"
        ref={reportsRef}
        className="space-y-3 pt-4 border-t border-[#E2E8F0] dark:border-[#1E293B] scroll-mt-24"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>گزارش‌های تخلف، پشتیبانی و انتقادات ({toPersianDigits(reports.length)})</span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {[
              { id: 'all' as const, label: 'همه', count: reportCounts.all },
              { id: 'abuse' as const, label: 'تخلف و اختلاف', count: reportCounts.abuse },
              { id: 'support' as const, label: 'پشتیبانی', count: reportCounts.support },
              { id: 'feedback' as const, label: 'انتقادات و پیشنهادات', count: reportCounts.feedback },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportCategory(tab.id)}
                className={`px-3 py-1.5 rounded-xl border font-semibold transition-colors cursor-pointer ${
                  reportCategory === tab.id
                    ? 'bg-[#0F766E] text-white border-[#0F766E] dark:bg-[#14B8A6] dark:border-[#14B8A6]'
                    : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
                }`}
              >
                {tab.label} ({toPersianDigits(tab.count)})
              </button>
            ))}
          </div>
        </div>
        {filteredReports.length === 0 ? (
          <p className="text-xs text-slate-500">موردی در این دسته ثبت نشده است.</p>
        ) : (
          filteredReports.map((rep) => {
            const kind = classifyReport(rep);
            const badgeClass =
              kind === 'feedback'
                ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                : kind === 'support'
                ? 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800'
                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800';
            const badgeText =
              kind === 'feedback'
                ? 'بازخورد سایت/اپ'
                : kind === 'support'
                ? 'پشتیبانی'
                : REPORT_TYPE_LABEL[rep.reportType] || rep.reportType;
            return (
              <div
                key={rep.id}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-bold flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeClass}`}>
                      {badgeText}
                    </span>
                    {rep.targetRef && <span>{rep.targetRef}</span>}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{rep.description}</p>
                  <div className="text-slate-400">
                    گزارش‌دهنده: {rep.reporterName} · {rep.createdAt}
                  </div>
                </div>
                <select
                  value={rep.status}
                  disabled={busyKey === `rep-${rep.id}`}
                  onChange={(e) =>
                    void onReportStatus(
                      rep.id,
                    e.target.value as 'open' | 'reviewing' | 'resolved'
                  )
                }
                className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none shrink-0"
              >
                <option value="open">باز</option>
                <option value="reviewing">در حال بررسی</option>
                <option value="resolved">حل‌شده</option>
              </select>
            </div>
            );
          })
        )}
      </div>
    </div>
  );
};
