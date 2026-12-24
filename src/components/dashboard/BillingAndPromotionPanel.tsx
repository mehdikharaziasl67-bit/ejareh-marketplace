import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Flame,
  Layers,
  PackageCheck,
  RefreshCw,
  Tag,
} from 'lucide-react';
import {
  apiCreateOrder,
  apiFetchActivePromos,
  apiFetchMyBilling,
  apiInitiateGatewayPayment,
  apiSubmitOrderTracking,
  apiValidateCoupon,
  type UserBillingPayload,
} from '../../lib/api';
import type { DiscountCodeItem, MonetizationSettings, PaymentOrder } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';

interface BillingAndPromotionPanelProps {
  settings: MonetizationSettings | null;
  authUser: { id?: string; fullName: string } | null;
  onShowToast: (msg: string) => void;
  onChanged?: () => Promise<void> | void;
}

const ORDER_TYPE_LABEL: Record<PaymentOrder['orderType'], string> = {
  listing_fee: 'هزینه ثبت آگهی',
  ladder: 'نردبان آگهی',
  pelle: 'پله آگهی (ثابت در بالا)',
  urgent: 'نشان فوری (۷ روزه)',
  renew: 'تمدید اعتبار آگهی',
  package_pro: 'بسته حرفه‌ای (۱۰ آگهی)',
  package_agency: 'بسته املاک و فروشگاه (۳۵ آگهی)',
};

const ORDER_STATUS_LABEL: Record<PaymentOrder['status'], { text: string; cls: string }> = {
  pending: { text: 'در انتظار پرداخت', cls: 'text-amber-700 dark:text-amber-400' },
  awaiting_review: { text: 'در حال بررسی مدیر', cls: 'text-sky-700 dark:text-sky-400' },
  paid: { text: 'تأیید و پرداخت شده', cls: 'text-emerald-700 dark:text-emerald-400' },
  waived: { text: 'اعمال‌شده (رایگان/اعتبار)', cls: 'text-[#0F766E] dark:text-[#2DD4BF]' },
  rejected: { text: 'رد شده', cls: 'text-rose-700 dark:text-rose-400' },
};

const PLAN_LABEL: Record<string, string> = {
  free: 'عادی (رایگان)',
  pro: 'حرفه‌ای (۱۰ آگهی)',
  agency: 'املاک و فروشگاه (۳۵ آگهی)',
};

