import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { PaymentOrder } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { getJalaliParts, JALALI_MONTH_NAMES } from '../../utils/jalali';

interface AdminRevenuePanelProps {
  orders: PaymentOrder[];
  onOpenOrdersTab: (filter: 'all' | 'pending' | 'paid' | 'waived' | 'rejected') => void;
}

const ORDER_TYPE_LABEL: Record<PaymentOrder['orderType'], string> = {
  listing_fee: 'ثبت آگهی',
  ladder: 'نردبان',
  pelle: 'پله آگهی',
  urgent: 'نشان فوری',
  renew: 'تمدید آگهی',
  package_pro: 'بسته حرفه‌ای',
  package_agency: 'بسته املاک',
  rental_commission: 'کارمزد اجاره',
  wallet_topup: 'شارژ کیف پول',
};

const ORDER_STATUS_LABEL: Record<PaymentOrder['status'], string> = {
  pending: 'در انتظار پرداخت',
  awaiting_review: 'در حال بررسی فیش',
  paid: 'پرداخت‌شده',
  rejected: 'ردشده',
  waived: 'معاف / رایگان',
};

const ORDER_STATUS_CLS: Record<PaymentOrder['status'], string> = {
  pending: 'text-sky-700 dark:text-sky-400',
  awaiting_review: 'text-amber-700 dark:text-amber-400',
  paid: 'text-emerald-700 dark:text-emerald-400',
  rejected: 'text-rose-700 dark:text-rose-400',
  waived: 'text-slate-500 dark:text-slate-400',
};

