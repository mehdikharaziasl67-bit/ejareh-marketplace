import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  MessageSquare,
  Plus,
  Send,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  apiAdminCreateDiscount,
  apiAdminDeleteDiscount,
  apiAdminFetchPromosAndSms,
  apiAdminSendEmergencySms,
  apiAdminSendRenewalReminders,
  apiAdminToggleDiscount,
} from '../../lib/api';
import type { DiscountCodeItem, SmsLogItem } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';

interface AdminPromoSmsManagerProps {
  onShowToast: (msg: string) => void;
  onStatsChanged?: () => void;
}

const APPLIES_TO_LABEL: Record<string, string> = {
  all: 'همه خدمات و بسته‌ها',
  listing_fee: 'هزینه ثبت آگهی',
  ladder: 'نردبان آگهی',
  pelle: 'پله آگهی',
  urgent: 'نشان فوری',
  renew: 'تمدید آگهی',
  package_pro: 'بسته حرفه‌ای',
  package_agency: 'بسته املاک و فروشگاه',
  rental_commission: 'کارمزد تأیید اجاره',
};

const SMS_EVENT_LABEL: Record<string, string> = {
  listing_created: 'ثبت آگهی جدید',
  listing_approved: 'تأیید و انتشار',
  listing_rejected: 'رد / نیاز به اصلاح',
  renew_reminder: 'یادآوری تمدید',
  listing_expired: 'انقضای آگهی',
  promotion_applied: 'اعمال پله/نردبان/تمدید',
  manual_admin: 'پیام مدیر',
};

const SMS_STATUS_META: Record<SmsLogItem['status'], { label: string; cls: string }> = {
  sent: { label: 'ارسال‌شده', cls: 'text-emerald-700 dark:text-emerald-400' },
  queued_not_configured: {
    label: 'ثبت‌شده (الگوی ملی‌پیامک تنظیم نشده)',
    cls: 'text-amber-700 dark:text-amber-400',
  },
  failed: { label: 'ناموفق', cls: 'text-rose-700 dark:text-rose-400' },
};

