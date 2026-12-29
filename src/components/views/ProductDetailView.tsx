import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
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
  formatDurationFa,
  formatToman,
  getEffectiveMonthlyPrice,
  getEffectiveYearlyPrice,
  isLongTermRealEstate,
  toPersianDigits,
} from '../../utils/format';
import {
  addDays,
  diffDays,
  doRentalDateRangesOverlap,
  formatJalaliFull,
  getJalaliParts,
  getTodayDateOnly,
  isBeforeDay,
  isSameDay,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS_SHORT,
  parseJalaliLabel,
} from '../../utils/jalali';
import { JalaliDatePicker } from '../ui/JalaliDatePicker';
import { ListingCard } from '../ui/ListingCard';
import { ListingMedia } from '../ui/ListingMedia';
import { IranMapPicker } from '../map/IranMapPicker';
import { apiRecordListingView } from '../../lib/api';

interface ProductDetailViewProps {
  listing: Listing;
  owner?: OwnerProfile;
  similarListings: Listing[];
  owners: Record<string, OwnerProfile>;
  favorites?: string[];
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onBack: () => void;
  onSelectListing: (id: string) => void;
  onStartChat: (listing: Listing) => void;
  onCreateRequest: (req: RentalRequest) => Promise<void> | void;
  userRequests?: RentalRequest[];
  onExtendExistingRequest?: (requestId: string, extraDays: number) => Promise<void>;
  onCreateReview?: (listingId: string, rating: number, comment: string) => Promise<void>;
  onReportListing: () => void;
  authUser?: { id?: string; fullName: string; phone?: string } | null;
  onRequestLogin?: () => void;
  /** Open the dashboard statistics tab (owner viewing own listing). */
  onOpenListingStats?: () => void;
  concept: DesignConcept;
  compactMobile?: boolean;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  listing,
  owner,
  similarListings,
  owners,
  favorites = [],
  isFavorite,
  onToggleFavorite,
  onBack,
  onSelectListing,
  onStartChat,
  onCreateRequest,
  userRequests = [],
  onExtendExistingRequest,
  onCreateReview,
  onReportListing,
  authUser = null,
  onRequestLogin,
  onOpenListingStats,
  concept,
  compactMobile = false,
}) => {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [videoNotice, setVideoNotice] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);
  const today = useMemo(() => getTodayDateOnly(), []);

  const isOwnerListing = Boolean(
    authUser?.id && String(authUser.id) === String(listing.ownerId)
  );

  // Record a view once per listing open (server dedups per viewer/day;
  // the owner's own visits are never counted).
  useEffect(() => {
    if (!listing?.id || isOwnerListing) return;
    void apiRecordListingView(listing.id).catch(() => undefined);
  }, [listing?.id, isOwnerListing]);
  const minRentalDays = Math.max(1, listing.minDays || 1);
  const maxRentalDays = Math.max(minRentalDays, listing.maxDays || 30);

  const isDayUnavailable = useMemo(() => {
    const blocked = new Set(listing.unavailableDays ?? []);
    return (date: Date) => {
      const offset = diffDays(today, date);
      return offset >= 0 && offset < 28 && blocked.has(offset);
    };
  }, [today, listing.unavailableDays]);

  const computeInitialRange = () => {
    const blocked = new Set(listing.unavailableDays ?? []);
    let startOffset = 0;
    while (startOffset < 28 && blocked.has(startOffset)) startOffset += 1;
    const start = addDays(today, startOffset);
    const defaultDuration = Math.min(maxRentalDays, Math.max(minRentalDays, 2));
    let endOffset = startOffset + defaultDuration;
    while (
      endOffset < 28 &&
      endOffset - startOffset < maxRentalDays &&
      blocked.has(endOffset)
    ) {
      endOffset += 1;
    }
    return {
      start,
      end: addDays(today, Math.max(startOffset + minRentalDays, endOffset)),
    };
  };

  const [startDate, setStartDate] = useState<Date>(() => computeInitialRange().start);
  const [endDate, setEndDate] = useState<Date>(() => computeInitialRange().end);
  const [openPicker, setOpenPicker] = useState<'start' | 'end' | null>(null);
  const [pickingRangeEnd, setPickingRangeEnd] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [extendPickerOpen, setExtendPickerOpen] = useState(false);
  const [extendMode, setExtendMode] = useState(false);
  const [extendEndDate, setExtendEndDate] = useState<Date | null>(null);
  const [submittingExtend, setSubmittingExtend] = useState(false);
  const [extendSuccess, setExtendSuccess] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);

  const isOwnListing = Boolean(authUser?.id && listing.ownerId === authUser.id);

  const myActiveRequests = useMemo(
    () =>
      userRequests.filter(
        (r) =>
          r.roleView === 'renter' &&
          r.listingId === listing.id &&
          (r.status === 'در انتظار تایید' ||
            r.status === 'تایید شده' ||
            r.status === 'در حال اجاره')
      ),
    [userRequests, listing.id]
  );

  const overlappingActiveRequest = useMemo(() => {
    const startLabel = formatJalaliFull(startDate);
    const endLabel = formatJalaliFull(endDate);
    return (
      myActiveRequests.find((r) =>
        doRentalDateRangesOverlap(startLabel, endLabel, r.startDateLabel, r.endDateLabel)
      ) ?? null
    );
  }, [myActiveRequests, startDate, endDate]);

  const extendTargetRequest = overlappingActiveRequest ?? myActiveRequests[0] ?? null;
  const extendCurrentEnd = useMemo(
    () => (extendTargetRequest ? parseJalaliLabel(extendTargetRequest.endDateLabel) : null),
    [extendTargetRequest]
  );
  const extendMinDate = useMemo(
    () => (extendCurrentEnd ? addDays(extendCurrentEnd, 1) : null),
    [extendCurrentEnd]
  );

  useEffect(() => {
    const initial = computeInitialRange();
    setStartDate(initial.start);
    setEndDate(initial.end);
    setOpenPicker(null);
    setPickingRangeEnd(false);
    setActiveImageIdx(0);
    setSubmittedRequest(false);
    setSubmittingRequest(false);
    setRequestError('');
    setExtendMode(false);
    setExtendPickerOpen(false);
    setExtendEndDate(null);
    setExtendSuccess(false);
    setReviewComment('');
    setReviewError('');
    setReviewSuccess(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listing.id]);

  const endMinDate = useMemo(
    () => addDays(startDate, minRentalDays),
    [startDate, minRentalDays]
  );

  const availabilityDays = useMemo(
    () => Array.from({ length: 21 }, (_, idx) => addDays(today, idx)),
    [today]
  );

  const availabilityMonthLabel = useMemo(() => {
    const first = getJalaliParts(availabilityDays[0]);
    const last = getJalaliParts(availabilityDays[availabilityDays.length - 1]);
    if (first.jy === last.jy && first.jm === last.jm) {
      return `${JALALI_MONTH_NAMES[first.jm - 1]} ${toPersianDigits(first.jy)}`;
    }
    if (first.jy === last.jy) {
      return `${JALALI_MONTH_NAMES[first.jm - 1]} و ${JALALI_MONTH_NAMES[last.jm - 1]} ${toPersianDigits(first.jy)}`;
    }
    return `${JALALI_MONTH_NAMES[first.jm - 1]} ${toPersianDigits(first.jy)} تا ${JALALI_MONTH_NAMES[last.jm - 1]} ${toPersianDigits(last.jy)}`;
  }, [availabilityDays]);

  const isLongTermProperty = useMemo(() => isLongTermRealEstate(listing), [listing]);
  const effectiveMonthly = useMemo(
    () => getEffectiveMonthlyPrice(listing.priceDaily, listing.priceMonthly),
    [listing.priceDaily, listing.priceMonthly]
  );
  const effectiveYearly = useMemo(
    () => getEffectiveYearlyPrice(listing.priceDaily, listing.priceMonthly),
    [listing.priceDaily, listing.priceMonthly]
  );

  const selectedDays = Math.max(minRentalDays, diffDays(startDate, endDate));

  const cost = useMemo(
    () =>
      calculateRentalCost(
        selectedDays,
        listing.priceDaily,
        listing.priceWeekly,
        listing.priceMonthly,
        listing.deposit,
        { isLongTermProperty }
      ),
    [selectedDays, listing, isLongTermProperty]
  );

  const handleShare = () => {
    const shareUrl = `${window.location.origin}/listing/${encodeURIComponent(listing.id)}`;
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2400);
    try {
      navigator.clipboard?.writeText(shareUrl);
    } catch {
      // ignore clipboard errors inside iframe
    }
  };

  const applyStartDate = (nextStart: Date) => {
    setStartDate(nextStart);
    setSubmittedRequest(false);
    const currentDiff = diffDays(nextStart, endDate);
    if (currentDiff < minRentalDays) {
      let nextEnd = addDays(nextStart, Math.max(minRentalDays, 2));
      let guard = 0;
      while (isDayUnavailable(nextEnd) && guard < 28) {
        nextEnd = addDays(nextEnd, 1);
        guard += 1;
      }
      setEndDate(nextEnd);
    }
  };

  const handleDaySelect = (date: Date) => {
    if (isBeforeDay(date, today) || isDayUnavailable(date)) return;
    setSubmittedRequest(false);
    if (pickingRangeEnd && diffDays(startDate, date) >= minRentalDays) {
      setEndDate(date);
      setPickingRangeEnd(false);
      return;
    }
    applyStartDate(date);
    setPickingRangeEnd(true);
  };

  const handleReserve = async () => {
    if (submittingRequest || overlappingActiveRequest) return;
    setRequestError('');
    const startLabel = formatJalaliFull(startDate);
    const endLabel = formatJalaliFull(endDate);
    setSubmittingRequest(true);
    try {
      await onCreateRequest({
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
      });
      setSubmittedRequest(true);
    } catch (err) {
      setSubmittedRequest(false);
      setRequestError(
        err instanceof Error ? err.message : 'ثبت درخواست اجاره ناموفق بود.'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  const handleSubmitExtension = async () => {
    if (!extendTargetRequest || !extendCurrentEnd || !extendEndDate || !onExtendExistingRequest) {
      return;
    }
    const extraDays = Math.max(1, diffDays(extendCurrentEnd, extendEndDate));
    setSubmittingExtend(true);
    setRequestError('');
    try {
      await onExtendExistingRequest(extendTargetRequest.id, extraDays);
      setExtendSuccess(true);
      setExtendMode(false);
      setExtendPickerOpen(false);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'ثبت درخواست تمدید ناموفق بود.');
    } finally {
      setSubmittingExtend(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess(false);
    if (!authUser) {
      onRequestLogin?.();
      return;
    }
    if (reviewComment.trim().length < 5) {
      setReviewError('لطفاً حداقل ۵ حرف برای نظر خود بنویسید.');
      return;
    }
    setSubmittingReview(true);
    try {
      await onCreateReview?.(listing.id, reviewRating, reviewComment.trim());
      setReviewComment('');
      setReviewRating(5);
      setReviewSuccess(true);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'ثبت نظر ناموفق بود.');
    } finally {
      setSubmittingReview(false);
    }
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

      {isOwnerListing && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300 bg-teal-50 px-4 py-3 dark:border-teal-800 dark:bg-teal-950/40">
            <p className="text-sm font-bold text-teal-800 dark:text-teal-200">
              این آگهی شماست — آمار بازدید، درخواست‌ها و نشان‌شده‌ها در پنل کاربری قابل مشاهده است.
            </p>
            {onOpenListingStats && (
              <button
                type="button"
                onClick={onOpenListingStats}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0D625B] cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                مشاهده آمار آگهی
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Layout */}
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 ${compactMobile ? '' : 'lg:grid-cols-12'} gap-8 items-start`}>
        {/* Content & Gallery Column */}
        <div className={`${compactMobile ? '' : 'lg:col-span-7 xl:col-span-8'} space-y-8`}>
          {/* Gallery */}
          <div className="space-y-3">
            <div
              style={{ aspectRatio: '100 / 80' }}
              className="relative aspect-[100/80] w-full rounded-2xl overflow-hidden border border-[#E2E8F0] dark:border-[#1E293B] group"
            >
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
                <span>این آگهی دارای ویدیوی معرفی است؛ برای دریافت ویدیو از بخش «گفتگو با مالک» پیام ارسال کنید.</span>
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
                    className={`w-20 aspect-[100/80] rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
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
                {availabilityMonthLabel}
              </span>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-4">
              <div className="grid grid-cols-7 gap-2">
                {availabilityDays.map((dayDate) => {
                  const unavailable = isDayUnavailable(dayDate);
                  const isEdge = isSameDay(dayDate, startDate) || isSameDay(dayDate, endDate);
                  const isSelected =
                    diffDays(startDate, dayDate) >= 0 && diffDays(dayDate, endDate) >= 0;
                  const isToday = isSameDay(dayDate, today);
                  const parts = getJalaliParts(dayDate);
                  return (
                    <button
                      key={dayDate.toISOString()}
                      type="button"
                      disabled={unavailable}
                      onClick={() => handleDaySelect(dayDate)}
                      title={formatJalaliFull(dayDate)}
                      className={`py-2 px-1 rounded-xl text-xs font-semibold tabular-nums transition-colors flex flex-col items-center justify-center gap-0.5 ${
                        unavailable
                          ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 line-through cursor-not-allowed'
                          : isEdge
                          ? 'bg-[#0F766E] text-white cursor-pointer'
                          : isSelected
                          ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer'
                          : isToday
                          ? 'ring-1 ring-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                    >
                      <span className={`text-[10px] font-medium ${isEdge ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'}`}>
                        {JALALI_WEEKDAYS_SHORT[parts.weekdayIndex]}
                      </span>
                      <span>{toPersianDigits(parts.jd)}</span>
                      <span className={`text-[9px] font-normal ${isEdge ? 'text-teal-100' : 'text-slate-400 dark:text-slate-500'}`}>
                        {JALALI_MONTH_NAMES[parts.jm - 1]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>
                  انتخاب‌شده: {formatJalaliFull(startDate)} تا {formatJalaliFull(endDate)}
                </span>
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
              {listing.guaranteeType && (
                <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">ضمانت مورد نیاز</span>
                  <span className="font-semibold">{listing.guaranteeType}</span>
                </div>
              )}
              {listing.lateFeeMultiplier && listing.lateFeeMultiplier > 0 && (
                <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">جریمه تأخیر در بازگشت</span>
                  <span className="font-semibold tabular-nums">
                    {toPersianDigits(listing.lateFeeMultiplier)} برابر نرخ روزانه
                  </span>
                </div>
              )}
              {listing.itemDeclaredValue && listing.itemDeclaredValue > 0 && (
                <div className="flex flex-wrap justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">ارزش اعلام‌شده کالا</span>
                  <span className="font-semibold tabular-nums">
                    {formatToman(listing.itemDeclaredValue)}
                  </span>
                </div>
              )}
              <ul className="space-y-2 pt-1 text-slate-600 dark:text-slate-300">
                {listing.rules.map((rule) => (
                  <li key={rule} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2 text-xs text-[#0F766E] dark:text-[#2DD4BF]">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  همراه با رسید دیجیتال، ثبت عکس قبل و بعد از تحویل و امکان امتیازدهی دوطرفه در حساب کاربری.
                </span>
              </div>
            </div>
          </section>

          {/* Approximate Location & Routing Map */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">محدوده تحویل و مسیریابی روی نقشه</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {listing.city} · {listing.neighborhood}
              </span>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 space-y-2">
              <IranMapPicker
                city={listing.city}
                neighborhood={listing.neighborhood}
                lat={listing.latitude}
                lng={listing.longitude}
                readOnly
                heightClassName="h-56"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                موقعیت نمایش‌داده‌شده محدوده تقریبی تحویل است؛ نشانی دقیق پس از تأیید رزرو در اختیار شما قرار می‌گیرد.
              </p>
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

            {/* Submit Review Form */}
            <form
              onSubmit={handleReviewSubmit}
              className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">ثبت نظر و امتیاز شما</h3>
                <div className="flex items-center gap-1" role="group" aria-label="انتخاب امتیاز">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setReviewRating(score)}
                      className="p-0.5 cursor-pointer"
                      aria-label={`${toPersianDigits(score)} ستاره`}
                    >
                      <Star
                        className={`w-5 h-5 transition-colors ${
                          score <= reviewRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => {
                  setReviewComment(e.target.value);
                  setReviewSuccess(false);
                  setReviewError('');
                }}
                placeholder={
                  authUser
                    ? 'تجربه خود از کیفیت کالا، نحوه تحویل و برخورد مالک را بنویسید...'
                    : 'برای ثبت نظر و امتیاز، ابتدا وارد حساب کاربری شوید.'
                }
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] outline-none text-sm"
              />
              {reviewError && (
                <div className="text-xs text-rose-600 dark:text-rose-400">{reviewError}</div>
              )}
              {reviewSuccess && (
                <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  نظر شما با موفقیت ثبت و میانگین امتیاز بروزرسانی شد.
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {!authUser
                    ? 'ورود و ثبت نظر'
                    : submittingReview
                    ? 'در حال ثبت...'
                    : 'ارسال نظر'}
                </button>
              </div>
            </form>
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
        <aside className={`${compactMobile ? '' : 'lg:col-span-5 xl:col-span-4 lg:sticky lg:top-28'} ${openPicker ? 'relative z-40' : ''}`}>
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5 shadow-sm">
            {/* Tier Rates */}
            <div className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800">
              {isLongTermProperty ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">اجاره ماهانه</span>
                    <span className="text-xl font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {formatToman(effectiveMonthly)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                      <div className="text-slate-500">سالانه (بیش از ۱۲ ماه)</div>
                      <div className="font-bold tabular-nums mt-0.5">
                        {formatToman(effectiveYearly)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                      <div className="text-slate-500">ودیعه قابل بازگشت</div>
                      <div className="font-bold tabular-nums mt-0.5">
                        {formatToman(listing.deposit)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-2">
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
                </>
              )}
            </div>

            {/* Duration selector */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <JalaliDatePicker
                  mode="start"
                  label="تاریخ شروع"
                  selectedDate={startDate}
                  rangeStart={startDate}
                  rangeEnd={endDate}
                  minDate={today}
                  disabledDayCheck={isDayUnavailable}
                  onSelectDate={applyStartDate}
                  open={openPicker === 'start'}
                  onOpenChange={(isOpen) => setOpenPicker(isOpen ? 'start' : null)}
                />

                <JalaliDatePicker
                  mode="end"
                  label="تاریخ تحویل"
                  selectedDate={endDate}
                  rangeStart={startDate}
                  rangeEnd={endDate}
                  minDate={endMinDate}
                  disabledDayCheck={isDayUnavailable}
                  onSelectDate={(nextEnd) => {
                    setEndDate(nextEnd);
                    setSubmittedRequest(false);
                    setPickingRangeEnd(false);
                  }}
                  open={openPicker === 'end'}
                  onOpenChange={(isOpen) => setOpenPicker(isOpen ? 'end' : null)}
                />
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-100 dark:border-slate-800 px-3 py-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">مدت انتخابی:</span>
                  <span className="font-bold text-[#111827] dark:text-white tabular-nums">
                    {formatDurationFa(cost.days)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">مبنای محاسبه:</span>
                  <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                    {cost.appliedTierLabel}
                  </span>
                </div>
              </div>
              {(listing.categoryId === 'real-estate' || cost.days >= 180) && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {isLongTermProperty
                    ? 'قیمت‌گذاری املاک بلندمدت (خانه، زمین و...) تا ۱۲ ماه به صورت ماهانه و بالای ۱۲ ماه به‌صورت سالانه محاسبه می‌شود.'
                    : 'در بازه‌های بیشتر از ۱۲ ماه، نرخ اجاره به‌صورت سالانه محاسبه می‌شود.'}
                </p>
              )}
            </div>

            {/* Price Breakdown: Divar-style zero renter commission, direct settlement */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
              <div className="rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50/70 dark:bg-slate-900/50 divide-y divide-slate-200/70 dark:divide-slate-800">
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    اجاره‌بها ({formatDurationFa(cost.days)})
                  </span>
                  <span className="font-bold tabular-nums text-[#111827] dark:text-white whitespace-nowrap">
                    {formatToman(cost.baseRentalFee)}
                  </span>
                </div>
                {cost.savings > 0 && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                    <span>تخفیف پلکانی مدت اجاره</span>
                    <span className="font-semibold tabular-nums whitespace-nowrap">
                      - {formatToman(cost.savings)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">کارمزد پلتفرم از اجاره‌گیرنده</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    رایگان (۰ تومان)
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 space-y-1">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-amber-900 dark:text-amber-300">
                    ودیعه قابل بازگشت
                  </span>
                  <span className="font-bold text-amber-900 dark:text-amber-300 tabular-nums whitespace-nowrap">
                    {formatToman(cost.deposit)}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/85 dark:text-amber-400/85 leading-relaxed">
                  ودیعه مستقیم به مالک پرداخت شده و پس از تحویل سالم {isLongTermProperty ? 'ملک' : 'کالا'} بازگردانده می‌شود.
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="font-bold text-sm">جمع پرداختی مستقیم به مالک</span>
                <span className="text-base font-extrabold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums whitespace-nowrap">
                  {formatToman(cost.totalEstimated)}
                </span>
              </div>
            </div>

            {isOwnListing ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                این آگهی متعلق به حساب کاربری شماست. می‌توانید آن را از تب «آگهی‌های من» در داشبورد مدیریت یا ویرایش کنید.
              </div>
            ) : submittedRequest ? (
              <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-2 text-xs text-teal-900 dark:text-teal-200">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                  <span>درخواست اجاره ثبت شد</span>
                </div>
                <p className="leading-relaxed">
                  درخواست شما در بخش «حساب من» ذخیره شد و پس از تایید مالک قابل پیگیری خواهد بود.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {overlappingActiveRequest && (
                  <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                    <div className="font-bold leading-relaxed">
                      شما قبلاً برای این کالا در بازه {overlappingActiveRequest.startDateLabel} تا {overlappingActiveRequest.endDateLabel} درخواست فعال ({overlappingActiveRequest.status}) دارید.
                    </div>
                    <p className="text-[11px] leading-relaxed">
                      ثبت درخواست تکراری در این تاریخ مجاز نیست. فقط می‌توانید تاریخ تحویل جدید (بعد از {overlappingActiveRequest.endDateLabel}) را برای تمدید انتخاب کنید.
                    </p>
                    {extendSuccess ? (
                      <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                        درخواست تمدید تاریخ با موفقیت ثبت شد.
                      </div>
                    ) : extendTargetRequest &&
                      extendCurrentEnd &&
                      extendMinDate &&
                      onExtendExistingRequest &&
                      extendTargetRequest.extensionStatus !== 'pending' ? (
                      extendMode ? (
                        <div className="space-y-2 pt-1">
                          <JalaliDatePicker
                            mode="end"
                            label="تاریخ جدید تحویل (فقط بعد از پایان بازه فعلی)"
                            selectedDate={extendEndDate ?? extendMinDate}
                            rangeStart={extendMinDate}
                            rangeEnd={extendEndDate ?? extendMinDate}
                            minDate={extendMinDate}
                            onSelectDate={(d) => setExtendEndDate(d)}
                            open={extendPickerOpen}
                            onOpenChange={setExtendPickerOpen}
                          />
                          <button
                            type="button"
                            disabled={submittingExtend}
                            onClick={() => void handleSubmitExtension()}
                            className="w-full py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer disabled:opacity-50"
                          >
                            {submittingExtend
                              ? 'در حال ارسال تمدید...'
                              : `ثبت تمدید تا ${formatJalaliFull(extendEndDate ?? extendMinDate)} (${toPersianDigits(Math.max(1, diffDays(extendCurrentEnd, extendEndDate ?? extendMinDate)))} روز اضافی)`}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setExtendEndDate(extendMinDate);
                            setExtendMode(true);
                            setExtendPickerOpen(true);
                          }}
                          className="w-full py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-bold cursor-pointer"
                        >
                          تمدید تاریخ اجاره (انتخاب تاریخ جدید)
                        </button>
                      )
                    ) : extendTargetRequest?.extensionStatus === 'pending' ? (
                      <div className="font-semibold text-amber-800 dark:text-amber-300">
                        یک درخواست تمدید برای این بازه در حال بررسی مالک است.
                      </div>
                    ) : null}
                  </div>
                )}

                {requestError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 font-medium"
                  >
                    {requestError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={submittingRequest || Boolean(overlappingActiveRequest)}
                  onClick={() => void handleReserve()}
                  className="w-full py-3 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submittingRequest
                    ? 'در حال ثبت درخواست...'
                    : overlappingActiveRequest
                    ? 'درخواست فعال در این تاریخ وجود دارد'
                    : 'ثبت درخواست اجاره'}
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

            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#0F766E] dark:text-[#2DD4BF]" />
              <span>
                درآمد «اجاره» مانند دیوار فقط از هزینه ثابت ثبت آگهی از اجاره‌دهنده است؛ هیچ کارمزدی از اجاره دریافت نمی‌شود و تسویه مستقیم بین شما و مالک انجام می‌گیرد.
              </span>
            </div>
          </div>
        </aside>
      </div>

      {/* Similar Listings */}
      {!compactMobile && similarListings.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 space-y-5">
          <h2 className="text-xl font-extrabold">کالاهای مشابه</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {similarListings.slice(0, 5).map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                owner={owners[item.ownerId]}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
                concept={concept}
                compact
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
          disabled={submittingRequest || Boolean(overlappingActiveRequest) || submittedRequest}
          onClick={() => void handleReserve()}
          className="flex-1 h-12 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submittedRequest
            ? 'درخواست ثبت شد'
            : overlappingActiveRequest
            ? 'قبلاً درخواست ثبت شده'
            : submittingRequest
            ? 'در حال ثبت...'
            : 'درخواست رزرو'}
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
