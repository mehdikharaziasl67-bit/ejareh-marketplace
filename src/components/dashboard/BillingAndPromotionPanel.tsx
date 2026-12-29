import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Flame,
  ImagePlus,
  Layers,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import {
  apiCreateOrder,
  apiCreateWalletTopup,
  apiFetchActivePromos,
  apiFetchMyBilling,
  apiInitiateGatewayPayment,
  apiPayOrderFromWallet,
  apiSubmitOrderTracking,
  apiValidateCoupon,
  type UserBillingPayload,
} from '../../lib/api';
import { WALLET_TOPUP_MAX, WALLET_TOPUP_MIN } from '../../lib/billingPolicy';
import {
  MAX_CARD_TRACKING_ATTEMPTS,
  normalizeCardLast4,
  normalizeTrackingCode,
  validateCardTransferSubmission,
  validatePayerCardLast4,
  validatePayerName,
  validateTrackingRef,
} from '../../lib/paymentVerification';
import type { DiscountCodeItem, MonetizationSettings, PaymentOrder } from '../../types/marketplace';
import { formatPersianCurrencyInput, formatToman, parsePersianNumberInput, toPersianDigits } from '../../utils/format';

interface BillingAndPromotionPanelProps {
  settings: MonetizationSettings | null;
  authUser: { id?: string; fullName: string } | null;
  onShowToast: (msg: string) => void;
  onChanged?: () => Promise<void> | void;
  focusOrderCode?: string | null;
  fallbackReason?: string | null;
  onClearFallback?: () => void;
}

interface CardTransferFormState {
  trackingRef: string;
  payerCardLast4: string;
  payerName: string;
  receiptImageUrl: string;
}

const ORDER_TYPE_LABEL: Record<PaymentOrder['orderType'], string> = {
  listing_fee: 'هزینه ثبت آگهی',
  ladder: 'نردبان آگهی',
  pelle: 'پله آگهی (ثابت در بالا)',
  urgent: 'نشان فوری (۷ روزه)',
  renew: 'تمدید اعتبار آگهی',
  package_pro: 'بسته حرفه‌ای',
  package_agency: 'بسته املاک و فروشگاه',
  rental_commission: 'کارمزد تأیید درخواست اجاره',
  wallet_topup: 'شارژ کیف پول',
};

const ORDER_STATUS_LABEL: Record<PaymentOrder['status'], { text: string; cls: string }> = {
  pending: { text: 'در انتظار پرداخت', cls: 'text-amber-700 dark:text-amber-400' },
  awaiting_review: { text: 'در حال تطبیق بانکی توسط مدیر', cls: 'text-sky-700 dark:text-sky-400' },
  paid: { text: 'تأیید و پرداخت شده', cls: 'text-emerald-700 dark:text-emerald-400' },
  waived: { text: 'اعمال‌شده (رایگان/اعتبار)', cls: 'text-[#0F766E] dark:text-[#2DD4BF]' },
  rejected: { text: 'رد شده', cls: 'text-rose-700 dark:text-rose-400' },
};

const PLAN_LABEL: Record<string, string> = {
  free: 'عادی (رایگان)',
  pro: 'حرفه‌ای',
  agency: 'املاک و فروشگاه',
};

async function compressReceiptFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('فقط فایل تصویری (JPG، PNG یا WebP) برای فیش واریزی مجاز است.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('تصویر انتخاب‌شده معتبر نیست.'));
    image.src = dataUrl;
  });

  const maxDim = 1100;
  let width = img.width;
  let height = img.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('پردازش تصویر در مرورگر ممکن نیست.');
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.78;
  let compressed = canvas.toDataURL('image/jpeg', quality);
  while (compressed.length > 480_000 && quality > 0.35) {
    quality -= 0.12;
    compressed = canvas.toDataURL('image/jpeg', quality);
  }
  if (compressed.length > 520_000) {
    throw new Error('حجم تصویر فیش حتی پس از فشرده‌سازی زیاد است؛ لطفاً اسکرین‌شات سبک‌تری انتخاب کنید.');
  }
  return compressed;
}