export const AdminPromoSmsManager: React.FC<AdminPromoSmsManagerProps> = ({
  onShowToast,
  onStatsChanged,
}) => {
  const [discounts, setDiscounts] = useState<DiscountCodeItem[]>([]);
  const [smsLogs, setSmsLogs] = useState<SmsLogItem[]>([]);
  const [templates, setTemplates] = useState({
    credentialsConfigured: false,
    otpConfigured: false,
    listingConfigured: false,
    renewConfigured: false,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [emergencyMessage, setEmergencyMessage] = useState('');

  // Create discount form state
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState('25');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('50000');
  const [appliesTo, setAppliesTo] = useState('all');
  const [usageLimit, setUsageLimit] = useState('200');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [expiresInDays, setExpiresInDays] = useState('30');
  const [isPublicPromo, setIsPublicPromo] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiAdminFetchPromosAndSms();
      setDiscounts(res.discounts);
      setSmsLogs(res.smsLogs);
      setTemplates(res.smsTemplates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'دریافت اطلاعات پیامک و تخفیف ناموفق بود.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) {
      setError('کد تخفیف باید ۳ تا ۳۲ کاراکتر شامل حروف انگلیسی، عدد، - یا _ باشد.');
      return;
    }
    if (title.trim().length < 3) {
      setError('عنوان طرح تخفیف را وارد کنید.');
      return;
    }
    const valNum = Number(discountValue);
    if (!Number.isFinite(valNum) || valNum <= 0) {
      setError('مقدار تخفیف باید عدد مثبت باشد.');
      return;
    }
    setBusyKey('create-discount');
    setError('');
    try {
      await apiAdminCreateDiscount({
        code: cleanCode,
        title: title.trim(),
        description: description.trim() || undefined,
        discountType,
        discountValue: Math.round(valNum),
        maxDiscountAmount:
          discountType === 'percent' && Number(maxDiscountAmount) > 0
            ? Math.round(Number(maxDiscountAmount))
            : null,
        appliesTo,
        usageLimit: Number(usageLimit) > 0 ? Math.round(Number(usageLimit)) : null,
        perUserLimit: Math.max(1, Math.round(Number(perUserLimit) || 1)),
        expiresInDays: Number(expiresInDays) > 0 ? Math.round(Number(expiresInDays)) : null,
        isPublicPromo,
      });
      setCode('');
      setTitle('');
      setDescription('');
      await loadData();
      onStatsChanged?.();
      onShowToast(`کد تخفیف ${cleanCode} با موفقیت ایجاد شد.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت کد تخفیف ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunReminders = async () => {
    setBusyKey('send-reminders');
    setError('');
    try {
      const res = await apiAdminSendRenewalReminders();
      await loadData();
      onStatsChanged?.();
      onShowToast(
        res.reminded > 0
          ? `اعلان یادآوری تمدید برای ${toPersianDigits(res.reminded)} آگهی در سایت و اپلیکیشن ثبت شد.`
          : 'در حال حاضر آگهی نزدیک به انقضایی بدون یادآوری وجود ندارد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'اجرای یادآوری تمدید ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSendEmergencySms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyPhone.trim() || emergencyMessage.trim().length < 5) {
      setError('شماره موبایل معتبر و متن پیام اضطراری (حداقل ۵ حرف) را وارد کنید.');
      return;
    }
    setBusyKey('emergency-sms');
    setError('');
    try {
      const res = await apiAdminSendEmergencySms({
        phone: emergencyPhone.trim(),
        message: emergencyMessage.trim(),
      });
      setEmergencyPhone('');
      setEmergencyMessage('');
      await loadData();
      onShowToast(
        res.status === 'sent'
          ? 'پیامک اضطراری ارسال شد و در اعلان کاربر نیز ثبت گردید.'
          : 'پیام اضطراری در گزارش و اعلان درون‌برنامه‌ای کاربر ثبت شد (الگوی ملی‌پیامک هنوز تنظیم نشده است).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال پیامک اضطراری ناموفق بود.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-medium">
          {error}
        </div>
      )}

      {/* SMS Readiness & Manual Trigger */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm">
              <MessageSquare className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>اعلان مشترک سایت و اپلیکیشن + پیامک اضطراری</span>
            </div>
            <p className="text-[11px] text-slate-500">
              حالت پیش‌فرض: تمام اطلاع‌رسانی‌ها (ثبت، تأیید، رد و تمدید آگهی) فقط در اعلان داخل سایت و اپلیکیشن ثبت می‌شوند. پیامک صرفاً برای کد ورود (OTP) و موارد اضطراری ارسال می‌شود.
            </p>
          </div>
          <button
            type="button"
            disabled={busyKey === 'send-reminders'}
            onClick={() => void handleRunReminders()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <BellRing className="w-4 h-4" />
            <span>{busyKey === 'send-reminders' ? 'در حال بررسی...' : 'بررسی و ارسال اعلان یادآوری تمدید'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { label: 'الگوی کد ورود (OTP)', ok: templates.otpConfigured, env: 'MELIPAYAMAK_PATTERN_BODY_ID' },
            { label: 'الگوی پیامک اضطراری / رویداد آگهی', ok: templates.listingConfigured, env: 'MELIPAYAMAK_LISTING_BODY_ID' },
            { label: 'الگوی یادآوری تمدید (اختیاری)', ok: templates.renewConfigured, env: 'MELIPAYAMAK_RENEW_BODY_ID' },
          ].map((item) => (
            <div
              key={item.env}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-1"
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>{item.label}</span>
                {item.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
              </div>
              <div className="text-[11px] text-slate-500 font-mono" dir="ltr">
                {item.env}
              </div>
              <div className={`text-[11px] font-semibold ${item.ok ? 'text-emerald-600' : 'text-amber-700 dark:text-amber-400'}`}>
                {item.ok ? 'متصل و آماده ارسال واقعی' : 'اعلان درون‌برنامه‌ای همیشه فعال است (پیامک فعلاً تنظیم نشده)'}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSendEmergencySms}
          className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
        >
          <label className="md:col-span-3 block space-y-1">
            <span className="font-semibold text-[11px]">شماره موبایل (پیامک اضطراری)</span>
            <input
              type="tel"
              dir="ltr"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="09123456789"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none font-mono"
            />
          </label>
          <label className="md:col-span-6 block space-y-1">
            <span className="font-semibold text-[11px]">متن پیام اضطراری (مثال: اخطار تخلف، اختلاف قرارداد یا مسدودی موقت)</span>
            <input
              type="text"
              value={emergencyMessage}
              onChange={(e) => setEmergencyMessage(e.target.value)}
              placeholder="متن کوتاه و ضروری برای ارسال به کاربر..."
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>
          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={busyKey === 'emergency-sms'}
              className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busyKey === 'emergency-sms' ? 'در حال ارسال...' : 'ارسال پیامک اضطراری'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Create New Discount Code */}
      <form
        onSubmit={handleCreateDiscount}
        className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4"
      >
        <div className="flex items-center gap-2 font-bold text-sm">
          <Tag className="w-5 h-5 text-amber-500" />
          <span>ساخت کد تخفیف و طرح تشویقی جدید</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="font-semibold">کد تخفیف (انگلیسی)</span>
            <input
              type="text"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="BAHAR40"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none font-mono uppercase"
              required
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">عنوان طرح تشویقی</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً تخفیف ۴۰٪ پله و نردبان"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              required
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">نوع تخفیف</span>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            >
              <option value="percent">درصدی (%)</option>
              <option value="fixed">مبلغ ثابت (تومان)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">
              {discountType === 'percent' ? 'درصد تخفیف (۱ تا ۱۰۰)' : 'مبلغ تخفیف (تومان)'}
            </span>
            <input
              type="number"
              min={1}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold">شامل چه خدماتی؟</span>
            <select
              value={appliesTo}
              onChange={(e) => setAppliesTo(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            >
              {Object.entries(APPLIES_TO_LABEL).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
          {discountType === 'percent' && (
            <label className="block space-y-1">
              <span className="font-semibold">سقف تخفیف (تومان)</span>
              <input
                type="number"
                min={0}
                value={maxDiscountAmount}
                onChange={(e) => setMaxDiscountAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
              />
            </label>
          )}
          <label className="block space-y-1">
            <span className="font-semibold">سقف کل استفاده</span>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">محدودیت هر کاربر</span>
            <input
              type="number"
              min={1}
              value={perUserLimit}
              onChange={(e) => setPerUserLimit(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold">اعتبار (روز)</span>
            <input
              type="number"
              min={1}
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1 sm:col-span-2">
            <span className="font-semibold">توضیح کوتاه (اختیاری)</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ویژه آگهی‌دهندگان جدید یا همکاران املاک"
              className="w-full h-9 px-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublicPromo}
              onChange={(e) => setIsPublicPromo(e.target.checked)}
              className="w-4 h-4 accent-[#14B8A6]"
            />
            <span className="font-semibold">نمایش در بخش «طرح‌های تشویقی فعال» پنل کاربران</span>
          </label>
          <button
            type="submit"
            disabled={busyKey === 'create-discount'}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{busyKey === 'create-discount' ? 'در حال ثبت...' : 'ایجاد کد تخفیف'}</span>
          </button>
        </div>
      </form>

      {/* Discount Codes List */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3">
        <h3 className="font-bold text-sm">کدهای تخفیف ثبت‌شده ({toPersianDigits(discounts.length)})</h3>
        {loading ? (
          <div className="py-6 text-center text-slate-500">در حال بارگذاری...</div>
        ) : discounts.length === 0 ? (
          <div className="py-6 text-center text-slate-500">هنوز کد تخفیفی ایجاد نشده است.</div>
        ) : (
          <div className="space-y-2.5">
            {discounts.map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono font-extrabold text-sm text-[#0F766E] dark:text-[#2DD4BF]">
                      {d.code}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{d.title}</span>
                    <span className={`font-semibold ${d.isActive ? 'text-emerald-600' : 'text-slate-400'}`}>
                      · {d.isActive ? 'فعال' : 'غیرفعال'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                    <span>
                      مقدار:{' '}
                      {d.discountType === 'percent'
                        ? `${toPersianDigits(d.discountValue)}٪${d.maxDiscountAmount ? ` (سقف ${formatToman(d.maxDiscountAmount)})` : ''}`
                        : formatToman(d.discountValue)}
                    </span>
                    <span>دامنه: {APPLIES_TO_LABEL[d.appliesTo] || d.appliesTo}</span>
                    <span>
                      مصرف: {toPersianDigits(d.usedCount ?? 0)}
                      {d.usageLimit ? ` / ${toPersianDigits(d.usageLimit)}` : ''}
                    </span>
                    {d.expiresAt && <span>انقضا: {d.expiresAt}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyKey === `tog-${d.id}`}
                    onClick={async () => {
                      setBusyKey(`tog-${d.id}`);
                      try {
                        await apiAdminToggleDiscount(d.id, !d.isActive);
                        await loadData();
                        onStatsChanged?.();
                        onShowToast(d.isActive ? 'کد تخفیف غیرفعال شد.' : 'کد تخفیف فعال شد.');
                      } finally {
                        setBusyKey(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    {d.isActive ? 'غیرفعال کردن' : 'فعال کردن'}
                  </button>
                  {confirmDeleteId === d.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiAdminDeleteDiscount(d.id);
                          setConfirmDeleteId(null);
                          await loadData();
                          onStatsChanged?.();
                          onShowToast('کد تخفیف حذف شد.');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                      >
                        تأیید حذف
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
                      onClick={() => setConfirmDeleteId(d.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      aria-label="حذف کد تخفیف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SMS Logs */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Send className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>گزارش ارسال پیامک‌های اخیر ({toPersianDigits(smsLogs.length)})</span>
          </h3>
        </div>
        {smsLogs.length === 0 ? (
          <div className="py-6 text-center text-slate-500">
            هنوز پیامک اضطراری یا اطلاع‌رسانی پیامکی ثبت نشده است. اطلاع‌رسانی‌های عادی (ثبت، تأیید، رد و تمدید آگهی) فقط در اعلان درون‌برنامه‌ای سایت و اپلیکیشن ثبت می‌شوند.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {smsLogs.map((log) => {
              const st = SMS_STATUS_META[log.status] || SMS_STATUS_META.queued_not_configured;
              return (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold">
                      {SMS_EVENT_LABEL[log.eventType] || log.eventType} · {log.userName}{' '}
                      <span dir="ltr" className="font-mono text-slate-500">({log.phone})</span>
                    </div>
                    <span className={`font-semibold text-[11px] ${st.cls}`}>{st.label}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{log.message}</p>
                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-3">
                    <span>{log.createdAt}</span>
                    {log.providerDetail && <span>جزئیات: {log.providerDetail}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
