import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Info,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getCityInfo, IRAN_CITIES, IRAN_PROVINCES } from '../../constants/iranCities';
import { IranMapPicker } from '../map/IranMapPicker';
import type {
  Category,
  CategoryId,
  Listing,
  ListingDraft,
  MonetizationSettings,
  ProductCondition,
} from '../../types/marketplace';
import {
  formatPersianCurrencyInput,
  formatToman,
  getListingRegistrationFee,
  LISTING_REGISTRATION_FEES,
  parsePersianNumberInput,
  toPersianDigits,
} from '../../utils/format';
import {
  compressImageToDataUrl,
  LISTING_IMAGE_STANDARD,
  readImageDimensions,
  validateListingImageSize,
} from '../../utils/image';
import { resolveListingSpecProfile } from '../../utils/listingSpecTemplates';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ListingMedia } from '../ui/ListingMedia';

interface ListingWizardViewProps {
  categories: Category[];
  monetizationSettings?: MonetizationSettings | null;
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
  specs: [],
  images: [],
  hasVideo: false,
  priceDaily: '650000',
  priceWeekly: '3800000',
  priceMonthly: '12000000',
  priceYearly: '',
  realEstateType: 'short_stay',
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
  guaranteeType: 'کارت ملی هوشمند و ودیعه توافقی',
  lateFeeMultiplier: '1.5',
  itemDeclaredValue: '',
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
  categories,
  monetizationSettings = null,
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
  const [customSpecLabel, setCustomSpecLabel] = useState('');
  const [customSpecValue, setCustomSpecValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeProfile = React.useMemo(
    () => resolveListingSpecProfile(draft.categoryId, draft.title),
    [draft.categoryId, draft.title]
  );

  const specHintMap = React.useMemo(() => {
    const map = new Map<string, { placeholder: string; hint: string }>();
    for (const s of activeProfile.suggestedSpecs) {
      map.set(s.label.trim(), { placeholder: s.placeholder, hint: s.hint });
    }
    return map;
  }, [activeProfile]);

  const missingSuggestedSpecs = React.useMemo(() => {
    const existing = new Set(draft.specs.map((s) => s.label.trim()).filter(Boolean));
    return activeProfile.suggestedSpecs.filter((s) => !existing.has(s.label.trim()));
  }, [activeProfile, draft.specs]);

  const updateDraft = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setErrorMsg('');
  };

  const handleSelectCategory = (nextCategoryId: CategoryId) => {
    const nextProfile = resolveListingSpecProfile(nextCategoryId, draft.title);
    const hasTypedValues = draft.specs.some((s) => s.value.trim().length > 0);
    setDraft((prev) => ({
      ...prev,
      categoryId: nextCategoryId,
      specs: hasTypedValues
        ? prev.specs
        : nextProfile.suggestedSpecs
            .slice(0, nextProfile.defaultSpecCount)
            .map((s) => ({ label: s.label, value: '' })),
    }));
    setErrorMsg('');
  };

  const handleApplySuggestedSpecs = () => {
    const existing = new Set(draft.specs.map((s) => s.label.trim()).filter(Boolean));
    const additions = activeProfile.suggestedSpecs
      .filter((s) => !existing.has(s.label.trim()))
      .map((s) => ({ label: s.label, value: '' }));
    if (additions.length === 0) return;
    const cleanedExisting = draft.specs.filter((s) => s.label.trim() || s.value.trim());
    updateDraft('specs', [...cleanedExisting, ...additions]);
  };

  const handleAddSingleSuggested = (label: string) => {
    const exists = draft.specs.some((s) => s.label.trim() === label.trim());
    if (exists) return;
    const cleanedExisting = draft.specs.filter((s) => s.label.trim() || s.value.trim());
    updateDraft('specs', [...cleanedExisting, { label, value: '' }]);
  };

