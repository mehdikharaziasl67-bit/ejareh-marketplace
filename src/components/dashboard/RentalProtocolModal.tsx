import React, { useState } from 'react';
import {
  BellRing,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiCreateRenterReview,
  apiRequestExtension,
  apiSendReturnReminder,
  apiSubmitHandover,
} from '../../lib/api';
import type { RentalRequest, UserRole } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { compressImageToDataUrl } from '../../utils/image';
import {
  addDays,
  diffDays,
  formatJalaliFull,
  parseJalaliLabel,
} from '../../utils/jalali';
import { JalaliDatePicker } from '../ui/JalaliDatePicker';

interface RentalProtocolModalProps {
  request: RentalRequest;
  role: UserRole;
  initialTab?: ProtocolTab;
  onClose: () => void;
  onUpdated: () => Promise<void> | void;
  onShowToast: (msg: string) => void;
}

type ProtocolTab = 'contract' | 'handover' | 'return' | 'timing' | 'rating';

export const RentalProtocolModal: React.FC<RentalProtocolModalProps> = ({
  request,
  role,
  initialTab,
  onClose,
  onUpdated,
  onShowToast,
}) => {
  const isDbRequest = /^\d+$/.test(request.id);
  const defaultTab: ProtocolTab =
    initialTab ??
    (request.status === 'پایان‌یافته' && role === 'owner' && !request.renterReviewed
      ? 'rating'
      : request.status === 'در حال اجاره'
      ? 'return'
      : 'contract');

  const [tab, setTab] = useState<ProtocolTab>(defaultTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Handover state
  const [handoverPhotos, setHandoverPhotos] = useState<string[]>(request.handoverPhotos ?? []);
  const [handoverNote, setHandoverNote] = useState(request.handoverNote ?? '');

  // Return state
  const [returnPhotos, setReturnPhotos] = useState<string[]>(request.returnPhotos ?? []);
  const [returnNote, setReturnNote] = useState(request.returnNote ?? '');

  // Extension state (ONLY new dates strictly after current endDateLabel are selectable)
  const parsedCurrentEnd = parseJalaliLabel(request.endDateLabel);
  const minExtendDate = parsedCurrentEnd ? addDays(parsedCurrentEnd, 1) : null;
  const [newEndDate, setNewEndDate] = useState<Date | null>(() =>
    minExtendDate ? addDays(minExtendDate, 0) : null
  );
  const [extendPickerOpen, setExtendPickerOpen] = useState(false);
  const [extraDays, setExtraDays] = useState('1');

  // Renter rating state
  const [ratingScore, setRatingScore] = useState(5);
  const [onTimeReturn, setOnTimeReturn] = useState(true);
  const [itemConditionOk, setItemConditionOk] = useState(true);
  const [ratingComment, setRatingComment] = useState('');

  const handlePhotoUpload = async (
    files: FileList | null,
    phase: 'handover' | 'return'
  ) => {
    if (!files || files.length === 0) return;
    setError('');
    const current = phase === 'handover' ? handoverPhotos : returnPhotos;
    const remaining = Math.max(0, 4 - current.length);
    if (remaining === 0) {
      setError('حداکثر ۴ تصویر برای هر صورت‌جلسه قابل ثبت است.');
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    setBusy(true);
    try {
      const compressed: string[] = [];
      for (const file of picked) {
        const url = await compressImageToDataUrl(file, 900, 0.72);
        compressed.push(url);
      }
      if (phase === 'handover') {
        setHandoverPhotos((prev) => [...prev, ...compressed]);
      } else {
        setReturnPhotos((prev) => [...prev, ...compressed]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'بارگذاری تصویر ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePhase = async (phase: 'handover' | 'return', confirm: boolean) => {
    if (!isDbRequest) {
      onShowToast('برای ثبت دائمی صورت‌جلسه، ابتدا وارد حساب کاربری شوید.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const photos = phase === 'handover' ? handoverPhotos : returnPhotos;
      const note = phase === 'handover' ? handoverNote.trim() : returnNote.trim();
      await apiSubmitHandover(request.id, phase, { photos, note, confirm });
      await onUpdated();
      onShowToast(
        phase === 'handover'
          ? confirm
            ? 'صورت‌جلسه تحویل با تأیید شما ذخیره شد.'
            : 'مدارک تحویل ذخیره شد.'
          : confirm
          ? 'صورت‌جلسه بازگشت با تأیید شما ذخیره شد.'
          : 'مدارک بازگشت ذخیره شد.'
      );
      if (confirm) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره صورت‌جلسه ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReminder = async () => {
    if (!isDbRequest) {
      onShowToast('برای ارسال یادآوری واقعی، وارد حساب کاربری شوید.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await apiSendReturnReminder(request.id);
      await onUpdated();
      onShowToast('یادآوری بازگشت به‌موقع برای اجاره‌گیرنده ارسال شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ارسال یادآوری ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtension = async (action: 'request' | 'approve' | 'reject') => {
    if (!isDbRequest) {
      onShowToast('برای ثبت درخواست تمدید، وارد حساب کاربری شوید.');
      return;
    }
    setError('');
    const computedExtraDays =
      parsedCurrentEnd && newEndDate
        ? Math.max(1, diffDays(parsedCurrentEnd, newEndDate))
        : Math.max(1, Math.min(365, Number(extraDays) || 1));
    const daysNum = Math.max(1, Math.min(365, computedExtraDays));
    setBusy(true);
    try {
      await apiRequestExtension(
        request.id,
        action === 'request' ? { action, extraDays: daysNum } : { action }
      );
      await onUpdated();
      onShowToast(
        action === 'request'
          ? `درخواست تمدید ${toPersianDigits(daysNum)} روزه ارسال شد.`
          : action === 'approve'
          ? 'تمدید اجاره تأیید و تاریخ پایان و مبلغ به‌روزرسانی شد.'
          : 'درخواست تمدید رد شد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'عملیات تمدید ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRenterReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDbRequest) {
      onShowToast('برای ثبت امتیاز دائمی، وارد حساب کاربری شوید.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await apiCreateRenterReview(request.id, {
        rating: ratingScore,
        onTimeReturn,
        itemConditionOk,
        comment: ratingComment.trim(),
      });
      await onUpdated();
      onShowToast('امتیاز و سابقه اجاره‌گیرنده با موفقیت ثبت شد.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت امتیاز ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: ProtocolTab; label: string; show: boolean }[] = [
    { id: 'contract', label: 'قرارداد و ضمانت', show: true },
    { id: 'handover', label: 'تحویل (قبل)', show: true },
    { id: 'return', label: 'بازگشت (بعد)', show: true },
    { id: 'timing', label: 'تمدید و یادآوری', show: true },
    {
      id: 'rating',
      label: 'امتیاز به اجاره‌گیرنده',
      show: role === 'owner' && request.status === 'پایان‌یافته',
    },
  ];

  const myHandoverConfirmed =
    role === 'owner' ? request.handoverConfirmedByOwner : request.handoverConfirmedByRenter;
  const myReturnConfirmed =
    role === 'owner' ? request.returnConfirmedByOwner : request.returnConfirmedByRenter;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="پروتکل اجاره امن"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] shadow-2xl overflow-hidden text-[#111827] dark:text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>رسید و صورت‌جلسه اجاره امن</span>
              {request.contractCode && (
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  · کد {request.contractCode}
                </span>
              )}
            </div>
            <h2 className="text-base font-extrabold mt-1 truncate">{request.listingTitle}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
          {tabs
            .filter((t) => t.show)
            .map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError('');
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {!isDbRequest && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
              این درخواست نمایشی است. برای ثبت صورت‌جلسه و امتیاز واقعی، با حساب کاربری وارد شوید.
            </div>
          )}

          {/* CONTRACT TAB */}
          {tab === 'contract' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">کد قرارداد دیجیتال</span>
                  <span className="font-bold tabular-nums" dir="ltr">
                    {request.contractCode || 'پس از ثبت نهایی'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">طرف مقابل</span>
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    {request.counterpartyName}
                    {request.counterpartyVerified && (
                      <span className="inline-flex items-center gap-0.5 text-[#0F766E] dark:text-[#2DD4BF]">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        تأییدشده
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">بازه زمانی</span>
                  <span className="font-semibold tabular-nums">
                    {request.startDateLabel} تا {request.endDateLabel} ({toPersianDigits(request.days)} روز)
                  </span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">اجاره‌بها (تسویه مستقیم)</span>
                  <span className="font-bold tabular-nums">{formatToman(request.rentalFee)}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">ودیعه قابل بازگشت</span>
                  <span className="font-bold tabular-nums">{formatToman(request.deposit)}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">کارمزد پلتفرم</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">۰ تومان (رایگان)</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-slate-500">جریمه تأخیر هر روز</span>
                  <span className="font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {request.lateFeePerDay
                      ? formatToman(request.lateFeePerDay)
                      : 'طبق نرخ روزانه و توافق'}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/70 space-y-1.5 text-xs">
                <div className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                  ضمانت و شرایط تحویل توافق‌شده
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {request.guaranteeNote ||
                    'ارائه مدرک شناسایی معتبر، ثبت عکس‌های وضعیت قبل و بعد از تحویل و بازپرداخت ودیعه پس از بررسی سلامت کالا.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] space-y-1">
                  <div className="text-slate-500">صورت‌جلسه تحویل (قبل)</div>
                  <div className="font-bold">
                    {request.handoverConfirmedByOwner && request.handoverConfirmedByRenter
                      ? 'تأیید شده توسط هر دو طرف'
                      : request.handoverConfirmedByOwner || request.handoverConfirmedByRenter
                      ? 'در انتظار تأیید طرف مقابل'
                      : 'هنوز ثبت نشده'}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] space-y-1">
                  <div className="text-slate-500">صورت‌جلسه بازگشت (بعد)</div>
                  <div className="font-bold">
                    {request.returnConfirmedByOwner && request.returnConfirmedByRenter
                      ? 'تأیید شده توسط هر دو طرف'
                      : request.returnConfirmedByOwner || request.returnConfirmedByRenter
                      ? 'در انتظار تأیید طرف مقابل'
                      : 'هنوز ثبت نشده'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* HANDOVER & RETURN EVIDENCE TABS */}
          {(tab === 'handover' || tab === 'return') && (() => {
            const isHandover = tab === 'handover';
            const photos = isHandover ? handoverPhotos : returnPhotos;
            const setPhotos = isHandover ? setHandoverPhotos : setReturnPhotos;
            const note = isHandover ? handoverNote : returnNote;
            const setNote = isHandover ? setHandoverNote : setReturnNote;
            const ownerDone = isHandover
              ? request.handoverConfirmedByOwner
              : request.returnConfirmedByOwner;
            const renterDone = isHandover
              ? request.handoverConfirmedByRenter
              : request.returnConfirmedByRenter;
            const myDone = isHandover ? myHandoverConfirmed : myReturnConfirmed;

            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      ownerDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    تأیید مالک: {ownerDone ? 'انجام شد' : 'در انتظار'}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      renterDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    تأیید اجاره‌گیرنده: {renterDone ? 'انجام شد' : 'در انتظار'}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {isHandover
                    ? 'پیش از تحویل نهایی، حداکثر ۴ عکس از زوایای مختلف و هرگونه خط و خش احتمالی ثبت کنید تا از اختلاف در زمان بازگشت جلوگیری شود.'
                    : 'پس از بازگشت کالا یا ملک، وضعیت نهایی را با عکس و یادداشت مستند کنید تا ودیعه با اطمینان آزاد شود.'}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {photos.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-square rounded-xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B]"
                    >
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-1.5 left-1.5 w-7 h-7 rounded-lg bg-black/65 text-white flex items-center justify-center cursor-pointer"
                        aria-label="حذف عکس"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {photos.length < 4 && (
                    <label className="aspect-square rounded-xl border-2 border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#14B8A6] flex flex-col items-center justify-center gap-1.5 text-xs text-slate-500 cursor-pointer transition-colors">
                      <Camera className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>افزودن عکس</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        disabled={busy}
                        onChange={(e) => {
                          void handlePhotoUpload(e.target.files, tab);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <label className="block space-y-1.5 text-xs">
                  <span className="font-semibold">
                    {isHandover ? 'شرح وضعیت در زمان تحویل' : 'شرح وضعیت در زمان بازگشت'}
                  </span>
                  <textarea
                    rows={3}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={
                      isHandover
                        ? 'مثال: بدنه کاملاً سالم، همراه با کیف، شارژر و ۲ عدد باتری.'
                        : 'مثال: کالا سالم و به‌موقع تحویل داده شد، بدون آسیب.'
                    }
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSavePhase(tab, false)}
                    className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] dark:border-[#334155] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    ذخیره مدارک بدون تأیید نهایی
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSavePhase(tab, true)}
                    className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {myDone ? 'بروزرسانی و تأیید مجدد' : 'ثبت و تأیید این صورت‌جلسه'}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* TIMING / EXTENSION / REMINDER TAB */}
          {tab === 'timing' && (
            <div className="space-y-4">
              {request.extensionStatus === 'pending' && (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 space-y-3 text-xs">
                  <div className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    <span>
                      درخواست تمدید {toPersianDigits(request.extensionRequestedDays ?? 1)} روزه در انتظار بررسی
                    </span>
                  </div>
                  {role === 'owner' ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExtension('approve')}
                        className="px-3.5 py-2 rounded-lg bg-[#0F766E] text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        تأیید تمدید
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleExtension('reject')}
                        className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        رد درخواست
                      </button>
                    </div>
                  ) : (
                    <p className="text-amber-800/85 dark:text-amber-300/85">
                      منتظر تأیید مالک برای اعمال تمدید مدت و اجاره‌بها باشید.
                    </p>
                  )}
                </div>
              )}

              {role === 'renter' &&
                (request.status === 'در انتظار تایید' ||
                  request.status === 'تایید شده' ||
                  request.status === 'در حال اجاره') && (
                  <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
                    <div className="font-bold text-xs flex items-center gap-1.5">
                      <CalendarPlus className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>درخواست تمدید تاریخ اجاره</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      بازه فعلی این درخواست تا <strong className="text-slate-700 dark:text-slate-200">{request.endDateLabel}</strong> است. برای تمدید، فقط تاریخ‌های جدید <strong className="text-[#0F766E] dark:text-[#2DD4BF]">بعد از پایان بازه فعلی</strong> برای انتخاب باز هستند.
                    </p>
                    {parsedCurrentEnd && minExtendDate && newEndDate ? (
                      <div className="space-y-3">
                        <JalaliDatePicker
                          mode="end"
                          label="تاریخ جدید تحویل (فقط بعد از پایان اجاره فعلی)"
                          selectedDate={newEndDate}
                          rangeStart={minExtendDate}
                          rangeEnd={newEndDate}
                          minDate={minExtendDate}
                          onSelectDate={(picked) => {
                            setNewEndDate(picked);
                            setExtraDays(String(Math.max(1, diffDays(parsedCurrentEnd, picked))));
                          }}
                          open={extendPickerOpen}
                          onOpenChange={setExtendPickerOpen}
                        />
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                          <span>
                            مدت تمدید: <strong>{toPersianDigits(Math.max(1, diffDays(parsedCurrentEnd, newEndDate)))} روز اضافی</strong>
                          </span>
                          <span className="text-slate-500">
                            تا {formatJalaliFull(newEndDate)}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy || request.extensionStatus === 'pending'}
                          onClick={() => void handleExtension('request')}
                          className="w-full h-10 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          ارسال درخواست تمدید تا {formatJalaliFull(newEndDate)}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-end gap-2.5">
                        <label className="flex-1 space-y-1 text-xs">
                          <span className="font-semibold">تعداد روز اضافی</span>
                          <input
                            type="number"
                            min={1}
                            max={90}
                            value={extraDays}
                            onChange={(e) => setExtraDays(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busy || request.extensionStatus === 'pending'}
                          onClick={() => void handleExtension('request')}
                          className="h-10 px-4 rounded-xl bg-[#0F766E] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          ارسال درخواست تمدید
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {role === 'owner' && request.status === 'در حال اجاره' && (
                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <BellRing className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    <span>ارسال یادآوری بازگشت به‌موقع</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    یک اعلان یادآوری با ذکر زمان بازگشت ({request.endDateLabel}) و مبلغ جریمه تأخیر برای اجاره‌گیرنده ارسال می‌شود.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendReminder()}
                    className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {request.reminderSent ? 'ارسال مجدد یادآوری' : 'ارسال اعلان یادآوری'}
                  </button>
                </div>
              )}

              {request.status !== 'در حال اجاره' &&
                request.status !== 'تایید شده' &&
                request.status !== 'در انتظار تایید' &&
                request.extensionStatus !== 'pending' && (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    امکان ارسال یادآوری یا درخواست تمدید در وضعیت «{request.status}» فعال نیست.
                  </p>
                )}
            </div>
          )}

          {/* TWO-WAY RENTER RATING TAB */}
          {tab === 'rating' && role === 'owner' && (
            request.renterReviewed ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 font-semibold">
                امتیاز و ارزیابی شما برای این اجاره‌گیرنده قبلاً ثبت شده است.
              </div>
            ) : (
              <form onSubmit={handleSubmitRenterReview} className="space-y-4 text-xs">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  امتیاز شما به خوش‌قولی و سلامت تحویل اجاره‌گیرنده در پروفایل او ثبت می‌شود تا سایر مالکان در معاملات بعدی تصمیم مطمئن‌تری بگیرند.
                </p>

                <div className="space-y-1.5">
                  <span className="font-semibold block">امتیاز کلی</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() => setRatingScore(score)}
                        className="p-1 cursor-pointer"
                        aria-label={`${toPersianDigits(score)} ستاره`}
                      >
                        <Star
                          className={`w-6 h-6 ${
                            score <= ratingScore
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 p-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onTimeReturn}
                      onChange={(e) => setOnTimeReturn(e.target.checked)}
                      className="w-4 h-4 accent-[#14B8A6]"
                    />
                    <span>تحویل در موعد مقرر انجام شد</span>
                  </label>
                  <label className="flex items-center gap-2 p-3 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={itemConditionOk}
                      onChange={(e) => setItemConditionOk(e.target.checked)}
                      className="w-4 h-4 accent-[#14B8A6]"
                    />
                    <span>کالا/ملک سالم بازگردانده شد</span>
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="font-semibold">توضیح کوتاه (اختیاری)</span>
                  <textarea
                    rows={3}
                    value={ratingComment}
                    onChange={(e) => setRatingComment(e.target.value)}
                    placeholder="تجربه همکاری با این اجاره‌گیرنده..."
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'در حال ثبت...' : 'ثبت امتیاز اجاره‌گیرنده'}
                  </button>
                </div>
              </form>
            )
          )}
        </div>
      </div>
    </div>
  );
};