export const BillingAndPromotionPanel: React.FC<BillingAndPromotionPanelProps> = ({
  settings,
  authUser,
  onShowToast,
  onChanged,
  focusOrderCode,
  fallbackReason,
  onClearFallback,
}) => {
  const [billing, setBilling] = useState<UserBillingPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [cardForms, setCardForms] = useState<Record<string, CardTransferFormState>>({});
  const [expandedCardOrders, setExpandedCardOrders] = useState<Record<string, boolean>>({});
  const [localFallbackNote, setLocalFallbackNote] = useState<string | null>(null);
  const [activeFocusCode, setActiveFocusCode] = useState<string | null>(focusOrderCode ?? null);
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
  const [walletAmountInput, setWalletAmountInput] = useState('');
  const ordersSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (focusOrderCode) setActiveFocusCode(focusOrderCode);
  }, [focusOrderCode]);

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

  const getFormForOrder = (orderId: string): CardTransferFormState =>
    cardForms[orderId] ?? {
      trackingRef: '',
      payerCardLast4: '',
      payerName: authUser?.fullName && !authUser.fullName.startsWith('کاربر ') ? authUser.fullName : '',
      receiptImageUrl: '',
    };

  const updateFormField = (
    orderId: string,
    field: keyof CardTransferFormState,
    value: string
  ) => {
    setCardForms((prev) => ({
      ...prev,
      [orderId]: {
        ...getFormForOrder(orderId),
        [field]: value,
      },
    }));
  };

  const handleCheckCoupon = async (
    overrideCode?: string,
    previewType?: PaymentOrder['orderType']
  ) => {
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

  const activeOnlineGateway =
    settings?.gatewayMode === 'zarinpal' && settings.configuredGateways?.zarinpal
      ? 'zarinpal'
      : settings?.gatewayMode === 'zibal' && settings.configuredGateways?.zibal
      ? 'zibal'
      : null;

  const handleOrder = async (
    orderType: PaymentOrder['orderType'],
    listingId?: string,
    key?: string
  ) => {
    // If listing_fee invoice already exists for this listing (and no new coupon), focus it directly
    if (orderType === 'listing_fee' && listingId && !couponInput.trim() && billing) {
      const existing = billing.orders.find(
        (o) =>
          o.listingId === listingId &&
          o.orderType === 'listing_fee' &&
          (o.status === 'pending' || o.status === 'awaiting_review')
      );
      if (existing) {
        setActiveFocusCode(existing.orderCode);
        setExpandedCardOrders((prev) => ({ ...prev, [existing.id]: true }));
        ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        onShowToast(`فاکتور ${existing.orderCode} آماده پرداخت است.`);
        return;
      }
    }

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
        const isFreeQuota =
          res.order?.paymentMethod === 'free_quota' && !res.order?.couponCode;
        onShowToast(
          isFreeQuota && orderType === 'pelle'
            ? 'پله رایگان برای این آگهی فعال شد و آگهی در صدر نتایج قرار گرفت.'
            : isFreeQuota && orderType === 'ladder'
            ? 'نردبان رایگان برای این آگهی انجام شد و به بالای لیست رفت.'
            : isFreeQuota && orderType === 'urgent'
            ? 'نشان فوری رایگان برای این آگهی فعال شد.'
            : isFreeQuota && orderType === 'renew'
            ? 'آگهی شما با استفاده از سهمیه رایگان تمدید شد.'
            : orderType === 'pelle'
            ? 'پله آگهی فعال شد و آگهی در صدر نتایج قرار گرفت.'
            : orderType === 'ladder'
            ? 'نردبان انجام شد و آگهی به بالای لیست رفت.'
            : 'سفارش با موفقیت اعمال شد.'
        );
      } else {
        const newCode = res.order?.orderCode ? String(res.order.orderCode) : null;
        if (newCode) setActiveFocusCode(newCode);
        if (res.order?.id) {
          setExpandedCardOrders((prev) => ({ ...prev, [String(res.order.id)]: true }));
        }
        onShowToast('فاکتور صادر شد. از بخش پرداخت آنلاین یا کارت‌به‌کارت تسویه کنید.');
        ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت سفارش ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReceiptFileChange = async (
    orderId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const compressed = await compressReceiptFile(file);
      updateFormField(orderId, 'receiptImageUrl', compressed);
      onShowToast('تصویر فیش واریزی بارگذاری و آماده ارسال شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در خواندن تصویر فیش واریزی.');
    }
  };

  const handleSubmitTracking = async (orderId: string) => {
    const form = getFormForOrder(orderId);
    const check = validateCardTransferSubmission({
      trackingRef: form.trackingRef,
      payerCardLast4: form.payerCardLast4,
      payerName: form.payerName,
      receiptImageUrl: form.receiptImageUrl || null,
    });
    if ('error' in check) {
      setError(check.error);
      return;
    }

    setBusyKey(`track-${orderId}`);
    setError('');
    try {
      await apiSubmitOrderTracking(orderId, {
        trackingRef: check.trackingRef,
        payerCardLast4: check.payerCardLast4,
        payerName: check.payerName,
        receiptImageUrl: check.receiptImageUrl,
      });
      setCardForms((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      setLocalFallbackNote(null);
      onClearFallback?.();
      await loadBilling();
      onShowToast('مشخصات واریز ثبت شد. پس از تطبیق بانکی توسط مدیر، آگهی/سفارش شما فعال می‌شود.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت مشخصات واریز ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePayOnline = async (order: PaymentOrder) => {
    if (!activeOnlineGateway) {
      setLocalFallbackNote(
        'درگاه پرداخت آنلاین در حال حاضر فعال نیست؛ لطفاً هزینه را به‌صورت کارت‌به‌کارت واریز کرده و مشخصات رسید را ثبت کنید.'
      );
      setActiveFocusCode(order.orderCode);
      setExpandedCardOrders((prev) => ({ ...prev, [order.id]: true }));
      return;
    }
    setBusyKey(`pay-${order.id}`);
    setError('');
    try {
      const res = await apiInitiateGatewayPayment(order.id, activeOnlineGateway);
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
      const msg = err instanceof Error ? err.message : 'اتصال به درگاه پرداخت ناموفق بود.';
      setLocalFallbackNote(
        `اتصال به درگاه آنلاین با مشکل مواجه شد (${msg}). برای جلوگیری از معطلی، می‌توانید پرداخت سفارش ${order.orderCode} را به‌صورت کارت‌به‌کارت در بخش زیر انجام دهید.`
      );
      setActiveFocusCode(order.orderCode);
      setExpandedCardOrders((prev) => ({ ...prev, [order.id]: true }));
      setBusyKey(null);
    }
  };

  const walletBalance = billing?.walletBalance ?? 0;

  const handleWalletTopup = async () => {
    const amount = Math.trunc(Number(parsePersianNumberInput(walletAmountInput)) || 0);
    if (!Number.isFinite(amount) || amount < WALLET_TOPUP_MIN || amount > WALLET_TOPUP_MAX) {
      setError(
        `مبلغ شارژ کیف پول باید حداقل ${formatToman(WALLET_TOPUP_MIN)} و حداکثر ${formatToman(WALLET_TOPUP_MAX)} باشد.`
      );
      return;
    }
    setBusyKey('wallet-topup');
    setError('');
    try {
      const res = await apiCreateWalletTopup(amount);
      setWalletAmountInput('');
      await loadBilling();
      const order = res.order as unknown as PaymentOrder;
      // Online-first: when a gateway is active, send the user straight to
      // it. handlePayOnline automatically falls back to the card-to-card
      // receipt form (banner + expanded form) if the gateway cannot be
      // reached. With no active gateway, focus the invoice so the user
      // pays card-to-card (the receipt form is auto-shown in that case).
      setActiveFocusCode(order.orderCode);
      setExpandedCardOrders((prev) => ({ ...prev, [String(order.id)]: true }));
      if (activeOnlineGateway) {
        await handlePayOnline(order);
        return;
      }
      onShowToast('سفارش شارژ کیف پول صادر شد. درگاه آنلاین فعال نیست؛ لطفاً با کارت‌به‌کارت واریز کرده و رسید را ثبت کنید.');
      ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'شارژ کیف پول ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handlePayFromWallet = async (order: PaymentOrder) => {
    setBusyKey(`walletpay-${order.id}`);
    setError('');
    try {
      await apiPayOrderFromWallet(order.id);
      await loadBilling();
      await onChanged?.();
      onShowToast('پرداخت از موجودی کیف پول انجام شد و سفارش شما فعال شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'پرداخت از کیف پول ناموفق بود.');
    } finally {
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

  const effectiveFallbackBanner = localFallbackNote || fallbackReason || null;
  const hasActionableOrders = Boolean(
    billing?.orders.some((o) => o.status === 'pending' || o.status === 'rejected' || o.status === 'awaiting_review')
  );
  const sortedOrders = [...(billing?.orders ?? [])].sort((a, b) => {
    if (activeFocusCode) {
      if (a.orderCode === activeFocusCode) return -1;
      if (b.orderCode === activeFocusCode) return 1;
    }
    const prio = (s: PaymentOrder['status']) =>
      s === 'pending' ? 0 : s === 'rejected' ? 1 : s === 'awaiting_review' ? 2 : 3;
    return prio(a.status) - prio(b.status);
  });

  const renderOrdersSection = () => (
    <div ref={ordersSectionRef} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-base">فاکتورها، پرداخت آنلاین و ثبت رسید کارت‌به‌کارت</h3>
        {hasActionableOrders && (
          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            فاکتورهای در انتظار تسویه در بالای لیست نمایش داده شده‌اند
          </span>
        )}
      </div>
      {!billing || sortedOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 text-center text-xs text-slate-500">
          هنوز فاکتور یا سفارش پرداختی ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {sortedOrders.map((order) => {
            const st = ORDER_STATUS_LABEL[order.status] || ORDER_STATUS_LABEL.pending;
            const isFocused = Boolean(activeFocusCode && order.orderCode === activeFocusCode);
            const isPayable = order.status === 'pending' || order.status === 'rejected';
            const attemptsUsed = order.trackingAttempts ?? 0;
            const attemptsLeft = Math.max(0, MAX_CARD_TRACKING_ATTEMPTS - attemptsUsed);
            const showCardForm =
              isPayable &&
              (!activeOnlineGateway ||
                isFocused ||
                Boolean(effectiveFallbackBanner) ||
                Boolean(expandedCardOrders[order.id]) ||
                order.status === 'rejected');
            const form = getFormForOrder(order.id);

            return (
              <div
                key={order.id}
                className={`rounded-2xl border bg-white dark:bg-[#111827] p-4 space-y-3 text-xs transition-all ${
                  isFocused
                    ? 'border-[#0F766E] dark:border-[#2DD4BF] ring-2 ring-[#14B8A6]/25'
                    : 'border-[#E2E8F0] dark:border-[#1E293B]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                      <span>
                        {ORDER_TYPE_LABEL[order.orderType]}
                        {order.listingTitle ? ` — ${order.listingTitle}` : ''}
                      </span>
                      {isFocused && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] border border-teal-200 dark:border-teal-800">
                          فاکتور فعلی
                        </span>
                      )}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      کد سفارش: <strong dir="ltr">{order.orderCode}</strong> · {order.createdAt}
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
                    {order.paymentMethod === 'wallet' && (
                      <div className="text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF]">پرداخت از کیف پول</div>
                    )}
                  </div>
                </div>

                {order.trackingRef && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 rounded-xl px-3 py-2">
                    <span>
                      کد پیگیری: <strong dir="ltr" className="tabular-nums">{order.trackingRef}</strong>
                    </span>
                    {order.payerCardLast4 && (
                      <span>
                        کارت مبدأ: <strong dir="ltr" className="tabular-nums">****{order.payerCardLast4}</strong>
                      </span>
                    )}
                    {order.payerName && <span>واریزکننده: <strong>{order.payerName}</strong></span>}
                    {order.receiptImageUrl && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        فیش تصویری ضمیمه شده ✓
                      </span>
                    )}
                  </div>
                )}

                {order.adminNote && (
                  <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 text-slate-700 dark:text-slate-200">
                    <strong>یادداشت مدیر:</strong> {order.adminNote}
                  </div>
                )}

                {isPayable && (
                  <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      {order.orderType !== 'wallet_topup' && (
                        <button
                          type="button"
                          disabled={busyKey === `walletpay-${order.id}` || walletBalance < order.amount}
                          onClick={() => void handlePayFromWallet(order)}
                          title={
                            walletBalance < order.amount
                              ? 'موجودی کیف پول برای این پرداخت کافی نیست؛ ابتدا کیف پول را شارژ کنید.'
                              : undefined
                          }
                          className="h-9 px-4 rounded-lg border border-[#0F766E] dark:border-[#2DD4BF] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#2DD4BF] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Wallet className="w-4 h-4" />
                          <span>
                            {busyKey === `walletpay-${order.id}` ? 'در حال پرداخت از کیف پول...' : 'پرداخت از کیف پول'}
                          </span>
                        </button>
                      )}
                      {activeOnlineGateway && order.amount > 0 && (
                        <button
                          type="button"
                          disabled={busyKey === `pay-${order.id}`}
                          onClick={() => void handlePayOnline(order)}
                          className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>
                            {busyKey === `pay-${order.id}`
                              ? 'در حال انتقال به درگاه...'
                              : `پرداخت آنلاین با ${activeOnlineGateway === 'zarinpal' ? 'زرین‌پال' : 'زیبال'}`}
                          </span>
                        </button>
                      )}

                      {activeOnlineGateway && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCardOrders((prev) => ({
                              ...prev,
                              [order.id]: !showCardForm,
                            }))
                          }
                          className={`h-9 px-3.5 rounded-lg border font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                            showCardForm
                              ? 'border-[#0F766E] bg-teal-50/70 dark:bg-teal-950/30 text-[#0F766E] dark:text-[#2DD4BF]'
                              : 'border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:border-[#0F766E]'
                          }`}
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>{showCardForm ? 'مخفی کردن فرم کارت‌به‌کارت' : 'پرداخت کارت‌به‌کارت'}</span>
                        </button>
                      )}
                    </div>

                    {order.orderType !== 'wallet_topup' && walletBalance < order.amount && (
                      <p className="text-[11px] text-slate-500">
                        موجودی کیف پول شما برای این فاکتور کافی نیست (کسری:{' '}
                        <strong className="tabular-nums">{formatToman(order.amount - walletBalance)}</strong>). ابتدا
                        کیف پول را شارژ کنید.
                      </p>
                    )}

                    {showCardForm && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            <ShieldAlert className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                            <span>ثبت مشخصات واریز کارت‌به‌کارت (بررسی ضدتقلب)</span>
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            تلاش باقی‌مانده: {toPersianDigits(attemptsLeft)} از {toPersianDigits(MAX_CARD_TRACKING_ATTEMPTS)}
                          </span>
                        </div>

                        {attemptsLeft <= 0 ? (
                          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 leading-relaxed">
                            حداکثر تعداد تلاش ثبت کد پیگیری ({toPersianDigits(MAX_CARD_TRACKING_ATTEMPTS)} بار) برای این فاکتور تکمیل شده است. لطفاً از درگاه پرداخت آنلاین استفاده کنید یا با پشتیبانی تماس بگیرید.
                          </div>
                        ) : (
                          <>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                              مبلغ دقیق <strong className="text-slate-900 dark:text-slate-100">{formatToman(order.amount)}</strong> را به شماره کارت اعلام‌شده واریز کنید. کد پیگیری، ۴ رقم آخر کارت، نام و نام خانوادگی واقعی صاحب کارت و تصویر واضح فیش همگی الزامی هستند.
                            </p>
                            <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/35 border border-rose-200/90 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 leading-relaxed">
                              <strong>هشدار ضدتقلب:</strong> ثبت اطلاعات ساختگی، تکراری یا تصویر فیش جعلی به‌صورت خودکار رد می‌شود و در صورت مشاهده توسط مدیریت، حساب کاربری شما <strong>غیرفعال</strong> خواهد شد.
                            </div>

                            {(() => {
                              const trackingErr = form.trackingRef ? validateTrackingRef(form.trackingRef) : null;
                              const cardErr = form.payerCardLast4 ? validatePayerCardLast4(form.payerCardLast4) : null;
                              const nameErr = form.payerName ? validatePayerName(form.payerName) : null;
                              return (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div className="space-y-1">
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                      کد پیگیری / شماره مرجع بانکی *
                                    </label>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      dir="ltr"
                                      value={form.trackingRef}
                                      onChange={(e) =>
                                        updateFormField(
                                          order.id,
                                          'trackingRef',
                                          normalizeTrackingCode(e.target.value).slice(0, 24)
                                        )
                                      }
                                      placeholder="۶ تا ۲۴ رقم واقعی"
                                      className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-950 border outline-none tabular-nums ${
                                        trackingErr
                                          ? 'border-rose-500 focus:border-rose-500'
                                          : 'border-[#CBD5E1] dark:border-slate-700 focus:border-[#14B8A6]'
                                      }`}
                                    />
                                    {trackingErr && (
                                      <p className="text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
                                        {trackingErr}
                                      </p>
                                    )}
                                  </div>

                                  <div className="space-y-1">
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                      ۴ رقم آخر کارت مبدأ *
                                    </label>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      dir="ltr"
                                      maxLength={4}
                                      value={form.payerCardLast4}
                                      onChange={(e) =>
                                        updateFormField(
                                          order.id,
                                          'payerCardLast4',
                                          normalizeCardLast4(e.target.value)
                                        )
                                      }
                                      placeholder="مثلاً 4821"
                                      className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-950 border outline-none tabular-nums ${
                                        cardErr
                                          ? 'border-rose-500 focus:border-rose-500'
                                          : 'border-[#CBD5E1] dark:border-slate-700 focus:border-[#14B8A6]'
                                      }`}
                                    />
                                    {cardErr && (
                                      <p className="text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
                                        {cardErr}
                                      </p>
                                    )}
                                  </div>

                                  <div className="space-y-1">
                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                      نام و نام خانوادگی صاحب کارت *
                                    </label>
                                    <input
                                      type="text"
                                      value={form.payerName}
                                      onChange={(e) => updateFormField(order.id, 'payerName', e.target.value)}
                                      placeholder="مثلاً علی رضایی"
                                      className={`w-full h-9 px-3 rounded-lg bg-white dark:bg-slate-950 border outline-none ${
                                        nameErr
                                          ? 'border-rose-500 focus:border-rose-500'
                                          : 'border-[#CBD5E1] dark:border-slate-700 focus:border-[#14B8A6]'
                                      }`}
                                    />
                                    {nameErr && (
                                      <p className="text-[10px] text-rose-600 dark:text-rose-400 leading-snug">
                                        {nameErr}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <label
                                  className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-dashed bg-white dark:bg-slate-950 hover:border-[#14B8A6] text-slate-700 dark:text-slate-200 font-semibold cursor-pointer ${
                                    form.receiptImageUrl
                                      ? 'border-emerald-400 dark:border-emerald-700'
                                      : 'border-rose-400 dark:border-rose-700'
                                  }`}
                                >
                                  <ImagePlus className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                                  <span>
                                    {form.receiptImageUrl ? 'تغییر تصویر فیش' : 'پیوست تصویر واضح فیش بانکی *'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={(e) => void handleReceiptFileChange(order.id, e)}
                                    className="hidden"
                                  />
                                </label>

                                {form.receiptImageUrl && (
                                  <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300">
                                    <img
                                      src={form.receiptImageUrl}
                                      alt="فیش واریزی"
                                      className="w-7 h-7 rounded object-cover border border-emerald-300"
                                    />
                                    <span>ضمیمه شد</span>
                                    <button
                                      type="button"
                                      onClick={() => updateFormField(order.id, 'receiptImageUrl', '')}
                                      className="p-0.5 hover:text-rose-600 cursor-pointer"
                                      aria-label="حذف تصویر فیش"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={busyKey === `track-${order.id}`}
                                onClick={() => void handleSubmitTracking(order.id)}
                                className="h-9 px-5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
                              >
                                {busyKey === `track-${order.id}` ? 'در حال ثبت و اعتبارسنجی...' : 'ثبت رسید واریز برای تأیید مدیر'}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6 text-sm">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {effectiveFallbackBanner && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-200">
          <div className="flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">هدایت به روش پرداخت کارت‌به‌کارت</div>
              <p>{effectiveFallbackBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocalFallbackNote(null);
              onClearFallback?.();
            }}
            className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-900/40 cursor-pointer shrink-0"
            aria-label="بستن پیام"
          >
            <X className="w-4 h-4" />
          </button>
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

      {/* Prepaid Wallet */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            کیف پول من
          </h3>
          <div className="text-sm">
            <span className="text-slate-500">موجودی فعلی: </span>
            <strong className="tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">{formatToman(walletBalance)}</strong>
          </div>
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          با شارژ کیف پول می‌توانید هزینه ثبت آگهی، تمدید اعتبار آگهی و سایر خدمات را بدون ورود به درگاه بانکی پرداخت کنید.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {[100_000, 500_000, 1_000_000, 2_000_000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setWalletAmountInput(String(preset))}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer ${
                walletAmountInput === String(preset)
                  ? 'border-[#0F766E] bg-teal-50 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#2DD4BF]'
                  : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-slate-900 hover:border-[#14B8A6]'
              }`}
            >
              {formatToman(preset)}
            </button>
          ))}
          <input
            type="text"
            inputMode="numeric"
            value={formatPersianCurrencyInput(walletAmountInput)}
            onChange={(e) => setWalletAmountInput(parsePersianNumberInput(e.target.value))}
            placeholder="مبلغ دلخواه (تومان)"
            className="h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-xs tabular-nums w-44"
          />
          <button
            type="button"
            disabled={busyKey === 'wallet-topup'}
            onClick={() => void handleWalletTopup()}
            className="h-9 px-4 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 text-xs"
          >
            <Wallet className="w-4 h-4" />
            <span>{busyKey === 'wallet-topup' ? 'در حال ثبت سفارش...' : 'شارژ کیف پول'}</span>
          </button>
        </div>
        <p className="text-[10px] text-slate-400">
          حداقل مبلغ شارژ {formatToman(WALLET_TOPUP_MIN)} و حداکثر {formatToman(WALLET_TOPUP_MAX)} تومان است. پس از
          پرداخت آنلاین یا تأیید کارت‌به‌کارت توسط مدیر، موجودی کیف پول شما شارژ می‌شود.
        </p>
      </div>

      {/* Payment Mode Notice (User-Selected Online Gateway or Card-to-Card) */}
      <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900/70 bg-teal-50/70 dark:bg-teal-950/30 p-5 space-y-2.5 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#0F766E] dark:text-[#2DD4BF]">
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>
            {activeOnlineGateway
              ? `پرداخت آنلاین از طریق درگاه ${activeOnlineGateway === 'zarinpal' ? 'زرین‌پال' : 'زیبال'} به‌صورت خودکار انجام می‌شود؛ در صورت بروز مشکل در درگاه، پرداخت کارت‌به‌کارت با تأیید مدیر در دسترس است. هزینه‌ها را همچنین می‌توانید از موجودی کیف پول بپردازید.`
              : 'درگاه آنلاین در حال حاضر فعال نیست؛ پرداخت‌ها از موجودی کیف پول یا به‌صورت کارت‌به‌کارت با تطبیق بانکی مدیر انجام می‌شود.'}
          </span>
        </div>
        {billing && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1">
              <strong className={billing.freeListingEligible ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}>
                {billing.freeListingEligible
                  ? billing.freeListingRemaining === null
                    ? `ثبت آگهی رایگان فعال${billing.freeListingUntil ? ` تا ${billing.freeListingUntil}` : ''} (نامحدود در بازه)`
                    : `ثبت آگهی رایگان فعال (${toPersianDigits(billing.freeListingRemaining ?? 0)} عدد باقی‌مانده؛ فقط اولین آگهی رایگان است و بقیه با هزینه ثبت)`
                  : 'سهمیه ثبت آگهی رایگان شما استفاده شده است؛ آگهی‌های بعدی با هزینه ثبت منتشر می‌شوند'}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span className="inline-flex items-center gap-1">
              <strong
                className={
                  billing.freePelleWindowActive && (billing.freePelleUserRemaining ?? 0) > 0
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-slate-500'
                }
              >
                {billing.freePelleWindowActive
                  ? (billing.freePelleUserRemaining ?? 0) > 0
                    ? `سهمیه پله رایگان: ${toPersianDigits(billing.freePelleUserRemaining ?? 0)} بار (قابل استفاده روی یکی از آگهی‌ها${billing.freePelleUntil ? ` تا ${billing.freePelleUntil}` : ''})`
                    : 'سهمیه پله رایگان شما استفاده شده است'
                  : 'سهمیه پله رایگان غیرفعال / منقضی‌شده است'}
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>تمدید و سایر ارتقاها مطابق تعرفه و سهمیه فعال در پنل مدیریت محاسبه می‌شوند.</span>
          </div>
        )}
        {settings?.manualCardNumber ? (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="text-slate-700 dark:text-slate-200">
              شماره کارت رسمی سایت: <strong dir="ltr" className="tabular-nums">{settings.manualCardNumber}</strong>
              {settings.manualAccountOwner ? ` (به نام ${settings.manualAccountOwner})` : ''}
            </span>
            <button
              type="button"
              onClick={copyCardNumber}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>کپی شماره کارت</span>
            </button>
          </div>
        ) : (
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            شماره کارت واریز هنوز در پنل مدیریت ثبت نشده است. مدیر سایت می‌تواند از بخش «تنظیمات و تعرفه‌ها» شماره کارت و درگاه پرداخت آنلاین را تنظیم کند.
          </p>
        )}
      </div>

      {/* Show unpaid/focused invoices FIRST so users redirected from listing submission see them immediately */}
      {hasActionableOrders && renderOrdersSection()}

      {/* Divar-Style Packages */}
      <div className="space-y-3">
        <h3 className="font-bold text-base">بسته‌های ثبت آگهی ویژه فروشگاه‌ها و املاک</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <PackageCheck className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>بسته حرفه‌ای {toPersianDigits(settings?.proPackageListings ?? 10)} آگهی</span>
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
                <span>بسته املاک و فروشگاه {toPersianDigits(settings?.agencyPackageListings ?? 35)} آگهی</span>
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
                onClick={() =>
                  void handleCheckCoupon(
                    p.code,
                    p.appliesTo === 'all' ? 'pelle' : (p.appliesTo as PaymentOrder['orderType'])
                  )
                }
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
            پله ({toPersianDigits(Math.min(5, Math.max(1, settings?.pelleDays ?? 5)))} روزه): {formatToman(settings?.pelleFee ?? 65_000)} · نردبان: {formatToman(settings?.ladderFee ?? 25_000)} · فوری: {formatToman(settings?.urgentFee ?? 45_000)} · تمدید: {formatToman(settings?.renewFee ?? 30_000)}
          </span>
        </div>
        <p className="text-[11px] text-slate-500">
          پله، فوری و نردبان فقط روی آگهی‌های فعال و حداکثر تا پایان اعتبار ماه جاری یا دوره تمدید جدید اعمال می‌شوند.
        </p>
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
                    disabled={busyKey === `pelle-${item.id}` || item.canPromoteActive === false}
                    title={
                      item.canPromoteActive === false
                        ? 'پله فقط برای آگهی‌های فعال و تا پایان اعتبار ماه جاری/دوره تمدید در دسترس است.'
                        : undefined
                    }
                    onClick={() => void handleOrder('pelle', item.id, `pelle-${item.id}`)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      (item.freePelleRemaining ?? 0) > 0
                        ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:border-emerald-600 text-emerald-800 dark:text-emerald-300'
                        : 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 hover:border-amber-500 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {(item.freePelleRemaining ?? 0) > 0
                        ? `پله رایگان (${toPersianDigits(item.freePelleRemaining ?? 0)} باقی‌مانده)`
                        : 'پله'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `ladder-${item.id}` || item.canPromoteActive === false}
                    title={
                      item.canPromoteActive === false
                        ? 'نردبان فقط برای آگهی‌های فعال و تا پایان اعتبار ماه جاری/دوره تمدید در دسترس است.'
                        : undefined
                    }
                    onClick={() => void handleOrder('ladder', item.id, `ladder-${item.id}`)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      (item.freeLadderRemaining ?? 0) > 0
                        ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:border-emerald-600 text-emerald-800 dark:text-emerald-300'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
                    }`}
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>
                      {(item.freeLadderRemaining ?? 0) > 0
                        ? `نردبان رایگان (${toPersianDigits(item.freeLadderRemaining ?? 0)})`
                        : 'نردبان'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `urgent-${item.id}` || item.canPromoteActive === false}
                    title={
                      item.canPromoteActive === false
                        ? 'فوری فقط برای آگهی‌های فعال و تا پایان اعتبار ماه جاری/دوره تمدید در دسترس است.'
                        : undefined
                    }
                    onClick={() => void handleOrder('urgent', item.id, `urgent-${item.id}`)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      (item.freeUrgentRemaining ?? 0) > 0
                        ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:border-emerald-600 text-emerald-800 dark:text-emerald-300'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-rose-400'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 text-rose-500" />
                    <span>
                      {(item.freeUrgentRemaining ?? 0) > 0
                        ? `فوری رایگان (${toPersianDigits(item.freeUrgentRemaining ?? 0)})`
                        : 'فوری'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `renew-${item.id}`}
                    onClick={() => void handleOrder('renew', item.id, `renew-${item.id}`)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl border font-semibold cursor-pointer disabled:opacity-50 ${
                      (item.freeRenewRemaining ?? 0) > 0
                        ? 'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:border-emerald-600 text-emerald-800 dark:text-emerald-300'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6]'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>
                      {(item.freeRenewRemaining ?? 0) > 0
                        ? `تمدید رایگان (${toPersianDigits(item.freeRenewRemaining ?? 0)})`
                        : 'تمدید'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* If no pending/actionable invoices exist, show historical ledger at the bottom */}
      {!hasActionableOrders && renderOrdersSection()}
    </div>
  );
};