  const handleAddCustomSpec = () => {
    const label = customSpecLabel.trim();
    const value = customSpecValue.trim();
    if (!label) {
      setErrorMsg('ابتدا نام ویژگی دلخواه را وارد کنید.');
      return;
    }
    const cleanedExisting = draft.specs.filter((s) => s.label.trim() || s.value.trim());
    updateDraft('specs', [...cleanedExisting, { label, value }]);
    setCustomSpecLabel('');
    setCustomSpecValue('');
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

  const processFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    const resetFileInput = () => {
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    const selected = Array.from(files).slice(0, Math.max(0, 6 - draft.images.length));
    if (selected.length === 0) {
      setErrorMsg('حداکثر ۶ تصویر برای هر آگهی قابل ثبت است.');
      resetFileInput();
      return;
    }

    // Standard-size gate: only 100×80-ratio images at >= the minimum
    // resolution are accepted; everything else is reported and blocked.
    const accepted: File[] = [];
    const rejected: string[] = [];
    for (const file of selected) {
      if (!file.type.startsWith('image/')) {
        rejected.push(`فایل «${file.name}» تصویر نیست و اضافه نشد.`);
        continue;
      }
      try {
        const { width, height } = await readImageDimensions(file);
        const issue = validateListingImageSize(file.name, width, height);
        if (issue) {
          rejected.push(issue);
        } else {
          accepted.push(file);
        }
      } catch {
        rejected.push(`خواندن ابعاد فایل «${file.name}» ناموفق بود و اضافه نشد.`);
      }
    }
    if (rejected.length > 0) {
      setErrorMsg(rejected.join('\n'));
    }
    if (accepted.length === 0) {
      resetFileInput();
      return;
    }

    setUploadProgress(15);
    try {
      const encoded: string[] = [];
      for (let i = 0; i < accepted.length; i += 1) {
        const dataUrl = await compressImageToDataUrl(accepted[i], 960, 0.78);
        encoded.push(dataUrl);
        setUploadProgress(Math.round(((i + 1) / accepted.length) * 95));
      }
      updateDraft('images', [...draft.images, ...encoded]);
      setUploadProgress(100);
      setTimeout(() => setUploadProgress(null), 400);
    } catch (err) {
      setUploadProgress(null);
      setErrorMsg(err instanceof Error ? err.message : 'پردازش تصویر ناموفق بود.');
    } finally {
      resetFileInput();
    }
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

  const isRealEstate = draft.categoryId === 'real-estate';
  const isLongTerm = isRealEstate && draft.realEstateType === 'long_term';
  const registrationFee = isLongTerm
    ? monetizationSettings?.longTermListingFee ?? LISTING_REGISTRATION_FEES.longTermProperty
    : isRealEstate
    ? monetizationSettings?.shortStayListingFee ?? LISTING_REGISTRATION_FEES.shortStayProperty
    : monetizationSettings?.itemListingFee ??
      getListingRegistrationFee({
        categoryId: draft.categoryId || undefined,
        title: draft.title,
        description: draft.description,
      });

  const monthlyNumeric = Math.max(0, Number(draft.priceMonthly) || 0);
  const yearlyDisplay =
    Number(draft.priceYearly) > 0 ? Number(draft.priceYearly) : monthlyNumeric * 12;

  const validateStep = () => {
    if (step === 0 && !draft.categoryId) {
      setErrorMsg('لطفاً یک دسته‌بندی را انتخاب کنید.');
      return false;
    }
    if (step === 1 && (!draft.title.trim() || draft.title.trim().length < 4)) {
      setErrorMsg('لطفاً عنوان مشخص و مناسبی برای کالا وارد کنید.');
      return false;
    }
    if (step === 3) {
      if (isLongTerm) {
        if (!Number(draft.priceMonthly) || Number(draft.priceMonthly) <= 0) {
          setErrorMsg('مبلغ اجاره ماهانه ملک باید عددی مثبت به تومان باشد.');
          return false;
        }
      } else if (!Number(draft.priceDaily) || Number(draft.priceDaily) <= 0) {
        setErrorMsg('مبلغ اجاره روزانه باید عددی مثبت به تومان باشد.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handlePublish = () => {
    const categoryId = (draft.categoryId || 'other') as CategoryId;
    const baseSpecs = draft.specs.filter(
      (s) => s.label.trim() && s.value.trim() && s.label.trim() !== 'مدل قیمت‌گذاری'
    );
    const enrichedSpecs = isRealEstate
      ? [
          ...baseSpecs,
          {
            label: 'مدل قیمت‌گذاری',
            value: isLongTerm
              ? 'ماهانه / سالانه (بیش از ۱۲ ماه سالانه)'
              : 'روزانه (اقامت کوتاه‌مدت)',
          },
        ]
      : baseSpecs;

    const computedMonthly = isLongTerm
      ? Math.max(100000, Number(draft.priceMonthly) || 12000000)
      : Number(draft.priceMonthly) || undefined;
    const computedDaily = isLongTerm
      ? Math.max(10000, Math.round((computedMonthly ?? 12000000) / 30))
      : Math.max(10000, Number(draft.priceDaily) || 500000);

    const cityCoords = getCityInfo(draft.city || 'تهران');
    const newListing: Listing = {
      id: `lst-user-${Date.now()}`,
      title: draft.title.trim() || 'کالای جدید ثبت‌شده',
      categoryId,
      city: draft.city || 'تهران',
      neighborhood: draft.neighborhood.trim() || 'مرکز شهر',
      latitude: typeof draft.latitude === 'number' ? draft.latitude : cityCoords.lat,
      longitude: typeof draft.longitude === 'number' ? draft.longitude : cityCoords.lng,
      priceDaily: computedDaily,
      priceWeekly: isLongTerm ? undefined : Number(draft.priceWeekly) || undefined,
      priceMonthly: computedMonthly,
      deposit: Math.max(0, Number(draft.deposit) || 0),
      minDays: isLongTerm ? Math.max(30, Number(draft.minDays) || 30) : Math.max(1, Number(draft.minDays) || 1),
      maxDays: Math.max(1, Number(draft.maxDays) || (isLongTerm ? 730 : 30)),
      condition: draft.condition,
      brand: draft.brand.trim() || undefined,
      model: draft.model.trim() || undefined,
      description:
        draft.description.trim() ||
        'آگهی ثبت‌شده با شرایط و مشخصات کامل در سامانه اجاره.',
      specs: enrichedSpecs,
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
      guaranteeType: draft.guaranteeType?.trim() || undefined,
      lateFeeMultiplier: Number(draft.lateFeeMultiplier) > 0 ? Number(draft.lateFeeMultiplier) : undefined,
      itemDeclaredValue: Number(draft.itemDeclaredValue) > 0 ? Number(draft.itemDeclaredValue) : undefined,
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
          <div className="whitespace-pre-line p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-medium leading-relaxed text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* STEP 1: Category */}
        {step === 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {categories.map((cat) => {
              const selected = draft.categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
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

        {/* STEP 2: Product Information (Category & Title Adaptive) */}
        {step === 1 && (
          <div className="space-y-5 text-sm">
            {/* Smart Guidance Banner */}
            <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900 bg-teal-50/70 dark:bg-teal-950/30 p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#0F766E]/10 dark:bg-[#14B8A6]/15 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                    {activeProfile.guidanceTitle}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-teal-200/70 dark:border-teal-800 text-slate-600 dark:text-slate-300 font-medium">
                    الگوی فعال: {activeProfile.profileLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeProfile.guidanceText}
                </p>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="font-semibold">عنوان آگهی *</span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft('title', e.target.value)}
                placeholder={activeProfile.titlePlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
              <span className="block text-[11px] text-slate-500">
                با نوشتن دقیق نام کالا (مثلاً «ویلا»، «لنز»، «اسپیکر»، «پهپاد»، «اسکوتر» یا «چادر»)، مشخصات پیشنهادی پایین صفحه به‌طور هوشمند متناسب با آن تغییر می‌کند.
              </span>
            </label>

            <label className="block space-y-1.5">
              <span className="font-semibold">توضیحات کامل کالا</span>
              <textarea
                rows={4}
                value={draft.description}
                onChange={(e) => updateDraft('description', e.target.value)}
                placeholder={activeProfile.descriptionPlaceholder}
                className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </label>

            <div
              className={`grid grid-cols-1 gap-4 ${
                activeProfile.showBrandModel ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
              }`}
            >
              {activeProfile.showBrandModel && (
                <>
                  <label className="block space-y-1.5">
                    <span className="font-semibold">{activeProfile.brandLabel}</span>
                    <input
                      type="text"
                      value={draft.brand}
                      onChange={(e) => updateDraft('brand', e.target.value)}
                      placeholder={activeProfile.brandPlaceholder}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="font-semibold">{activeProfile.modelLabel}</span>
                    <input
                      type="text"
                      value={draft.model}
                      onChange={(e) => updateDraft('model', e.target.value)}
                      placeholder={activeProfile.modelPlaceholder}
                      className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                    />
                  </label>
                </>
              )}
              <label className="block space-y-1.5">
                <span className="font-semibold">{activeProfile.conditionLabel}</span>
                <select
                  value={draft.condition}
                  onChange={(e) => updateDraft('condition', e.target.value as ProductCondition)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                >
                  {activeProfile.conditionOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Dynamic Specifications Builder */}
            <div className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="font-bold block">مشخصات فنی و ویژگی‌های کالا</span>
                  <span className="text-[11px] text-slate-500">
                    هر فیلدی را که لازم ندارید حذف کنید، نام فیلدها را ویرایش کنید یا ویژگی دلخواه خودتان را بسازید.
                  </span>
                </div>
                {missingSuggestedSpecs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplySuggestedSpecs}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-100/70 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>افزودن همه فیلدهای پیشنهادی ({toPersianDigits(missingSuggestedSpecs.length)})</span>
                  </button>
                )}
              </div>

              {/* Quick-add suggested field chips */}
              {missingSuggestedSpecs.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-500 ml-1">افزودن سریع:</span>
                  {missingSuggestedSpecs.map((sug) => (
                    <button
                      key={sug.label}
                      type="button"
                      onClick={() => handleAddSingleSuggested(sug.label)}
                      title={sug.hint}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 border border-transparent hover:border-[#14B8A6]/60 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>{sug.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Existing spec rows with hints and delete */}
              <div className="space-y-2.5">
                {draft.specs.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-dashed border-[#CBD5E1] dark:border-[#334155] text-xs text-slate-500 text-center">
                    هنوز مشخصه‌ای اضافه نشده است. از دکمه‌های بالا انتخاب کنید یا از کادر پایین ویژگی دلخواه بنویسید.
                  </div>
                ) : (
                  draft.specs.map((spec, idx) => {
                    const meta = specHintMap.get(spec.label.trim());
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-900/70 border border-[#E2E8F0] dark:border-[#1E293B] space-y-1.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-5">
                            <input
                              type="text"
                              value={spec.label}
                              onChange={(e) => {
                                const next = [...draft.specs];
                                next[idx] = { ...next[idx], label: e.target.value };
                                updateDraft('specs', next);
                              }}
                              placeholder="نام مشخصه (مثلاً جنس، ابعاد، سال ساخت)"
                              aria-label="نام مشخصه"
                              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-xs font-semibold"
                            />
                          </div>
                          <div className="sm:col-span-6">
                            <input
                              type="text"
                              value={spec.value}
                              onChange={(e) => {
                                const next = [...draft.specs];
                                next[idx] = { ...next[idx], value: e.target.value };
                                updateDraft('specs', next);
                              }}
                              placeholder={meta?.placeholder ?? 'مقدار یا توضیح کوتاه را بنویسید...'}
                              aria-label="مقدار مشخصه"
                              className="w-full h-10 px-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-xs"
                            />
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft(
                                  'specs',
                                  draft.specs.filter((_, i) => i !== idx)
                                )
                              }
                              title="حذف این مشخصه"
                              aria-label="حذف این مشخصه"
                              className="h-9 w-9 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {meta?.hint && (
                          <div className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pr-1">
                            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0F766E]/80 dark:text-[#2DD4BF]/80" />
                            <span>{meta.hint}</span>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Custom Specification Row */}
              <div className="rounded-xl border border-dashed border-[#14B8A6]/60 bg-teal-50/35 dark:bg-teal-950/20 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF] flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن ویژگی دلخواه (اگر مشخصه مدنظر شما در بالا نیست)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={customSpecLabel}
                    onChange={(e) => setCustomSpecLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomSpec();
                      }
                    }}
                    placeholder="نام ویژگی (مثلاً رنگ، جنس بدنه، گارانتی، تعداد)"
                    className="sm:col-span-5 h-10 px-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-xs"
                  />
                  <input
                    type="text"
                    value={customSpecValue}
                    onChange={(e) => setCustomSpecValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomSpec();
                      }
                    }}
                    placeholder="مقدار ویژگی (مثلاً مشکی مات / استیل ضدزنگ)"
                    className="sm:col-span-5 h-10 px-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSpec}
                    className="sm:col-span-2 h-10 px-3 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>افزودن</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  راهنما: می‌توانید هر تعداد مشخصه سفارشی اضافه کنید؛ فقط ویژگی‌هایی که هم نام و هم مقدار داشته باشند در آگهی نمایش داده می‌شوند.
                </p>
              </div>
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
                  حداکثر ۶ تصویر (JPG، PNG یا WebP)؛ تصاویر به‌صورت خودکار بهینه‌سازی و ذخیره می‌شوند.
                </p>
                <div className="mx-auto mt-3 max-w-md rounded-xl border border-teal-100 bg-teal-50 px-3.5 py-2.5 dark:border-teal-900 dark:bg-teal-950/30">
                  <p className="flex items-start gap-1.5 text-right text-[11px] leading-relaxed text-teal-800 dark:text-teal-200">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <b>ابعاد استاندارد تصویر آگهی:</b> نسبت {toPersianDigits(LISTING_IMAGE_STANDARD.ratioWidth)}×
                      {toPersianDigits(LISTING_IMAGE_STANDARD.ratioHeight)} (۵ به ۴) با حداقل{' '}
                      {toPersianDigits(LISTING_IMAGE_STANDARD.minWidth)}×
                      {toPersianDigits(LISTING_IMAGE_STANDARD.minHeight)} پیکسل؛ ابعاد پیشنهادی ۱۲۵۰×۱۰۰۰ یا
                      ۱۵۰۰×۱۲۰۰ پیکسل. تصاویر با نسبت یا اندازه غیراستاندارد پذیرفته نمی‌شوند و باید پیش از
                      ثبت برش داده شوند.
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {uploadProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span>در حال بهینه‌سازی و آماده‌سازی تصاویر...</span>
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
                    <div className="aspect-[100/80] relative">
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
            {isRealEstate && (
              <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-sm">نوع ملک و مدل قیمت‌گذاری</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      updateDraft('realEstateType', 'short_stay');
                      updateDraft('minDays', '1');
                    }}
                    className={`p-3.5 rounded-xl border text-right space-y-1 transition-colors cursor-pointer ${
                      !isLongTerm
                        ? 'border-[#14B8A6] bg-teal-50/70 dark:bg-teal-950/35'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[#111827] dark:text-white">
                      سوئیت، اتاق یا ویلا (کوتاه‌مدت)
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      قیمت‌گذاری به صورت اجاره روزانه (با نرخ هفتگی/ماهانه اختیاری)
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      updateDraft('realEstateType', 'long_term');
                      updateDraft('minDays', '30');
                    }}
                    className={`p-3.5 rounded-xl border text-right space-y-1 transition-colors cursor-pointer ${
                      isLongTerm
                        ? 'border-[#14B8A6] bg-teal-50/70 dark:bg-teal-950/35'
                        : 'border-[#E2E8F0] dark:border-[#1E293B] hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-[#111827] dark:text-white">
                      خانه، آپارتمان، زمین و ملک بلندمدت
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      قیمت‌گذاری ماهانه · بیشتر از ۱۲ ماه به‌صورت سالانه محاسبه می‌شود
                    </div>
                  </button>
                </div>
              </div>
            )}

            {isLongTerm ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-semibold">اجاره ماهانه (تومان) *</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.priceMonthly)}
                    onChange={(e) => updateDraft('priceMonthly', parsePersianNumberInput(e.target.value))}
                    placeholder="۱۲٬۰۰۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  <span className="text-xs text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                    {formatToman(Number(draft.priceMonthly) || 0)}
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">ودیعه / رهن قابل بازگشت (تومان)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.deposit)}
                    onChange={(e) => updateDraft('deposit', parsePersianNumberInput(e.target.value))}
                    placeholder="۵٬۰۰۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatToman(Number(draft.deposit) || 0)}
                  </span>
                </label>

                <label className="block space-y-1.5 sm:col-span-2">
                  <span className="font-semibold">اجاره سالانه (بیش از ۱۲ ماه · اختیاری · تومان)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.priceYearly ?? '')}
                    onChange={(e) => updateDraft('priceYearly', parsePersianNumberInput(e.target.value))}
                    placeholder={formatPersianCurrencyInput(monthlyNumeric * 12)}
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    نرخ سالانه محاسبه‌شده: <strong className="text-[#111827] dark:text-white tabular-nums">{formatToman(yearlyDisplay)}</strong> · قراردادهای تا ۱۲ ماه با نرخ ماهانه و بیشتر از ۱۲ ماه به‌صورت سالانه محاسبه می‌شوند.
                  </span>
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-semibold">اجاره روزانه (تومان) *</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.priceDaily)}
                    onChange={(e) => updateDraft('priceDaily', parsePersianNumberInput(e.target.value))}
                    placeholder="۶۵۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  <span className="text-xs text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                    {formatToman(Number(draft.priceDaily) || 0)}
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">ودیعه قابل بازگشت (تومان)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.deposit)}
                    onChange={(e) => updateDraft('deposit', parsePersianNumberInput(e.target.value))}
                    placeholder="۵٬۰۰۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatToman(Number(draft.deposit) || 0)}
                  </span>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">اجاره هفتگی (اختیاری · تومان)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.priceWeekly)}
                    onChange={(e) => updateDraft('priceWeekly', parsePersianNumberInput(e.target.value))}
                    placeholder="۳٬۸۰۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  {Number(draft.priceWeekly) > 0 && (
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatToman(Number(draft.priceWeekly))}
                    </span>
                  )}
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">اجاره ماهانه (اختیاری · تومان)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={formatPersianCurrencyInput(draft.priceMonthly)}
                    onChange={(e) => updateDraft('priceMonthly', parsePersianNumberInput(e.target.value))}
                    placeholder="۱۲٬۰۰۰٬۰۰۰"
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                  />
                  {Number(draft.priceMonthly) > 0 && (
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatToman(Number(draft.priceMonthly))}
                    </span>
                  )}
                </label>
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block space-y-1">
                <span className="text-xs font-semibold">حداقل روز</span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={draft.minDays ? toPersianDigits(parsePersianNumberInput(draft.minDays)) : ''}
                  onChange={(e) => updateDraft('minDays', parsePersianNumberInput(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">حداکثر روز</span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={draft.maxDays ? toPersianDigits(parsePersianNumberInput(draft.maxDays)) : ''}
                  onChange={(e) => updateDraft('maxDays', parsePersianNumberInput(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold">تخفیف مدت (٪)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={draft.discountPercent ? toPersianDigits(parsePersianNumberInput(draft.discountPercent)) : ''}
                  onChange={(e) => {
                    const parsed = parsePersianNumberInput(e.target.value);
                    const clamped = parsed ? String(Math.min(50, Number(parsed))) : '';
                    updateDraft('discountPercent', clamped);
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left tabular-nums"
                />
              </label>
            </div>

            {/* Divar-style listing registration fee info */}
            <div className="p-4 rounded-xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/70 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                  تعرفه ثبت آگهی (پرداخت ثابت از اجاره‌دهنده)
                </span>
                <span className="font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums whitespace-nowrap">
                  {formatToman(registrationFee)}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                مدل درآمدی سایت مانند دیوار است: درآمد «اجاره» فقط از هزینه ثبت آگهی و ارتقا تأمین می‌شود و هیچ کارمزد یا درصدی از مبلغ اجاره یا ودیعه دریافت نمی‌شود.
                فقط اولین آگهی هر کاربر رایگان ثبت می‌شود و آگهی‌های بعدی مشمول هزینه ثابت ثبت هستند.
                {monetizationSettings?.requireAdminApproval !== false &&
                  ' پس از ثبت و (در صورت نیاز) پرداخت، آگهی بین ۱ تا ۲۴ ساعت از نظر تطابق با قوانین و ضوابط پلتفرم بررسی و سپس منتشر می‌شود.'}
                {' '}همچنین تمدید رایگان فقط یک بار و روی یکی از آگهی‌ها (حداکثر ۳۰ روز) ممکن است؛ هر تمدید حداکثر ۳۰ روز است و تمدیدهای بعدی، «پله»، «نردبان» و «فوری» مشمول هزینه هستند (پله در سال اول عضویت یک بار برای هر آگهی رایگان است).
              </p>
            </div>
          </div>
        )}

        {/* STEP 5: Location & Delivery */}
        {step === 4 && (() => {
          const activeCityInfo = getCityInfo(draft.city || 'تهران');
          const citiesInProvince = IRAN_CITIES.filter((c) => c.province === activeCityInfo.province);
          return (
            <div className="space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5">
                  <span className="font-semibold">استان</span>
                  <select
                    value={activeCityInfo.province}
                    onChange={(e) => {
                      const nextProvince = e.target.value;
                      const firstCity = IRAN_CITIES.find((c) => c.province === nextProvince);
                      if (firstCity) {
                        setDraft((prev) => ({
                          ...prev,
                          city: firstCity.name,
                          neighborhood: '',
                          latitude: firstCity.lat,
                          longitude: firstCity.lng,
                        }));
                      }
                    }}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  >
                    {IRAN_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="font-semibold">شهر</span>
                  <select
                    value={activeCityInfo.name}
                    onChange={(e) => {
                      const nextInfo = getCityInfo(e.target.value);
                      setDraft((prev) => ({
                        ...prev,
                        city: nextInfo.name,
                        neighborhood: '',
                        latitude: nextInfo.lat,
                        longitude: nextInfo.lng,
                      }));
                    }}
                    className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  >
                    {citiesInProvince.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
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
                    placeholder={
                      activeCityInfo.neighborhoods?.[0]
                        ? `مثال: ${activeCityInfo.neighborhoods[0]}`
                        : 'مثال: مرکز شهر'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                  />
                </label>
              </div>

              {activeCityInfo.neighborhoods && activeCityInfo.neighborhoods.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500">
                    محله‌های پرتردد {activeCityInfo.name} (انتخاب سریع):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCityInfo.neighborhoods.map((nb) => {
                      const selected = draft.neighborhood.trim() === nb;
                      return (
                        <button
                          key={nb}
                          type="button"
                          onClick={() => updateDraft('neighborhood', nb)}
                          className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                            selected
                              ? 'border-[#14B8A6] bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] font-bold'
                              : 'border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#14B8A6]'
                          }`}
                        >
                          {nb}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="font-semibold">نشانی تقریبی (فقط پس از تایید رزرو نمایش داده می‌شود)</span>
                <input
                  type="text"
                  value={draft.address}
                  onChange={(e) => updateDraft('address', e.target.value)}
                  placeholder="مثال: بلوار فرهنگ، محدوده میدان کاج"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
                />
              </label>

              {/* Real Interactive Map Selector (Leaflet + OpenStreetMap + GPS + Route Links) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-slate-600 dark:text-slate-300">
                    موقعیت روی نقشه (روی نقشه کلیک کنید، نشانگر را بکشید یا GPS را بزنید)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    دایره سبز محدوده تقریبی تحویل را نشان می‌دهد
                  </span>
                </div>
                <IranMapPicker
                  city={activeCityInfo.name}
                  neighborhood={draft.neighborhood}
                  lat={draft.latitude ?? activeCityInfo.lat}
                  lng={draft.longitude ?? activeCityInfo.lng}
                  autoLocateOnMount={draft.latitude === undefined}
                  heightClassName="h-72 sm:h-80"
                  onLocationChange={(loc) => {
                    setDraft((prev) => ({
                      ...prev,
                      latitude: loc.lat,
                      longitude: loc.lng,
                      ...(loc.detectedCity ? { city: loc.detectedCity } : {}),
                      ...(loc.detectedNeighborhood &&
                      (loc.source === 'gps' || loc.source === 'search' || !prev.neighborhood.trim())
                        ? { neighborhood: loc.detectedNeighborhood }
                        : {}),
                      ...(loc.detectedAddress &&
                      (loc.source === 'gps' || !prev.address.trim())
                        ? { address: loc.detectedAddress }
                        : {}),
                    }));
                  }}
                />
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
          );
        })()}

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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <label className="block space-y-1.5">
                <span className="font-semibold">نوع ضمانت (لایه امنیت)</span>
                <select
                  value={draft.guaranteeType || 'کارت ملی هوشمند و ودیعه توافقی'}
                  onChange={(e) => updateDraft('guaranteeType', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                >
                  <option value="کارت ملی هوشمند و ودیعه توافقی">کارت ملی هوشمند و ودیعه</option>
                  <option value="چک صیادی + کارت ملی">چک صیادی + کارت ملی</option>
                  <option value="سفته + قرارداد دیجیتال">سفته + قرارداد دیجیتال</option>
                  <option value="ضمانت حضوری بدون سفته">ضمانت حضوری</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">ضریب جریمه تأخیر روزانه</span>
                <select
                  value={draft.lateFeeMultiplier || '1.5'}
                  onChange={(e) => updateDraft('lateFeeMultiplier', e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                >
                  <option value="1">۱ برابر اجاره روزانه</option>
                  <option value="1.5">۱٫۵ برابر اجاره روزانه</option>
                  <option value="2">۲ برابر اجاره روزانه</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="font-semibold">ارزش کالا (اختیاری · تومان)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={formatPersianCurrencyInput(draft.itemDeclaredValue || '')}
                  onChange={(e) => updateDraft('itemDeclaredValue', parsePersianNumberInput(e.target.value))}
                  placeholder="مثال: ۴۵٬۰۰۰٬۰۰۰"
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6] text-left font-semibold tabular-nums"
                />
                {Number(draft.itemDeclaredValue) > 0 && (
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatToman(Number(draft.itemDeclaredValue))}
                  </span>
                )}
              </label>
            </div>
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
              <div className="aspect-[100/80] max-h-72 w-full">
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
                {draft.specs.some((s) => s.label.trim() && s.value.trim()) && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      مشخصات ثبت‌شده:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {draft.specs
                        .filter((s) => s.label.trim() && s.value.trim())
                        .map((s, idx) => (
                          <div
                            key={`${s.label}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900"
                          >
                            <span className="text-slate-500">{s.label}</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{s.value}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-sm">
                  <div>
                    <span className="text-xs text-slate-500 block">
                      {isLongTerm ? 'اجاره ماهانه' : 'اجاره روزانه'}
                    </span>
                    <strong className="text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {formatToman(isLongTerm ? monthlyNumeric : Number(draft.priceDaily) || 0)}
                    </strong>
                  </div>
                  {isLongTerm && (
                    <div>
                      <span className="text-xs text-slate-500 block">سالانه (بیش از ۱۲ ماه)</span>
                      <strong className="tabular-nums">{formatToman(yearlyDisplay)}</strong>
                    </div>
                  )}
                  <div>
                    <span className="text-xs text-slate-500 block">ودیعه قابل بازگشت</span>
                    <strong className="tabular-nums">{formatToman(Number(draft.deposit) || 0)}</strong>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500 block">هزینه ثبت آگهی (ثابت)</span>
                    <strong className="tabular-nums">{formatToman(registrationFee)}</strong>
                  </div>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-amber-200/90 dark:border-amber-900/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
              <div className="font-bold">فرآیند انتشار آگهی در پلتفرم اجاره</div>
              <ol className="list-decimal pr-4 space-y-1 text-slate-700 dark:text-slate-200">
                <li>
                  {monetizationSettings?.requirePaymentBeforePublish === false
                    ? `ثبت آگهی (تعرفه استاندارد: ${formatToman(registrationFee)} — بدون الزام پرداخت فوری در تنظیمات فعلی).`
                    : `پرداخت هزینه ثابت ثبت آگهی (${formatToman(registrationFee)}) پیش از انتشار در بخش «مالی و ارتقا».`}
                </li>
                <li>
                  {monetizationSettings?.requireAdminApproval === false
                    ? 'بررسی خودکار و فعال‌سازی آگهی.'
                    : 'بررسی ۱ تا ۲۴ ساعته تطابق آگهی با ضوابط و قوانین پلتفرم و سایت اجاره، و انتشار نهایی پس از تأیید.'}
                </li>
              </ol>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              درآمد سایت فقط از هزینه ثابت ثبت آگهی ({formatToman(registrationFee)} از اجاره‌دهنده) تأمین می‌شود و هیچ کارمزدی از مبلغ اجاره کسر نمی‌شود.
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
            <span>
              {monetizationSettings?.requirePaymentBeforePublish === false &&
              monetizationSettings?.requireAdminApproval === false
                ? 'انتشار آگهی'
                : monetizationSettings?.requirePaymentBeforePublish === false
                ? 'ثبت و ارسال برای بررسی ۱ تا ۲۴ ساعته'
                : 'ثبت و ادامه به پرداخت و بررسی'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