export const BillingAndPromotionPanel: React.FC<BillingAndPromotionPanelProps> = ({
  settings,
  authUser,
  onShowToast,
  onChanged,
}) => {
  const [billing, setBilling] = useState<UserBillingPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [promos, setPromos] = useState<DiscountCodeItem[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [couponStatus, setCouponStatus] = useState<{
    valid: boolean;
    code: string;
    title: string;
    discountAmount: number;
    finalAmount: number;
  } | null>(null);
  const [couponError, setCouponError] = useState('');

  const loadBilling = useCallback(async () => {
    if (!authUser) return;
    setLoading(true);
    setError('');
    try {
      const [data, activePromos] = await Promise.all([
        apiFetchMyBilling(),
        apiFetchActivePromos().catch(() => []),
      ]);
      setBilling(data);
      setPromos(activePromos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت اطلاعات مالی ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handleCheckCoupon = async (overrideCode?: string, previewType: PaymentOrder['orderType'] = 'pelle') => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
    if (overrideCode) setCouponInput(code);
    if (code.length < 3) {
      setCouponError('کد تخفیف معتبر (حداقل ۳ کاراکتر) وارد کنید.');
      setCouponStatus(null);
      return;
    }
    setBusyKey('check-coupon');
    setCouponError('');
    try {
      const res = await apiValidateCoupon(code, previewType);
      setCouponStatus(res);
      onShowToast(`کد تخفیف ${res.code} فعال است و روی سفارش بعدی شما اعمال می‌شود.`);
    } catch (err) {
      setCouponStatus(null);
      setCouponError(err instanceof Error ? err.message : 'کد تخفیف معتبر نیست.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleOrder = async (
    orderType: PaymentOrder['orderType'],
    listingId?: string,
    key?: string
  ) => {
    setBusyKey(key || orderType);
    setError('');
    try {
      const codeToSend = couponInput.trim() || undefined;
      const res = await apiCreateOrder({ orderType, listingId, couponCode: codeToSend });
      if (codeToSend) {
        setCouponInput('');
        setCouponStatus(null);
      }
      await loadBilling();
      await onChanged?.();
      if (res.autoApplied) {
        onShowToast(
          orderType === 'pelle'
            ? 'پله آگهی فعال شد و آگهی در صدر نتایج قرار گرفت.'
            : orderType === 'ladder'
            ? 'نردبان انجام شد و آگهی به بالای لیست رفت.'
            : 'سفارش با موفقیت اعمال شد.'
        );
      } else {
        onShowToast('فاکتور صادر شد. کد پیگیری کارت‌به‌کارت را در جدول پایین ثبت کنید.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت سفارش ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSubmitTracking = async (orderId: string) => {
    const ref = (trackingInputs[orderId] || '').trim();
    if (ref.length < 4) {
      setError('لطفاً کد پیگیری یا ۴ رقم آخر کارت واریزی را وارد کنید (حداقل ۴ کاراکتر).');
      return;
    }
    setBusyKey(`track-${orderId}`);
    setError('');
    try {
      await apiSubmitOrderTracking(orderId, ref);
      setTrackingInputs((prev) => ({ ...prev, [orderId]: '' }));
      await loadBilling();
      onShowToast('کد پیگیری ثبت شد و برای تأیید به مدیر سایت ارسال گردید.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت کد پیگیری ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const activeOnlineGateway =
    settings?.gatewayMode === 'zarinpal' && settings.configuredGateways?.zarinpal
      ? 'zarinpal'
      : settings?.gatewayMode === 'zibal' && settings.configuredGateways?.zibal
      ? 'zibal'
      : null;

  const handlePayOnline = async (orderId: string) => {
    if (!activeOnlineGateway) return;
    setBusyKey(`pay-${orderId}`);
    setError('');
    try {
      const res = await apiInitiateGatewayPayment(orderId, activeOnlineGateway);
      const parsed = new URL(res.redirectUrl);
      const allowedHosts = new Set([
        'payment.zarinpal.com',
        'sandbox.zarinpal.com',
        'gateway.zibal.ir',
      ]);
      if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
        throw new Error('نشانی درگاه پرداخت معتبر نیست.');
      }
      window.location.assign(res.redirectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'اتصال به درگاه پرداخت ناموفق بود.');
      setBusyKey(null);
    }
  };

  const copyCardNumber = () => {
    if (!settings?.manualCardNumber) return;
    try {
      void navigator.clipboard?.writeText(settings.manualCardNumber);
      onShowToast('شماره کارت کپی شد.');
    } catch {
      onShowToast('کپی انجام نشد.');
    }
  };

  if (!authUser) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-sm text-slate-500">
        برای مشاهده بسته‌ها، ارتقای آگهی و سوابق مالی ابتدا وارد حساب کاربری خود شوید.
      </div>
    );
  }

  return (
    <div className="space-y-6 text-sm">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Account Plan & Credit Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-1">
          <div className="text-xs text-slate-500">بسته فعال حساب</div>
          <div className="text-base font-extrabold text-[#0F766E] dark:text-[#2DD4BF]">
            {PLAN_LABEL[billing?.monetizationPlan || 'free'] || 'عادی'}
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-1">
          <div className="text-xs text-slate-500">اعتبار ثبت آگهی باقی‌مانده</div>
          <div className="text-2xl font-extrabold tabular-nums">
            {toPersianDigits(billing?.adCreditBalance ?? 0)}{' '}
            <span className="text-xs font-medium text-slate-500">آگهی</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-1">
          <div className="text-xs text-slate-500">امتیاز خوش‌قولی اجاره‌گیرنده</div>
          <div className="text-2xl font-extrabold tabular-nums">
            {toPersianDigits((billing?.renterRating ?? 5).toFixed(1))}{' '}
            <span className="text-xs font-medium text-slate-500">
              ({toPersianDigits(billing?.renterReviewCount ?? 0)} ارزیابی)
            </span>
          </div>
        </div>
      </div>

      {/* Payment Mode Notice (Gateway-free ready) */}
      <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900/70 bg-teal-50/70 dark:bg-teal-950/30 p-5 space-y-2.5 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#0F766E] dark:text-[#2DD4BF]">
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>
            {activeOnlineGateway
              ? `روش تسویه فعال: پرداخت آنلاین امن از طریق درگاه ${activeOnlineGateway === 'zarinpal' ? 'زرین‌پال' : 'زیبال'}`
              : settings?.requirePaymentBeforePublish
              ? 'روش تسویه فعلی: کارت‌به‌کارت / تأیید دستی مدیر'
              : 'حالت راه‌اندازی اولیه: ثبت آگهی و ارتقا تا فعال‌سازی الزام پرداخت یا درگاه آنلاین در دسترس است'}
          </span>
        </div>
        {settings?.manualCardNumber ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="text-slate-700 dark:text-slate-200">
              شماره کارت: <strong dir="ltr" className="tabular-nums">{settings.manualCardNumber}</strong>
              {settings.manualAccountOwner ? ` (${settings.manualAccountOwner})` : ''}
            </span>
            <button
              type="button"
              onClick={copyCardNumber}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>کپی شماره</span>
            </button>
          </div>
        ) : (
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            هنوز درگاه پرداخت بانکی متصل نشده است. مدیر سایت می‌تواند از «پنل مدیر» شماره کارت، تعرفه‌ها و الزام پرداخت پیش از انتشار را هر زمان فعال کند.
          </p>
        )}
      </div>

      {/* Divar-Style Packages */}
      <div className="space-y-3">
        <h3 className="font-bold text-base">بسته‌های ثبت آگهی ویژه فروشگاه‌ها و املاک</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <PackageCheck className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>بسته حرفه‌ای ۱۰ آگهی</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                مناسب صاحبان تجهیزات عکاسی، ابزارآلات و خودرو که به‌طور مرتب چند آگهی هم‌زمان منتشر می‌کنند.
              </p>
              <div className="text-lg font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums pt-1">
                {formatToman(settings?.proPackagePrice ?? 290_000)}
              </div>
            </div>
            <button
              type="button"
              disabled={busyKey === 'package_pro'}
              onClick={() => void handleOrder('package_pro')}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'package_pro' ? 'در حال ثبت...' : 'سفارش بسته حرفه‌ای'}
            </button>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <Building2 className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>بسته املاک و فروشگاه ۳۵ آگهی</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                مناسب مشاورین املاک، اقامتگاه‌داران و فروشگاه‌های اجاره کالا با بیشترین صرفه اقتصادی.
              </p>
              <div className="text-lg font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums pt-1">
                {formatToman(settings?.agencyPackagePrice ?? 790_000)}
              </div>
            </div>
            <button
              type="button"
              disabled={busyKey === 'package_agency'}
              onClick={() => void handleOrder('package_agency')}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {busyKey === 'package_agency' ? 'در حال ثبت...' : 'سفارش بسته املاک'}
            </button>
          </div>
        </div>
      </div>

      {/* Incentive Plans & Discount Code Box */}
      <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300">
            <Tag className="w-4 h-4 shrink-0" />
            <span>کد تخفیف و طرح‌های تشویقی فعال</span>
          </div>
          {settings?.welcomeCreditAmount ? (
            <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              هدیه عضویت جدید: {toPersianDigits(settings.welcomeCreditAmount)} آگهی رایگان
            </span>
          ) : null}
        </div>

        {promos.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {promos.slice(0, 3).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => void handleCheckCoupon(p.code, p.appliesTo === 'all' ? 'pelle' : (p.appliesTo as PaymentOrder['orderType']))}
                className="text-right rounded-xl border border-amber-200 dark:border-amber-800 bg-white dark:bg-[#111827] p-3 hover:border-[#14B8A6] transition-colors space-y-1 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100 truncate">{p.title}</span>
                  <span dir="ltr" className="font-mono font-extrabold text-[#0F766E] dark:text-[#2DD4BF] shrink-0">
                    {p.code}
                  </span>
                </div>
                {p.description && <p className="text-[11px] text-slate-500 line-clamp-1">{p.description}</p>}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="text"
            dir="ltr"
            value={couponInput}
            onChange={(e) => {
              setCouponInput(e.target.value.toUpperCase());
              setCouponStatus(null);
              setCouponError('');
            }}
            placeholder="مثلاً SHOROO50"
            className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none font-mono uppercase focus:border-[#14B8A6]"
          />
          <button
            type="button"
            disabled={busyKey === 'check-coupon'}
            onClick={() => void handleCheckCoupon()}
            className="h-9 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            {busyKey === 'check-coupon' ? 'در حال بررسی...' : 'اعمال کد تخفیف'}
          </button>
          {couponInput && (
            <button
              type="button"
              onClick={() => {
                setCouponInput('');
                setCouponStatus(null);
                setCouponError('');
              }}
              className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
            >
              پاک کردن
            </button>
          )}
        </div>
        {couponError && <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">{couponError}</p>}
        {couponStatus && (
          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              کد <strong>{couponStatus.code}</strong> ({couponStatus.title}) آماده اعمال است — تخفیف نمونه:{' '}
              {formatToman(couponStatus.discountAmount)}
            </span>
          </p>
        )}
        <p className="text-[11px] text-slate-500">
          اگر کد تخفیف در کادر بالا باشد، هنگام کلیک روی هر بسته یا گزینه ارتقا (پله، نردبان، فوری، تمدید) به‌صورت خودکار روی سرور محاسبه و اعمال می‌شود.
        </p>
      </div>

      {/* Promote Existing Listings */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-base">ارتقای آگهی‌های شما (پله، نردبان، فوری و تمدید)</h3>
          <span className="text-[11px] text-slate-500 tabular-nums">
            پله ({toPersianDigits(settings?.pelleDays ?? 3)} روزه): {formatToman(settings?.pelleFee ?? 65_000)} · نردبان: {formatToman(settings?.ladderFee ?? 25_000)} · فوری: {formatToman(settings?.urgentFee ?? 45_000)} · تمدید: {formatToman(settings?.renewFee ?? 30_000)}
          </span>
        </div>
        {loading && !billing ? (
          <div className="p-6 text-center text-xs text-slate-500">در حال بارگذاری...</div>
        ) : !billing || billing.listingsMeta.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
            هنوز آگهی‌ای برای ارتقا ثبت نکرده‌اید.
          </div>
        ) : (
          <div className="space-y-3">
            {billing.listingsMeta.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-sm truncate">{item.title}</div>
                  <div className="flex flex-wrap items-center gap-2 text-slate-500">
                    <span>
                      وضعیت:{' '}
                      <strong
                        className={
                          item.status === 'pending_payment' || item.status === 'pending_review'
                            ? 'text-amber-600'
                            : item.status === 'rejected'
                            ? 'text-rose-600'
                            : item.status === 'active'
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                        }
                      >
                        {item.status === 'pending_payment'
                          ? 'در انتظار پرداخت هزینه ثبت'
                          : item.status === 'pending_review'
                          ? 'در انتظار تأیید مدیر'
                          : item.status === 'rejected'
                          ? 'ردشده (نیازمند اصلاح)'
                          : item.status === 'paused'
                          ? 'متوقف‌شده'
                          : item.status === 'expired'
                          ? 'منقضی شده'
                          : 'فعال'}
                      </strong>
                    </span>
                    {item.isPelle && (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">
                        · پله فعال{item.pelleUntil ? ` تا ${item.pelleUntil}` : ''}
                      </span>
                    )}
                    {item.isUrgent && (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">· نشان فوری فعال</span>
                    )}
                    {(item.ladderCount ?? 0) > 0 && (
                      <span className="tabular-nums">· {toPersianDigits(item.ladderCount ?? 0)} بار نردبان</span>
                    )}
                    {item.expiresAt && (
                      <span className="tabular-nums">· اعتبار تا {item.expiresAt}</span>
                    )}
                  </div>
                  {item.status === 'rejected' && item.rejectionReason && (
                    <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300">
                      <strong>دلیل رد:</strong> {item.rejectionReason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status === 'pending_payment' && (
                    <button
                      type="button"
                      disabled={busyKey === `listing_fee-${item.id}`}
                      onClick={() => void handleOrder('listing_fee', item.id, `listing_fee-${item.id}`)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>پرداخت و انتشار</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyKey === `pelle-${item.id}`}
                    onClick={() => void handleOrder('pelle', item.id, `pelle-${item.id}`)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 hover:border-amber-500 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>پله</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `ladder-${item.id}`}
                    onClick={() => void handleOrder('ladder', item.id, `ladder-${item.id}`)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>نردبان</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `urgent-${item.id}`}
                    onClick={() => void handleOrder('urgent', item.id, `urgent-${item.id}`)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-rose-400 font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Flame className="w-3.5 h-3.5 text-rose-500" />
                    <span>فوری</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `renew-${item.id}`}
                    onClick={() => void handleOrder('renew', item.id, `renew-${item.id}`)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>تمدید</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Invoices & Tracking Reference Ledger */}
      <div className="space-y-3">
        <h3 className="font-bold text-base">سوابق سفارش‌ها و ثبت کد پیگیری</h3>
        {!billing || billing.orders.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
            هنوز فاکتور یا سفارش پرداختی ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-3">
            {billing.orders.map((order) => {
              const st = ORDER_STATUS_LABEL[order.status] || ORDER_STATUS_LABEL.pending;
              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-bold text-sm">
                        {ORDER_TYPE_LABEL[order.orderType]}
                        {order.listingTitle ? ` — ${order.listingTitle}` : ''}
                      </div>
                      <div className="text-slate-500 tabular-nums">
                        کد سفارش: {order.orderCode} · {order.createdAt}
                        {order.couponCode ? ` · کد تخفیف: ${order.couponCode}` : ''}
                      </div>
                    </div>
                    <div className="text-left">
                      <div className="font-extrabold text-sm tabular-nums">{formatToman(order.amount)}</div>
                      {(order.discountAmount ?? 0) > 0 && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                          تخفیف: {formatToman(order.discountAmount ?? 0)}
                        </div>
                      )}
                      <div className={`font-semibold ${st.cls}`}>{st.text}</div>
                    </div>
                  </div>

                  {order.trackingRef && (
                    <div className="text-slate-500">
                      کد پیگیری ثبت‌شده: <strong dir="ltr" className="tabular-nums">{order.trackingRef}</strong>
                    </div>
                  )}
                  {order.adminNote && (
                    <div className="text-slate-600 dark:text-slate-300">
                      یادداشت مدیر: {order.adminNote}
                    </div>
                  )}

                  {(order.status === 'pending' || order.status === 'rejected') && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {activeOnlineGateway && order.amount > 0 && (
                        <button
                          type="button"
                          disabled={busyKey === `pay-${order.id}`}
                          onClick={() => void handlePayOnline(order.id)}
                          className="w-full sm:w-auto h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>
                            {busyKey === `pay-${order.id}`
                              ? 'در حال انتقال به درگاه...'
                              : `پرداخت آنلاین با ${activeOnlineGateway === 'zarinpal' ? 'زرین‌پال' : 'زیبال'}`}
                          </span>
                        </button>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={trackingInputs[order.id] ?? ''}
                          onChange={(e) =>
                            setTrackingInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="کد پیگیری یا ۴ رقم آخر کارت واریزی"
                          className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busyKey === `track-${order.id}`}
                          onClick={() => void handleSubmitTracking(order.id)}
                          className="h-9 px-4 rounded-lg border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] font-bold cursor-pointer disabled:opacity-50"
                        >
                          ارسال کد پیگیری دستی
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