function getOrderJalali(order: PaymentOrder): { jy: number; jm: number; jd: number } | null {
  const raw =
    order.status === 'paid' && order.paidAtIso
      ? order.paidAtIso
      : order.createdAtIso ?? order.paidAtIso;
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  const parts = getJalaliParts(parsed);
  return { jy: parts.jy, jm: parts.jm, jd: parts.jd };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const AdminRevenuePanel: React.FC<AdminRevenuePanelProps> = ({
  orders,
  onOpenOrdersTab,
}) => {
  const todayJalali = useMemo(() => getJalaliParts(new Date()), []);
  const [selectedYear, setSelectedYear] = useState<number>(todayJalali.jy);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null); // 1..12 or null = whole year
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'waived' | 'rejected'>('all');
  const [query, setQuery] = useState('');

  const availableYears = useMemo(() => {
    const years = new Set<number>([todayJalali.jy]);
    for (const o of orders) {
      const jp = getOrderJalali(o);
      if (jp) years.add(jp.jy);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [orders, todayJalali.jy]);

  const enrichedOrders = useMemo(
    () =>
      orders.map((order) => ({
        order,
        jalali: getOrderJalali(order),
      })),
    [orders]
  );

  const yearEntries = useMemo(
    () => enrichedOrders.filter((entry) => entry.jalali?.jy === selectedYear),
    [enrichedOrders, selectedYear]
  );

  const monthlyStats = useMemo(() => {
    const rows = Array.from({ length: 12 }, (_, idx) => ({
      month: idx + 1,
      name: JALALI_MONTH_NAMES[idx],
      paidRevenue: 0,
      pendingRevenue: 0,
      discountTotal: 0,
      paidCount: 0,
      pendingCount: 0,
      waivedCount: 0,
    }));
    for (const { order, jalali } of yearEntries) {
      if (!jalali) continue;
      const bucket = rows[jalali.jm - 1];
      if (!bucket) continue;
      if (order.status === 'paid') {
        bucket.paidRevenue += Number(order.amount) || 0;
        bucket.discountTotal += Number(order.discountAmount) || 0;
        bucket.paidCount += 1;
      } else if (order.status === 'pending' || order.status === 'awaiting_review') {
        bucket.pendingRevenue += Number(order.amount) || 0;
        bucket.pendingCount += 1;
      } else if (order.status === 'waived') {
        bucket.waivedCount += 1;
      }
    }
    return rows;
  }, [yearEntries]);

  const maxBarValue = useMemo(() => {
    let max = 0;
    for (const m of monthlyStats) {
      max = Math.max(max, m.paidRevenue, m.pendingRevenue);
    }
    return max;
  }, [monthlyStats]);

  const activeScopeEntries = useMemo(
    () =>
      selectedMonth === null
        ? yearEntries
        : yearEntries.filter((e) => e.jalali?.jm === selectedMonth),
    [yearEntries, selectedMonth]
  );

  const summary = useMemo(() => {
    let yearPaid = 0;
    let yearPending = 0;
    let yearDiscount = 0;
    let yearPaidCount = 0;
    let yearWaivedCount = 0;

    for (const { order } of yearEntries) {
      if (order.status === 'paid') {
        yearPaid += Number(order.amount) || 0;
        yearDiscount += Number(order.discountAmount) || 0;
        yearPaidCount += 1;
      } else if (order.status === 'pending' || order.status === 'awaiting_review') {
        yearPending += Number(order.amount) || 0;
      } else if (order.status === 'waived') {
        yearWaivedCount += 1;
      }
    }

    const focusMonth = selectedMonth ?? (selectedYear === todayJalali.jy ? todayJalali.jm : 1);
    const focusMonthRow = monthlyStats[focusMonth - 1];

    return {
      yearPaid,
      yearPending,
      yearDiscount,
      yearPaidCount,
      yearWaivedCount,
      avgOrderValue: yearPaidCount > 0 ? Math.round(yearPaid / yearPaidCount) : 0,
      focusMonthName: JALALI_MONTH_NAMES[focusMonth - 1],
      focusMonthPaid: focusMonthRow?.paidRevenue ?? 0,
      focusMonthCount: focusMonthRow?.paidCount ?? 0,
    };
  }, [yearEntries, monthlyStats, selectedMonth, selectedYear, todayJalali.jm, todayJalali.jy]);

  const serviceBreakdown = useMemo(() => {
    const map = new Map<
      PaymentOrder['orderType'],
      { type: PaymentOrder['orderType']; paid: number; count: number; pending: number }
    >();
    let totalPaid = 0;
    for (const { order } of activeScopeEntries) {
      const existing = map.get(order.orderType) ?? {
        type: order.orderType,
        paid: 0,
        count: 0,
        pending: 0,
      };
      if (order.status === 'paid') {
        existing.paid += Number(order.amount) || 0;
        existing.count += 1;
        totalPaid += Number(order.amount) || 0;
      } else if (order.status === 'pending' || order.status === 'awaiting_review') {
        existing.pending += Number(order.amount) || 0;
      }
      map.set(order.orderType, existing);
    }
    return {
      totalPaid,
      items: Array.from(map.values()).sort((a, b) => b.paid - a.paid || b.pending - a.pending),
    };
  }, [activeScopeEntries]);

  const filteredLedger = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeScopeEntries.filter(({ order }) => {
      if (statusFilter === 'paid' && order.status !== 'paid') return false;
      if (
        statusFilter === 'pending' &&
        order.status !== 'pending' &&
        order.status !== 'awaiting_review'
      ) {
        return false;
      }
      if (statusFilter === 'waived' && order.status !== 'waived') return false;
      if (statusFilter === 'rejected' && order.status !== 'rejected') return false;
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        (order.userName ?? '').toLowerCase().includes(q) ||
        (order.listingTitle ?? '').toLowerCase().includes(q) ||
        (order.trackingRef ?? '').toLowerCase().includes(q) ||
        (order.couponCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [activeScopeEntries, statusFilter, query]);

  const handleExportCsv = () => {
    const header = [
      'کد سفارش',
      'نوع خدمت',
      'عنوان آگهی',
      'کاربر',
      'شماره تماس',
      'مبلغ (تومان)',
      'تخفیف (تومان)',
      'کد تخفیف',
      'وضعیت',
      'کد پیگیری',
      'تاریخ ثبت',
      'تاریخ پرداخت',
    ];
    const rows = filteredLedger.map(({ order }) => [
      order.orderCode,
      ORDER_TYPE_LABEL[order.orderType],
      order.listingTitle ?? '',
      order.userName ?? '',
      order.userPhone ?? '',
      order.amount,
      order.discountAmount ?? 0,
      order.couponCode ?? '',
      ORDER_STATUS_LABEL[order.status] ?? order.status,
      order.trackingRef ?? '',
      order.createdAt,
      order.paidAt ?? '',
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      selectedMonth === null
        ? `FY-${selectedYear}`
        : `FY-${selectedYear}-M${String(selectedMonth).padStart(2, '0')}`;
    link.download = `ejareh-revenue-${suffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const scopeLabel =
    selectedMonth === null
      ? `سال مالی ${toPersianDigits(selectedYear)}`
      : `${JALALI_MONTH_NAMES[selectedMonth - 1]} ${toPersianDigits(selectedYear)}`;

  return (
    <div className="space-y-6 text-xs">
      {/* Header & Fiscal Year Controls */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>گزارش درآمد ماهانه و سال مالی</span>
          </h3>
          <p className="text-slate-500 dark:text-slate-400">
            محاسبه بر مبنای تقویم شمسی (فروردین تا اسفند) · دوره فعال: <strong>{scopeLabel}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-slate-900 p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setSelectedYear((y) => y - 1);
                setSelectedMonth(null);
              }}
              aria-label="سال مالی قبل"
              className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(Number(e.target.value));
                setSelectedMonth(null);
              }}
              aria-label="انتخاب سال مالی"
              className="h-8 px-2.5 bg-transparent font-bold text-xs outline-none cursor-pointer tabular-nums"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  سال مالی {toPersianDigits(y)}
                </option>
              ))}
              {!availableYears.includes(selectedYear) && (
                <option value={selectedYear}>سال مالی {toPersianDigits(selectedYear)}</option>
              )}
            </select>
            <button
              type="button"
              onClick={() => {
                setSelectedYear((y) => y + 1);
                setSelectedMonth(null);
              }}
              aria-label="سال مالی بعد"
              className="w-8 h-8 rounded-lg hover:bg-white dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLedger.length === 0}
            className="h-10 px-3.5 rounded-xl border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] font-bold inline-flex items-center gap-1.5 hover:bg-teal-50 dark:hover:bg-teal-950/30 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            <span>خروجی Excel / CSV</span>
          </button>
        </div>
      </div>

      {/* Fiscal Year Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-1.5">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>درآمد تأییدشده سال مالی {toPersianDigits(selectedYear)}</span>
          </div>
          <div className="text-lg font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
            {formatToman(summary.yearPaid)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {toPersianDigits(summary.yearPaidCount)} تراکنش موفق · میانگین {formatToman(summary.avgOrderValue)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-1.5">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            <span>درآمد {summary.focusMonthName} {toPersianDigits(selectedYear)}</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatToman(summary.focusMonthPaid)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {toPersianDigits(summary.focusMonthCount)} سفارش پرداخت‌شده
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenOrdersTab('pending')}
          className="text-right rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-amber-400 bg-white dark:bg-[#111827] p-4 space-y-1.5 transition-colors cursor-pointer"
        >
          <div className="text-[11px] text-slate-500">در انتظار وصول / بررسی فیش</div>
          <div className="text-lg font-extrabold text-amber-600 tabular-nums">
            {formatToman(summary.yearPending)}
          </div>
          <div className="text-[11px] text-slate-400">مشاهده و تأیید سفارش‌های منتظر</div>
        </button>

        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-1.5">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            <span>تخفیف‌های اعمال‌شده و معافیت</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatToman(summary.yearDiscount)}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {toPersianDigits(summary.yearWaivedCount)} سفارش معاف / رایگان
          </div>
        </div>
      </div>

      {/* 12-Month Solar Hijri Chart & Service Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm">نمودار کارکرد ۱۲ ماهه سال {toPersianDigits(selectedYear)}</h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                روی هر ماه کلیک کنید تا تفکیک خدمات و ریز تراکنش‌های همان ماه نمایش داده شود.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F766E] dark:bg-[#14B8A6]" />
                پرداخت‌شده
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                در انتظار وصول
              </span>
              {selectedMonth !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(null)}
                  className="text-[#0F766E] dark:text-[#2DD4BF] font-bold hover:underline cursor-pointer"
                >
                  نمایش کل سال
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto no-scrollbar pb-1">
            <div className="min-w-[540px] grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-52 pt-6 border-b border-slate-100 dark:border-slate-800">
              {monthlyStats.map((m) => {
                const isSelected = selectedMonth === m.month;
                const isCurrent = selectedYear === todayJalali.jy && m.month === todayJalali.jm;
                const paidPct =
                  maxBarValue > 0 ? Math.max(m.paidRevenue > 0 ? 8 : 0, Math.round((m.paidRevenue / maxBarValue) * 100)) : 0;
                const pendingPct =
                  maxBarValue > 0
                    ? Math.max(m.pendingRevenue > 0 ? 8 : 0, Math.round((m.pendingRevenue / maxBarValue) * 100))
                    : 0;
                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => setSelectedMonth((prev) => (prev === m.month ? null : m.month))}
                    title={`${m.name}: پرداخت‌شده ${formatToman(m.paidRevenue)} | در انتظار ${formatToman(m.pendingRevenue)}`}
                    className={`group flex flex-col items-center justify-end h-full rounded-t-xl px-1 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 dark:bg-teal-950/35'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/70'
                    }`}
                  >
                    <div className="text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF] mb-1 tabular-nums min-h-[14px]">
                      {m.paidRevenue > 0 ? toPersianDigits(Math.round(m.paidRevenue / 1000)) + 'هـ' : ''}
                    </div>
                    <div className="w-full flex-1 flex items-end justify-center gap-0.5 sm:gap-1 pb-2">
                      <div
                        className={`w-2.5 sm:w-3.5 rounded-t-md transition-all ${
                          m.paidRevenue > 0
                            ? 'bg-[#0F766E] dark:bg-[#14B8A6]'
                            : 'bg-slate-100 dark:bg-slate-800 h-1'
                        }`}
                        style={{ height: m.paidRevenue > 0 ? `${paidPct}%` : '4px' }}
                      />
                      {m.pendingRevenue > 0 && (
                        <div
                          className="w-2 sm:w-2.5 rounded-t-md bg-amber-400 transition-all"
                          style={{ height: `${pendingPct}%` }}
                        />
                      )}
                    </div>
                    <span
                      className={`text-[10px] sm:text-[11px] pb-1.5 whitespace-nowrap ${
                        isSelected || isCurrent
                          ? 'font-extrabold text-[#0F766E] dark:text-[#2DD4BF]'
                          : 'font-medium text-slate-500'
                      }`}
                    >
                      {m.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="text-[10px] text-slate-400">
            واحد اعداد بالای ستون‌ها: هزار تومان (برای مشاهده مبلغ دقیق هر ماه، روی آن کلیک کنید یا نشانگر را نگه دارید).
          </div>
        </div>

        {/* Service Breakdown */}
        <div className="lg:col-span-4 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="space-y-0.5">
            <h4 className="font-bold text-sm">تفکیک درآمد به ازای خدمت</h4>
            <p className="text-[11px] text-slate-500">{scopeLabel}</p>
          </div>
          {serviceBreakdown.items.length === 0 ? (
            <div className="py-10 text-center text-slate-400">
              در این بازه تراکنشی ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-3">
              {serviceBreakdown.items.map((item) => {
                const share =
                  serviceBreakdown.totalPaid > 0
                    ? Math.round((item.paid / serviceBreakdown.totalPaid) * 100)
                    : 0;
                return (
                  <div key={item.type} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        {ORDER_TYPE_LABEL[item.type]}
                        <span className="font-normal text-slate-400 mr-1.5 tabular-nums">
                          ({toPersianDigits(item.count)})
                        </span>
                      </span>
                      <span className="font-extrabold tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                        {formatToman(item.paid)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0F766E] dark:bg-[#14B8A6] transition-all"
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                      <span>سهم از درآمد: {toPersianDigits(share)}٪</span>
                      {item.pending > 0 && <span>در انتظار: {formatToman(item.pending)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Ledger Table */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="font-bold text-sm">
              دفتر کل تراکنش‌های {scopeLabel} ({toPersianDigits(filteredLedger.length)})
            </h4>
            <p className="text-[11px] text-slate-500">
              شامل پرداخت‌های تأییدشده، در انتظار وصول، معاف و ردشده
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجوی کد، کاربر، آگهی..."
                className="h-9 pr-8 pl-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {(
                [
                  ['all', 'همه'],
                  ['paid', 'پرداخت‌شده'],
                  ['pending', 'در انتظار'],
                  ['waived', 'معاف'],
                  ['rejected', 'ردشده'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStatusFilter(id)}
                  className={`h-9 px-3 rounded-lg border font-semibold whitespace-nowrap cursor-pointer ${
                    statusFilter === id
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            تراکنشی در {scopeLabel} با فیلتر فعلی ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">کد سفارش</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">خدمت / آگهی</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">کاربر</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">تاریخ</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">تخفیف</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">مبلغ</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLedger.map(({ order }) => (
                  <tr key={order.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4 tabular-nums font-semibold whitespace-nowrap" dir="ltr">
                      {order.orderCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800 dark:text-slate-100">
                        {ORDER_TYPE_LABEL[order.orderType]}
                      </div>
                      {order.listingTitle && (
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                          {order.listingTitle}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div>{order.userName || 'کاربر'}</div>
                      {order.userPhone && (
                        <div className="text-[11px] text-slate-400 tabular-nums" dir="ltr">
                          {order.userPhone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums text-slate-500">
                      {order.paidAt || order.createdAt}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums text-emerald-700 dark:text-emerald-400">
                      {(order.discountAmount ?? 0) > 0
                        ? formatToman(order.discountAmount ?? 0)
                        : '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap tabular-nums font-extrabold">
                      {formatToman(order.amount)}
                    </td>
                    <td className={`py-3 px-4 whitespace-nowrap font-bold ${ORDER_STATUS_CLS[order.status]}`}>
                      {ORDER_STATUS_LABEL[order.status] ?? order.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
