import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Scale,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

import {
  apiFetchMyReports,
  apiSubmitSafetyReport,
  type UserSafetyReport,
} from '../../lib/api.ts';
import type { SiteRule } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';

interface TrustSafetyViewProps {
  authUser?: {
    id?: string;
    fullName: string;
    email?: string;
    phone?: string;
    verified?: boolean;
  } | null;
  initialReportRef?: string;
  extraRules?: SiteRule[];
  onRequestLogin?: () => void;
}

export const TrustSafetyView: React.FC<TrustSafetyViewProps> = ({
  authUser = null,
  initialReportRef = '',
  extraRules = [],
  onRequestLogin,
}) => {
  const [reportType, setReportType] = useState<'listing' | 'user' | 'dispute'>('listing');
  const [reportRef, setReportRef] = useState(initialReportRef);
  const [reportDesc, setReportDesc] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [myReports, setMyReports] = useState<UserSafetyReport[]>([]);

  useEffect(() => {
    if (initialReportRef) {
      setReportRef(initialReportRef);
    }
  }, [initialReportRef]);

  useEffect(() => {
    if (!authUser) {
      setMyReports([]);
      return;
    }
    let active = true;
    apiFetchMyReports().then((rows) => {
      if (active) setMyReports(rows);
    });
    return () => {
      active = false;
    };
  }, [authUser?.id]);

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportDesc.trim()) return;
    if (reportDesc.trim().length < 5) {
      setSubmitError('لطفاً حداقل ۵ حرف برای شرح گزارش بنویسید.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      await apiSubmitSafetyReport({
        reportType,
        targetRef: reportRef.trim() || undefined,
        description: reportDesc.trim(),
      });
      setSubmitted(true);
      setReportDesc('');
      setReportRef('');
      if (authUser) {
        const refreshed = await apiFetchMyReports();
        setMyReports(refreshed);
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'ثبت گزارش ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 space-y-10">
      <div className="max-w-2xl space-y-3">
        <div className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          مرکز اعتماد و امنیت
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-balance">
          ساختار شفاف برای اجاره امن و بی‌دغدغه
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          هیچ کاربری بدون تکمیل مراحل احراز هویت واقعی، نشان «تأیید شده» دریافت نمی‌کند. تمامی
          ابزارهای گزارش‌دهی و استانداردهای قرارداد اجاره در این بخش در دسترس است.
        </p>
      </div>

      {/* Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            icon: UserCheck,
            title: 'احراز هویت مالک و اجاره‌کننده',
            desc: 'تطبیق شماره موبایل، کارت ملی هوشمند و بررسی حساب کاربری پیش از اعطای نشان تأیید.',
          },
          {
            icon: FileText,
            title: 'قرارداد و صورت‌جلسه تحویل',
            desc: 'ثبت وضعیت فنی و ظاهری کالا در زمان تحویل و بازگشت برای جلوگیری از سوءتفاهم.',
          },
          {
            icon: Scale,
            title: 'مدیریت اختلاف و بازگشت ودیعه',
            desc: 'ودیعه قابل بازگشت جدا از اجاره‌بها نگهداری و تنها پس از تایید سلامت کالا آزاد می‌شود.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-3"
          >
            <div className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center">
              <Icon className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-base">{title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      {/* Admin-managed extra safety rules */}
      {extraRules.filter((r) => r.isActive).length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-extrabold">اصول و دستورالعمل‌های ایمنی اجاره</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {extraRules
              .filter((r) => r.isActive)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((rule) => (
                <div
                  key={rule.id}
                  className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-2"
                >
                  <h3 className="font-bold text-sm">{rule.title}</h3>
                  <p className="text-xs leading-7 text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    {rule.body}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Honest Verification Status Card + Report Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold">
            <ShieldCheck className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>وضعیت احراز هویت حساب فعلی</span>
          </div>
          {authUser?.verified ? (
            <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-300 leading-relaxed">
              وضعیت فعلی: <strong>هویت تایید شده</strong>. حساب کاربری <strong>{authUser.fullName}</strong> دارای نشان تأیید معتبر است.
            </div>
          ) : authUser?.phone ? (
            <div className="p-4 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200 leading-relaxed">
              وضعیت فعلی: <strong>شماره موبایل تایید شده ({toPersianDigits(authUser.phone)})</strong>. برای دریافت نشان کامل هویت، بررسی مدارک شناسایی در مراحل بعدی انجام می‌شود.
            </div>
          ) : authUser ? (
            <div className="p-4 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
              وضعیت فعلی: <strong>احراز هویت تکمیل نشده</strong>. برای افزایش اعتماد کاربران، شماره موبایل خود را تایید کنید.
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-2.5">
              <p>برای مشاهده وضعیت احراز هویت و پیگیری گزارش‌های ثبت‌شده، وارد حساب کاربری شوید.</p>
              {onRequestLogin && (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer"
                >
                  ورود به حساب کاربری
                </button>
              )}
            </div>
          )}

          <div className="pt-2 space-y-2.5 text-sm">
            <h3 className="font-bold">نکات مهم ایمنی پیش از تحویل</h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                <span>پیش از پرداخت هرگونه وجه یا بیعانه، از سلامت و تطابق کالا مطمئن شوید.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                <span>در زمان تحویل حضوری، چند عکس واضح از بدنه و لوازم جانبی تهیه کنید.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                <span>تمام مکاتبات مهم و توافق‌ها را داخل چت پلتفرم ثبت نمایید.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Report & Dispute Form */}
        <form
          onSubmit={handleReportSubmit}
          className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4 text-sm"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="w-5 h-5 text-rose-500" />
            <span>ثبت گزارش آگهی، کاربر یا اختلاف اجاره</span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
            {[
              { id: 'listing', label: 'آگهی مشکوک' },
              { id: 'user', label: 'تخلف کاربر' },
              { id: 'dispute', label: 'ثبت اختلاف' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setReportType(item.id as typeof reportType)}
                className={`py-2 rounded-lg font-semibold cursor-pointer ${
                  reportType === item.id
                    ? 'bg-white dark:bg-slate-700 text-[#111827] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">شناسه یا عنوان آگهی / کاربر</span>
            <input
              type="text"
              value={reportRef}
              onChange={(e) => setReportRef(e.target.value)}
              placeholder="مثال: دوربین Sony Alpha 7 IV"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-500">شرح دقیق گزارش *</span>
            <textarea
              rows={4}
              value={reportDesc}
              onChange={(e) => {
                setReportDesc(e.target.value);
                setSubmitted(false);
              }}
              placeholder="لطفاً جزئیات مورد مشکوک یا اختلاف رخ‌داده را توضیح دهید..."
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {submitError}
            </div>
          )}

          {submitted && (
            <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200">
              گزارش شما با موفقیت ثبت شد و توسط تیم پشتیبانی بررسی می‌شود.
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 rounded-xl bg-[#111827] dark:bg-[#14B8A6] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'در حال ارسال...' : 'ارسال گزارش'}
          </button>
        </form>
      </div>

      {authUser && myReports.length > 0 && (
        <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-4">
          <h2 className="font-bold text-base">
            گزارش‌های ثبت‌شده شما ({toPersianDigits(myReports.length)})
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myReports.map((rep) => (
              <div key={rep.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-1 min-w-0">
                  <div className="font-bold">
                    {rep.reportType === 'listing'
                      ? 'آگهی مشکوک'
                      : rep.reportType === 'user'
                      ? 'تخلف کاربر'
                      : 'ثبت اختلاف'}
                    {rep.targetRef ? ` · ${rep.targetRef}` : ''}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {rep.description}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-slate-400">{rep.createdAt}</span>
                  <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                    {rep.status === 'resolved'
                      ? 'بررسی و حل‌شده'
                      : rep.status === 'reviewing'
                      ? 'در حال بررسی'
                      : 'ثبت‌شده'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
