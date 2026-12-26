import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Loader2, ShieldCheck, Smartphone, X } from 'lucide-react';
import { apiRequestOtp, apiVerifyOtp, type OtpVerifyResponse } from '../../lib/api.ts';
import { toPersianDigits } from '../../utils/format';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onOtpSuccess: (result: OtpVerifyResponse) => Promise<void> | void;
  onGoogleSignIn: () => Promise<void>;
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function normalizeInputDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  onOtpSuccess,
  onGoogleSignIn,
}) => {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhone, setNormalizedPhone] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setSubmitting(false);
      setGoogleLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  if (!open) return null;

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const cleaned = normalizeInputDigits(phoneInput).replace(/[\s\-()]/g, '');
    if (!/^09\d{9}$|^(\+?98|0098)?9\d{9}$/.test(cleaned)) {
      setError('لطفاً یک شماره موبایل معتبر ایرانی وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequestOtp(cleaned);
      setNormalizedPhone(res.phone);
      setCodeInput('');
      setCountdown(res.resendAfterSeconds || 60);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال کد تایید انجام نشد.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanedCode = normalizeInputDigits(codeInput).replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setError('کد تایید باید ۶ رقم باشد.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await apiVerifyOtp(normalizedPhone || phoneInput, cleanedCode);
      await onOtpSuccess(result);
      setStep('phone');
      setPhoneInput('');
      setCodeInput('');
      setCountdown(0);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تایید کد ورود ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await onGoogleSignIn();
      onClose();
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/unauthorized-domain') {
        setError(
          'دامنه فعلی در تنظیمات Firebase (بخش Authorized Domains) ثبت نشده است. لطفاً از ورود با پیامک استفاده کنید یا دامنه را در Firebase مجاز کنید.'
        );
      } else if (code === 'auth/network-request-failed') {
        setError(
          'اتصال به سرویس گوگل/فایربیس برقرار نشد (احتمالاً محدودیت شبکه). لطفاً از ورود با شماره موبایل استفاده کنید.'
        );
      } else if (code === 'auth/popup-blocked') {
        setError('مرورگر پنجره بازشو (Popup) گوگل را مسدود کرده است. لطفاً Popup را برای این سایت مجاز کنید.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('پنجره ورود گوگل قبل از تکمیل ورود بسته شد.');
      } else {
        setError(
          code
            ? `ورود با حساب گوگل انجام نشد (${code}). لطفاً از ورود با پیامک استفاده کنید.`
            : 'ورود با حساب گوگل انجام نشد. لطفاً دوباره تلاش کنید.'
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center">
              {step === 'phone' ? <Smartphone className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-base font-bold text-[#111827] dark:text-white">
                {step === 'phone' ? 'ورود یا ثبت‌نام' : 'تایید شماره موبایل'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {step === 'phone'
                  ? 'ورود سریع با پیامک رمز یک‌بارمصرف'
                  : `کد ۶ رقمی ارسال‌شده به ${toPersianDigits(normalizedPhone)}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="بستن پنجره ورود"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 leading-relaxed"
            >
              {error}
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="otp-phone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  شماره موبایل
                </label>
                <input
                  id="otp-phone"
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  autoFocus
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="09123456789"
                  className="w-full h-12 px-4 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#111827] dark:text-white text-center text-base font-semibold tracking-wider placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>دریافت کد تایید</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="otp-code"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  کد تایید ۶ رقمی
                </label>
                <input
                  id="otp-code"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  autoFocus
                  value={codeInput}
                  onChange={(e) =>
                    setCodeInput(normalizeInputDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="• • • • • •"
                  className="w-full h-12 px-4 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] text-[#111827] dark:text-white text-center text-xl font-bold tracking-[0.45em] placeholder:text-slate-400 placeholder:tracking-[0.25em] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 focus:border-[#14B8A6] tabular-nums"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || codeInput.length !== 6}
                className="w-full h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>تایید و ورود به حساب</span>
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setError(null);
                    setCodeInput('');
                  }}
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] font-medium cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>تغییر شماره</span>
                </button>

                {countdown > 0 ? (
                  <span className="text-slate-500 tabular-nums">
                    ارسال مجدد تا {toPersianDigits(countdown)} ثانیه دیگر
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleRequestOtp()}
                    className="text-[#0F766E] dark:text-[#2DD4BF] font-semibold hover:underline cursor-pointer disabled:opacity-60"
                  >
                    ارسال مجدد کد
                  </button>
                )}
              </div>
            </form>
          )}

          {step === 'phone' && (
            <>
              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-[11px] text-slate-400">یا</span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              </div>

              <button
                type="button"
                disabled={googleLoading}
                onClick={handleGoogleClick}
                className="w-full h-11 rounded-xl border border-[#E2E8F0] dark:border-[#334155] bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111827] dark:text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {googleLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>ورود با حساب گوگل</span>
              </button>
            </>
          )}

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#14B8A6]" />
            <span>کد ورود تنها ۲ دقیقه معتبر و کاملاً محرمانه است.</span>
          </div>
        </div>
      </div>
    </div>
  );
};
