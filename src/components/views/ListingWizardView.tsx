import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  MapPin,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { CATEGORIES, CITIES } from '../../data/mockData';
import type { CategoryId, Listing, ListingDraft, ProductCondition } from '../../types/marketplace';
import { formatToman, toPersianDigits } from '../../utils/format';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ListingMedia } from '../ui/ListingMedia';

interface ListingWizardViewProps {
  onPublish: (newListing: Listing) => void;
  onCancel: () => void;
  compactMobile?: boolean;
}

const DRAFT_STORAGE_KEY = 'ejareh_listing_draft_v1';

const DEFAULT_DRAFT: ListingDraft = {
  categoryId: '',
  title: '',
  description: '',
  brand: '',
  model: '',
  condition: 'در حد نو',
  specs: [{ label: 'وزن / ابعاد', value: '' }],
  images: [],
  hasVideo: false,
  priceDaily: '650000',
  priceWeekly: '3800000',
  priceMonthly: '12000000',
  deposit: '5000000',
  minDays: '1',
  maxDays: '30',
  discountPercent: '10',
  city: 'تهران',
  neighborhood: 'سعادت‌آباد',
  address: '',
  mapPoint: { x: 48, y: 42 },
  deliveryAvailable: true,
  pickupAvailable: true,
  requiredDocs: 'کارت ملی هوشمند و شماره تماس معتبر',
  securityNotes: 'تنظیم صورت‌جلسه تحویل و بازگشت کالا',
  cancellationPolicy: 'لغو رایگان تا ۲۴ ساعت قبل از شروع بازه',
  specialConditions: '',
};

const STEPS = [
  'انتخاب دسته‌بندی',
  'مشخصات کالا',
  'تصاویر و ویدیو',
  'قیمت‌گذاری و ودیعه',
  'مکان و تحویل',
  'قوانین اجاره',
  'پیش‌نمایش و انتشار',
];

