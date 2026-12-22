import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Heart,
  Info,
  MapPin,
  Maximize2,
  MessageSquare,
  PlayCircle,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { DesignConcept, Listing, OwnerProfile, RentalRequest } from '../../types/marketplace';
import {
  calculateRentalCost,
  formatToman,
  JALALI_DAYS_SAMPLE,
  toPersianDigits,
} from '../../utils/format';
import { ListingCard } from '../ui/ListingCard';
import { ListingMedia } from '../ui/ListingMedia';

interface ProductDetailViewProps {
  listing: Listing;
  owner?: OwnerProfile;
  similarListings: Listing[];
  owners: Record<string, OwnerProfile>;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onBack: () => void;
  onSelectListing: (id: string) => void;
  onStartChat: (listing: Listing) => void;
  onCreateRequest: (req: RentalRequest) => void;
  onReportListing: () => void;
  concept: DesignConcept;
  compactMobile?: boolean;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  listing,
  owner,
  similarListings,
  owners,
  isFavorite,
  onToggleFavorite,
  onBack,
  onSelectListing,
  onStartChat,
  onCreateRequest,
  onReportListing,
  concept,
  compactMobile = false,
}) => {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [videoNotice, setVideoNotice] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const [startIdx, setStartIdx] = useState(4);
  const [endIdx, setEndIdx] = useState(6);
  const [submittedRequest, setSubmittedRequest] = useState(false);

  const selectedDays = Math.max(listing.minDays, endIdx - startIdx);

  const cost = useMemo(
    () =>
      calculateRentalCost(
        selectedDays,
        listing.priceDaily,
        listing.priceWeekly,
        listing.priceMonthly,
        listing.deposit
      ),
    [selectedDays, listing]
  );

  const handleShare = () => {
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2400);
    try {
      navigator.clipboard?.writeText(window.location.href);
    } catch {
      // ignore clipboard errors inside iframe
    }
  };

  const handleDaySelect = (idx: number) => {
    if (listing.unavailableDays?.includes(idx)) return;
    if (idx < startIdx || endIdx !== startIdx) {
      setStartIdx(idx);
      setEndIdx(idx + listing.minDays <= 27 ? idx + listing.minDays : idx);
    } else if (idx > startIdx) {
      setEndIdx(idx);
    }
  };

  const handleReserve = () => {
    const startLabel = JALALI_DAYS_SAMPLE[startIdx]?.label ?? '۵ دی';
    const endLabel = JALALI_DAYS_SAMPLE[Math.min(endIdx, 27)]?.label ?? '۷ دی';
    onCreateRequest({
      id: `req-${Date.now()}`,
      listingId: listing.id,
      listingTitle: listing.title,
      listingImage: listing.images[0] || '',
      startDateLabel: startLabel,
      endDateLabel: endLabel,
      days: cost.days,
      rentalFee: cost.baseRentalFee,
      deposit: cost.deposit,
      totalEstimated: cost.totalEstimated,
      status: 'در انتظار تایید',
      roleView: 'renter',
      counterpartyName: owner?.name ?? 'مالک کالا',
      createdAt: 'همین الان',
      isPrototypeSubmission: true,
    });
    setSubmittedRequest(true);
  };

  const gallery = listing.images.length > 0 ? listing.images : [''];

  return (
    <div className={`${compactMobile ? 'pb-24' : 'pb-24 lg:pb-16'}`}>
      {/* Breadcrumb / Back bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به نتایج</span>
        </button>

        <div className="flex items-center gap-2">
          {copiedToast && (
            <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              لینک کپی شد
            </span>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="w-9 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] flex items-center justify-center hover:border-[#14B8A6] cursor-pointer"
            aria-label="اشتراک‌گذاری"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onToggleFavorite(listing.id)}
            className="w-9 h-9 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] flex items-center justify-center hover:border-rose-400 cursor-pointer"
            aria-label="افزودن به نشان‌شده‌ها"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 ${compactMobile ? '' : 'lg:grid-cols-12'} gap-8 items-start`}>
        {/* Content & Gallery Column */}
        <div className={`${compactMobile ? '' : 'lg:col-span-7 xl:col-span-8'} space-y-8`}>
          {/* Gallery */}
          <div className="space-y-3">
            <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B] group">
              <ListingMedia
                src={gallery[activeImageIdx]}
                alt={listing.title}
                artType={listing.artType}
                className="w-full h-full"
              />
              {gallery[activeImageIdx] && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/65 text-white text-xs font-medium hover:bg-black/80 transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>بزرگ‌نمایی</span>
                </button>
              )}
              {listing.hasVideo && (
                <button
                  type="button"
                  onClick={() => setVideoNotice(true)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/95 text-[#111827] text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4 text-[#0F766E]" />
                  <span>پیش‌نمایش ویدیو</span>
                </button>
              )}
            </div>

            {videoNotice && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2">
                <span>پخش ویدیوی کالا در نسخه نهایی با اتصال به سرور رسانه فعال می‌شود.</span>
                <button
                  type="button"
                  onClick={() => setVideoNotice(false)}
                  className="cursor-pointer"
                  aria-label="بستن"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {gallery.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {gallery.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveImageIdx(i)}
                    className={`w-20 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                      activeImageIdx === i ? 'border-[#14B8A6]' : 'border-transparent opacity-70'
                    }`}
                  >
                    <ListingMedia src={img} alt="" artType={listing.artType} className="w-full h-full" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title & Metadata */}
          <div className="space-y-3 border-b border-[#E2E8F0] dark:border-[#1E293B] pb-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {listing.neighborhood}، {listing.city}
              </span>
              <span aria-hidden="true">·</span>
              <span>{listing.postedAgo}</span>
              <span aria-hidden="true">·</span>
              <span>وضعیت: {listing.condition}</span>
              {owner?.verified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    مالک تأیید شده
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug">{listing.title}</h1>

            <div className="flex flex-wrap items-center gap-4 text-sm pt-1">
              <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                {toPersianDigits(listing.rating.toFixed(1))}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  ({toPersianDigits(listing.reviewCount)} نظر ثبت‌شده)
                </span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">|</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <Truck className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                {listing.deliveryAvailable ? 'ارسال با پیک و تحویل حضوری' : 'تحویل فقط به صورت حضوری'}
              </span>
            </div>
          </div>

          {/* Description */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold">توضیحات کالا</h2>
            <p className="text-[15px] leading-8 text-slate-600 dark:text-slate-300">
              {listing.description}
            </p>
          </section>

          {/* Technical Specs */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold">مشخصات فنی</h2>
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {listing.brand && (
                <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">برند و مدل</span>
                  <span className="font-semibold">
                    {listing.brand} {listing.model ? `· ${listing.model}` : ''}
                  </span>
                </div>
              )}
              {listing.specs.map((spec) => (
                <div
                  key={spec.label}
                  className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
                >
                  <span className="text-slate-500 dark:text-slate-400">{spec.label}</span>
                  <span className="font-medium tabular-nums text-left">{spec.value}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Availability Calendar */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold inline-flex items-center gap-2">
                <Calendar className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>تقویم در دسترس بودن</span>
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                دی و بهمن ۱۴۰۵
              </span>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-4">
              <div className="grid grid-cols-7 gap-2">
                {JALALI_DAYS_SAMPLE.slice(0, 21).map((day) => {
                  const unavailable = listing.unavailableDays?.includes(day.index);
                  const isSelected = day.index >= startIdx && day.index <= endIdx;
                  const isEdge = day.index === startIdx || day.index === endIdx;
                  return (
                    <button
                      key={day.index}
                      type="button"
                      disabled={unavailable}
                      onClick={() => handleDaySelect(day.index)}
                      className={`py-2.5 rounded-xl text-xs font-semibold tabular-nums transition-colors ${
                        unavailable
                          ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 line-through cursor-not-allowed'
                          : isEdge
                          ? 'bg-[#0F766E] text-white cursor-pointer'
                          : isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      {toPersianDigits(day.dayNumber)}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>انتخاب‌شده: {JALALI_DAYS_SAMPLE[startIdx]?.label} تا {JALALI_DAYS_SAMPLE[Math.min(endIdx, 27)]?.label}</span>
                <span>·</span>
                <span>تاریخ‌های خط‌خورده رزرو شده‌اند</span>
              </div>
            </div>
          </section>

          {/* Terms & Conditions */}
          <section className="space-y-3">
            <h2 className="text-lg font-bold">شرایط و مدارک لازم</h2>
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">مدارک مورد نیاز</span>
                <span className="font-semibold">{listing.requiredDocs}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">سیاست لغو</span>
                <span className="font-semibold">{listing.cancellationPolicy}</span>
              </div>
              <ul className="space-y-2 pt-1 text-slate-600 dark:text-slate-300">
                {listing.rules.map((rule) => (
                  <li key={rule} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Owner Card */}
          {owner && (
            <section className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl ${owner.avatarBg} text-white font-bold text-lg flex items-center justify-center shrink-0`}
                >
                  {owner.avatarInitials}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-base">{owner.name}</h3>
                    {owner.verified && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                        <ShieldCheck className="w-4 h-4" />
                        تأیید شده
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                    <span>عضو از {owner.memberSince}</span>
                    <span>·</span>
                    <span>پاسخگویی: {owner.responseTime}</span>
                    <span>·</span>
                    <span className="tabular-nums">{toPersianDigits(owner.completedRentals)} اجاره موفق</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartChat(listing)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] text-sm font-semibold hover:bg-teal-50 dark:hover:bg-teal-950/40 whitespace-nowrap transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>گفتگو با مالک</span>
              </button>
            </section>
          )}

          {/* Reviews */}
          <section className="space-y-4">
            <h2 className="text-lg font-bold">
              نظرات اجاره‌کنندگان ({toPersianDigits(listing.reviews.length)})
            </h2>
            {listing.reviews.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                هنوز نظری برای این کالا ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-3">
                {listing.reviews.map((rv) => (
                  <div
                    key={rv.id}
                    className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-bold flex items-center justify-center">
                          {rv.authorInitials}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{rv.authorName}</div>
                          <div className="text-[11px] text-slate-500">{rv.date}</div>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {toPersianDigits(rv.rating.toFixed(1))}
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {rv.comment}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Report button */}
          <button
            type="button"
            onClick={onReportListing}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>گزارش مشکل یا آگهی مشکوک</span>
          </button>
        </div>

        {/* Sticky Booking Panel */}
        <aside className={`${compactMobile ? '' : 'lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24'}`}>
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5 shadow-sm">
            {/* Tier Rates */}
            <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-slate-500 dark:text-slate-400">اجاره روزانه</span>
                <span className="text-xl font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                  {formatToman(listing.priceDaily)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                {listing.priceWeekly && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                    <div className="text-slate-500">هفتگی</div>
                    <div className="font-bold tabular-nums mt-0.5">
                      {formatToman(listing.priceWeekly)}
                    </div>
                  </div>
                )}
                {listing.priceMonthly && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                    <div className="text-slate-500">ماهانه</div>
                    <div className="font-bold tabular-nums mt-0.5">
                      {formatToman(listing.priceMonthly)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Duration selector */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400">تاریخ شروع</span>
                  <select
                    value={startIdx}
                    onChange={(e) => {
                      const nextStart = Number(e.target.value);
                      setStartIdx(nextStart);
                      if (endIdx <= nextStart) setEndIdx(Math.min(27, nextStart + listing.minDays));
                    }}
                    className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  >
                    {JALALI_DAYS_SAMPLE.slice(0, 26).map((d) => (
                      <option
                        key={d.index}
                        value={d.index}
                        disabled={listing.unavailableDays?.includes(d.index)}
                      >
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-500 dark:text-slate-400">تاریخ تحویل</span>
                  <select
                    value={endIdx}
                    onChange={(e) => setEndIdx(Number(e.target.value))}
                    className="w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  >
                    {JALALI_DAYS_SAMPLE.slice(startIdx + 1, 28).map((d) => (
                      <option key={d.index} value={d.index}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                <span>مدت انتخابی:</span>
                <span className="font-semibold text-[#111827] dark:text-white tabular-nums">
                  {toPersianDigits(cost.days)} روز · {cost.appliedTierLabel}
                </span>
              </div>
            </div>

            {/* Price Breakdown: Clearly separating Rental Fee from Refundable Deposit */}
            <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  اجاره‌بها ({toPersianDigits(cost.days)} روز)
                </span>
                <span className="font-semibold tabular-nums">{formatToman(cost.baseRentalFee)}</span>
              </div>
              {cost.savings > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                  <span>تخفیف پلکانی مدت اجاره</span>
                  <span className="font-semibold tabular-nums">- {formatToman(cost.savings)}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">کارمزد خدمات (۵٪)</span>
                <span className="font-medium tabular-nums">{formatToman(cost.serviceFee)}</span>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-amber-900 dark:text-amber-300">
                    ودیعه قابل بازگشت
                  </span>
                  <span className="font-bold text-amber-900 dark:text-amber-300 tabular-nums">
                    {formatToman(cost.deposit)}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/80 dark:text-amber-400/80 leading-relaxed">
                  ودیعه جدا از اجاره‌بها نگهداری شده و پس از بازگشت سالم کالا بازگردانده می‌شود.
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="font-bold">جمع برآورد پرداختی</span>
                <span className="text-base font-extrabold text-[#111827] dark:text-white tabular-nums">
                  {formatToman(cost.totalEstimated)}
                </span>
              </div>
            </div>

            {submittedRequest ? (
              <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-2 text-xs text-teal-900 dark:text-teal-200">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>پیش‌نویس درخواست اجاره ثبت شد</span>
                </div>
                <p className="leading-relaxed">
                  این درخواست به صورت آزمایشی در بخش «داشبورد کاربری» ذخیره شد. هیچ پرداخت بانکی
                  واقعی انجام نشده است.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmittedRequest(false)}
                  className="underline font-semibold cursor-pointer"
                >
                  ویرایش تاریخ و محاسبه مجدد
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleReserve}
                  className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  ثبت درخواست اجاره
                </button>
                <button
                  type="button"
                  onClick={() => onStartChat(listing)}
                  className="w-full py-3 rounded-xl border border-[#CBD5E1] dark:border-[#334155] hover:border-[#0F766E] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>تماس و گفتگو با مالک</span>
                </button>
              </div>
            )}

            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>در این نسخه پیش‌نمایش، هیچ تراکنش مالی یا پیام واقعی ارسال نمی‌شود.</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Similar Listings */}
      {!compactMobile && similarListings.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 space-y-5">
          <h2 className="text-xl font-extrabold">کالاهای مشابه</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {similarListings.slice(0, 3).map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite={false}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                concept={concept}
              />
            ))}
          </div>
        </section>
      )}

      {/* Mobile Sticky Action Bar (matches user's attached detail screenshot) */}
      <div
        className={`${
          compactMobile ? 'sticky bottom-0' : 'fixed bottom-0 inset-x-0 md:hidden pb-safe'
        } z-30 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-t border-[#E2E8F0] dark:border-[#1E293B] p-3 flex items-center gap-2.5`}
      >
        <button
          type="button"
          onClick={() => onStartChat(listing)}
          className="px-4 h-12 rounded-xl border border-[#0F766E] text-[#0F766E] dark:border-[#2DD4BF] dark:text-[#2DD4BF] text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>چت</span>
        </button>
        <button
          type="button"
          onClick={handleReserve}
          className="flex-1 h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-bold cursor-pointer"
        >
          {submittedRequest ? 'درخواست ثبت شد' : 'درخواست رزرو'}
        </button>
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && gallery[activeImageIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 left-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={gallery[activeImageIdx]}
            alt={listing.title}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