export const ListingWizardView: React.FC<ListingWizardViewProps> = ({
  onPublish,
  onCancel,
  compactMobile = false,
}) => {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ListingDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (saved) return { ...DEFAULT_DRAFT, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_DRAFT;
  });
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [draftSavedMsg, setDraftSavedMsg] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateDraft = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrorMsg('');
  };

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
      setDraftSavedMsg(true);
      setTimeout(() => setDraftSavedMsg(false), 2500);
    } catch {
      setErrorMsg('ذخیره پیش‌نویس در مرورگر انجام نشد.');
    }
  };

  const processFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const urls = Array.from(files).map((file) => URL.createObjectURL(file));
    setUploadProgress(20);
    setTimeout(() => setUploadProgress(65), 180);
    setTimeout(() => {
      updateDraft('images', [...draft.images, ...urls]);
      setUploadProgress(100);
      setTimeout(() => setUploadProgress(null), 450);
    }, 380);
  };

  const moveImage = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draft.images.length) return;
    const copy = [...draft.images];
    [copy[index], copy[nextIdx]] = [copy[nextIdx], copy[index]];
    updateDraft('images', copy);
  };

  const removeImage = (index: number) => {
    updateDraft(
      'images',
      draft.images.filter((_, i) => i !== index)
    );
  };

  const validateStep = () => {
    if (step === 0 && !draft.categoryId) {
      setErrorMsg('لطفاً یک دسته‌بندی را انتخاب کنید.');
      return false;
    }
    if (step === 1 && (!draft.title.trim() || draft.title.trim().length < 4)) {
      setErrorMsg('لطفاً عنوان مشخص و مناسبی برای کالا وارد کنید.');
      return false;
    }
    if (step === 3 && (!Number(draft.priceDaily) || Number(draft.priceDaily) <= 0)) {
      setErrorMsg('مبلغ اجاره روزانه باید عددی مثبت به تومان باشد.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handlePublish = () => {
    const categoryId = (draft.categoryId || 'other') as CategoryId;
    const newListing: Listing = {
      id: `lst-user-${Date.now()}`,
      title: draft.title.trim() || 'کالای جدید ثبت‌شده',
      categoryId,
      city: draft.city || 'تهران',
      neighborhood: draft.neighborhood.trim() || 'مرکز شهر',
      priceDaily: Math.max(10000, Number(draft.priceDaily) || 500000),
      priceWeekly: Number(draft.priceWeekly) || undefined,
      priceMonthly: Number(draft.priceMonthly) || undefined,
      deposit: Math.max(0, Number(draft.deposit) || 0),
      minDays: Math.max(1, Number(draft.minDays) || 1),
      maxDays: Math.max(1, Number(draft.maxDays) || 30),
      condition: draft.condition,
      brand: draft.brand.trim() || undefined,
      model: draft.model.trim() || undefined,
      description:
        draft.description.trim() ||
        'این آگهی از طریق فرم چندمرحله‌ای ثبت کالا در نسخه پیش‌نمایش ایجاد شده است.',
      specs: draft.specs.filter((s) => s.label.trim() && s.value.trim()),
      rules: [
        draft.requiredDocs,
        draft.securityNotes,
        ...(draft.specialConditions.trim() ? [draft.specialConditions.trim()] : []),
      ],
      deliveryAvailable: draft.deliveryAvailable,
      pickupAvailable: draft.pickupAvailable,
      images: draft.images,
      hasVideo: draft.hasVideo,
      artType:
        categoryId === 'cameras'
          ? 'camera'
          : categoryId === 'vehicles'
          ? 'vehicle'
          : categoryId === 'tools'
          ? 'drill'
          : categoryId === 'real-estate'
          ? 'villa'
          : categoryId === 'electronics'
          ? 'laptop'
          : categoryId === 'events'
          ? 'speaker'
          : categoryId === 'office'
          ? 'projector'
          : categoryId === 'home-appliances'
          ? 'espresso'
          : 'tent',
      ownerId: 'owner-4', // Unverified demo owner so prototype never falsely claims verification
      rating: 5.0,
      reviewCount: 0,
      postedAgo: 'همین الان',
      isNew: true,
      featured: false,
      recommended: false,
      photoCount: draft.images.length || 1,
      cancellationPolicy: draft.cancellationPolicy,
      requiredDocs: draft.requiredDocs,
      reviews: [],
      unavailableDays: [],
    };
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    onPublish(newListing);
  };

  return (
    <div className={`max-w-4xl mx-auto ${compactMobile ? 'px-4 py-4 pb-20' : 'px-4 sm:px-6 lg:px-8 py-8 pb-16'} space-y-6`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
            مرحله {toPersianDigits(step + 1)} از {toPersianDigits(STEPS.length)}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">{STEPS[step]}</h1>
        </div>

        <div className="flex items-center gap-2">
          {draftSavedMsg && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              پیش‌نویس ذخیره شد
            </span>
          )}
          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] text-xs font-semibold hover:border-[#14B8A6] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>ذخیره پیش‌نویس</span>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-[#14B8A6] transition-all duration-300"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>
        <div className="hidden sm:flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => idx < step && setStep(idx)}
              className={`${idx === step ? 'text-[#0F766E] dark:text-[#2DD4BF] font-bold' : idx < step ? 'cursor-pointer hover:text-slate-800 dark:hover:text-slate-200' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Step Card */}
      <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-7 space-y-6">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-medium text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* STEP 1: Category */}
        {step === 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {CATEGORIES.map((cat) => {
              const selected = draft.categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => updateDraft('categoryId', cat.id)}
                  className={`flex items-center gap-3 p-4 rounded-2xl border text-right transition-all cursor-pointer ${
                    selected
                      ? 'border-[#14B8A6] bg-teal-50/70 dark:bg-teal-950/40 text-[#0F766E] dark:text-[#2DD4BF]'
                      : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-slate-400'
                  }`}
                >
                  <CategoryIcon name={cat.iconName} className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-semibold">{cat.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* STEP 2: Product Information */}
        {step === 1 && (
          <div className="space-y-5 text-sm">
            <label className="block space-y-1.5">
              <span className="font-semibold">عنوان آگهی *</span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft('title', e.target.value)}
                placeholder="مثال: دوربین عکاسی Canon EOS R6 با لنز ۲۴-۱۰۵"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold">توضیحات کامل کالا</span>
              <textarea
                rows={4}
                value={draft.description}
                onChange={(e) => updateDraft('description', e.target.value)}
                placeholder="وضعیت ظاهری، لوازم جانبی همراه، کاربردهای مناسب و نکات مهم..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="font-semibold">برند</span>
                <input
                  type="text"
                  value={draft.brand}
                  onChange={(e) => updateDraft('brand', e.target.value)}
                  placeholder="مثال: Canon"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="font-semibold">مدل</span>
                <input
                  type="text"
                  value={draft.model}
                  onChange={(e) => updateDraft('model', e.target.value)}
                  placeholder="مثال: EOS R6"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="font-semibold">وضعیت کالا</span>
                <select
                  value={draft.condition}
                  onChange={(e) => updateDraft('condition', e.target.value as ProductCondition)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                >
                  <option value="نو">نو</option>
                  <option value="در حد نو">در حد نو</option>
                  <option value="کارکرده تمیز">کارکرده تمیز</option>
                  <option value="خوب">خوب</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">مشخصات فنی</span>
                <button
                  type="button"
                  onClick={() => updateDraft('specs', [...draft.specs, { label: '', value: '' }])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن ویژگی</span>
                </button>
              </div>
              {draft.specs.map((spec, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={spec.label}
                    onChange={(e) => {
                      const next = [...draft.specs];
                      next[idx] = { ...next[idx], label: e.target.value };
                      updateDraft('specs', next);
                    }}
                    placeholder="نام ویژگی (مثلاً وزن)"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) => {
                      const next = [...draft.specs];
                      next[idx] = { ...next[idx], value: e.target.value };
                      updateDraft('specs', next);
                    }}
                    placeholder="مقدار (مثلاً ۶۸۰ گرم)"
                    className="h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 3: Media Upload */}
        {step === 2 && (
          <div className="space-y-5">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                processFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-[#CBD5E1] dark:border-[#334155] hover:border-[#14B8A6] rounded-2xl p-8 text-center space-y-3 cursor-pointer transition-colors"
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => processFiles(e.target.files)}
              />
              <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] mx-auto flex items-center justify-center">
                <ImagePlus className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold">تصاویر کالا را اینجا رها کنید یا کلیک کنید</p>
                <p className="text-xs text-slate-500 mt-1">
                  پیش‌نمایش تصاویر مستقیماً در مرورگر نمایش داده می‌شود (بدون آپلود به سرور)
                </p>
              </div>
            </div>

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span>در حال آماده‌سازی پیش‌نمایش تصاویر...</span>
                  <span className="tabular-nums">{toPersianDigits(uploadProgress)}٪</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-[#14B8A6] transition-all duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {draft.images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {draft.images.map((url, idx) => (
                  <div
                    key={url + idx}
                    className="rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden bg-slate-50 dark:bg-slate-900"
                  >
                    <div className="aspect-[4/3] relative">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-semibold">
                          کاور اصلی
                        </span>
                      )}
                    </div>
                    <div className="p-2 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="جابه‌جایی به راست"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === draft.images.length - 1}
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                          title="جابه‌جایی به چپ"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="حذف تصویر"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <label className="flex items-center gap-2.5 text-sm cursor-pointer pt-2">
              <input
                type="checkbox"
                checked={draft.hasVideo}
                onChange={(e) => updateDraft('hasVideo', e.target.checked)}
                className="w-4 h-4 accent-[#14B8A6]"
              />
              <span>این کالا ویدیوی معرفی کوتاه دارد (اختیاری)</span>
            </label>
          </div>
        )}

        {/* STEP 4: Pricing */}
        {step === 3 && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="font-semibold">اجاره روزانه (تومان) *</span>
                <input
                  type="number"
                  value={draft.priceDaily}
                  onChange={(e) => updateDraft('priceDaily', e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
                <span className="text-xs text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                  {formatToman(Number(draft.priceDaily) || 0)}
                </span>
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">ودیعه قابل بازگشت (تومان)</span>
                <input
                  type="number"
                  value={draft.deposit}
                  onChange={(e) => updateDraft('deposit', e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatToman(Number(draft.deposit) || 0)}
                </span>
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">اجاره هفتگی (اختیاری · تومان)</span>
                <input
                  type="number"
                  value={draft.priceWeekly}
                  onChange={(e) => updateDraft('priceWeekly', e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">اجاره ماهانه (اختیاری · تومان)</span>
                <input
                  type="number"
                  value={draft.priceMonthly}
                  onChange={(e) => updateDraft('priceMonthly', e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">حداقل روز</span>
                <input
                  type="number"
                  min={1}
                  value={draft.minDays}
                  onChange={(e) => updateDraft('minDays', e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">حداکثر روز</span>
                <input
                  type="number"
                  min={1}
                  value={draft.maxDays}
                  onChange={(e) => updateDraft('maxDays', e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">تخفیف مدت (٪)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={draft.discountPercent}
                  onChange={(e) => updateDraft('discountPercent', e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
                />
              </label>
            </div>
          </div>
        )}

        {/* STEP 5: Location & Delivery */}
        {step === 4 && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="font-semibold">شهر</span>
                <select
                  value={draft.city}
                  onChange={(e) => updateDraft('city', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                >
                  {CITIES.filter((c) => c !== 'همه شهرها').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5">
                <span className="font-semibold">محله</span>
                <input
                  type="text"
                  value={draft.neighborhood}
                  onChange={(e) => updateDraft('neighborhood', e.target.value)}
                  placeholder="مثال: سعادت‌آباد"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="font-semibold">نشانی تقریبی (فقط پس از تایید رزرو نمایش داده می‌شود)</span>
              <input
                type="text"
                value={draft.address}
                onChange={(e) => updateDraft('address', e.target.value)}
                placeholder="مثال: بلوار فرهنگ، محدوده میدان کاج"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>

            {/* Interactive Map Area Selector (Prototype SVG grid) */}
            <div className="space-y-2">
              <span className="font-semibold text-xs text-slate-500">
                موقعیت روی نقشه (برای انتخاب نقطه کلیک کنید)
              </span>
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
                  const y = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
                  updateDraft('mapPoint', { x, y });
                }}
                className="relative h-48 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden cursor-crosshair"
              >
                <svg className="absolute inset-0 w-full h-full opacity-40 text-slate-400 dark:text-slate-700">
                  <defs>
                    <pattern id="mapgrid" width="32" height="32" patternUnits="userSpaceOnUse">
                      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#mapgrid)" />
                  <path d="M 0 90 Q 180 60 360 110 T 720 80" fill="none" stroke="#14B8A6" strokeWidth="3" opacity="0.45" />
                </svg>
                <div
                  style={{ left: `${draft.mapPoint.x}%`, top: `${draft.mapPoint.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-full text-[#0F766E] dark:text-[#2DD4BF] pointer-events-none"
                >
                  <MapPin className="w-8 h-8 fill-teal-500/20" />
                </div>
                <span className="absolute bottom-2.5 right-3 px-2.5 py-1 rounded-lg bg-white/90 dark:bg-slate-800/90 text-[11px] font-medium">
                  {draft.city} · {draft.neighborhood || 'انتخاب محدوده'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.pickupAvailable}
                  onChange={(e) => updateDraft('pickupAvailable', e.target.checked)}
                  className="w-4 h-4 accent-[#14B8A6]"
                />
                <span>امکان تحویل حضوری</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.deliveryAvailable}
                  onChange={(e) => updateDraft('deliveryAvailable', e.target.checked)}
                  className="w-4 h-4 accent-[#14B8A6]"
                />
                <span>امکان ارسال با پیک</span>
              </label>
            </div>
          </div>
        )}

        {/* STEP 6: Rental Rules */}
        {step === 5 && (
          <div className="space-y-4 text-sm">
            <label className="block space-y-1.5">
              <span className="font-semibold">مدارک مورد نیاز هنگام تحویل</span>
              <input
                type="text"
                value={draft.requiredDocs}
                onChange={(e) => updateDraft('requiredDocs', e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="font-semibold">شرایط نگهداری و امنیت</span>
              <input
                type="text"
                value={draft.securityNotes}
                onChange={(e) => updateDraft('securityNotes', e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="font-semibold">سیاست لغو رزرو</span>
              <select
                value={draft.cancellationPolicy}
                onChange={(e) => updateDraft('cancellationPolicy', e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              >
                <option value="لغو رایگان تا ۱۲ ساعت قبل از تحویل">لغو رایگان تا ۱۲ ساعت قبل از تحویل</option>
                <option value="لغو رایگان تا ۲۴ ساعت قبل از شروع بازه">لغو رایگان تا ۲۴ ساعت قبل از شروع بازه</option>
                <option value="لغو رایگان تا ۴۸ ساعت قبل از شروع بازه">لغو رایگان تا ۴۸ ساعت قبل از شروع بازه</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="font-semibold">شرایط ویژه (اختیاری)</span>
              <textarea
                rows={3}
                value={draft.specialConditions}
                onChange={(e) => updateDraft('specialConditions', e.target.value)}
                placeholder="مثال: تحویل در روزهای پنج‌شنبه و جمعه با هماهنگی قبلی..."
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>
          </div>
        )}

        {/* STEP 7: Preview & Publish */}
        {step === 6 && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] overflow-hidden">
              <div className="aspect-[16/9] max-h-72 w-full">
                <ListingMedia
                  src={draft.images[0]}
                  alt={draft.title || 'پیش‌نمایش آگهی'}
                  artType={draft.categoryId === 'cameras' ? 'camera' : draft.categoryId === 'tools' ? 'drill' : 'laptop'}
                  className="w-full h-full"
                />
              </div>
              <div className="p-5 space-y-3">
                <div className="text-xs text-slate-500">
                  {draft.city}، {draft.neighborhood} · وضعیت: {draft.condition}
                </div>
                <h2 className="text-xl font-bold">{draft.title || 'بدون عنوان'}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {draft.description || 'توضیحات تکمیلی درج نشده است.'}
                </p>
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 block">اجاره روزانه</span>
                    <strong className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {formatToman(Number(draft.priceDaily) || 0)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">ودیعه قابل بازگشت</span>
                    <strong className="tabular-nums">{formatToman(Number(draft.deposit) || 0)}</strong>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              با انتشار این آگهی، کالا به صورت موقت در فهرست همین نسخه پیش‌نمایش اضافه شده و در
              داشبورد و صفحه جستجو قابل مشاهده خواهد بود.
            </p>
          </div>
        )}
      </div>

      {/* Navigation Buttons */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => (step === 0 ? onCancel() : setStep((s) => s - 1))}
          className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl border border-[#CBD5E1] dark:border-[#334155] text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>{step === 0 ? 'انصراف' : 'مرحله قبل'}</span>
        </button>

        {step < STEPS.length - 1 ? (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-bold cursor-pointer"
          >
            <span>مرحله بعد</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-bold cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>انتشار آگهی</span>
          </button>
        )}
      </div>
    </div>
  );
};
