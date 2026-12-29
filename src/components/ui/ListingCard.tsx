import React from 'react';
import { Heart, MapPin, ShieldCheck, Star, Camera, Video, Pin, TrendingUp, Zap } from 'lucide-react';
import type { DesignConcept, Listing, OwnerProfile } from '../../types/marketplace';
import {
  formatToman,
  getEffectiveMonthlyPrice,
  isLongTermRealEstate,
  toPersianDigits,
} from '../../utils/format';
import { ListingMedia } from './ListingMedia';

interface ListingCardProps {
  listing: Listing;
  owner?: OwnerProfile;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onSelect: (id: string) => void;
  layout?: 'grid' | 'list' | 'mobile-horizontal';
  concept?: DesignConcept;
  /** Compact density for dense grids (5 cards per row): same proportions
   *  and information, tighter padding/typography so text stays readable
   *  at ~230px card width. Only affects the grid layout. */
  compact?: boolean;
}

export const ListingCard: React.FC<ListingCardProps> = ({
  listing,
  owner,
  isFavorite,
  onToggleFavorite,
  onSelect,
  layout = 'grid',
  concept = 'hybrid',
  compact = false,
}) => {
  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite(listing.id);
  };

  const isLongTerm = isLongTermRealEstate(listing);
  const displayPriceLabel = isLongTerm ? 'اجاره ماهانه' : 'اجاره روزانه';
  const displayPriceValue = isLongTerm
    ? getEffectiveMonthlyPrice(listing.priceDaily, listing.priceMonthly)
    : listing.priceDaily;

  const isClassic = concept === 'classic';
  const isForcedDark = concept === 'dark';

  const cardSurface = isForcedDark
    ? 'bg-[#111827] border-[#1E293B] text-[#F8FAFC] hover:border-teal-500/50'
    : isClassic
    ? 'bg-white border-[#E5E7EB] text-[#111827] hover:border-[#CBD5E1]'
    : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-[#111827] dark:text-[#F8FAFC] hover:border-[#94A3B8] dark:hover:border-teal-500/50';

  const imageCount = listing.images?.length || listing.photoCount || 0;
  const mediaCountBadge = (imageCount > 0 || listing.hasVideo) && (
    <div
      className={`absolute inline-flex items-center gap-1.5 rounded-full bg-black/60 font-semibold tabular-nums text-white shadow-sm backdrop-blur-sm ${
        compact ? 'bottom-2 left-2 px-1.5 py-0.5 text-[10px]' : 'bottom-3 left-3 px-2 py-1 text-[11px]'
      }`}
    >
      {imageCount > 0 && (
        <span className="inline-flex items-center gap-1">
          <Camera className="h-3.5 w-3.5" />
          {toPersianDigits(imageCount)}
        </span>
      )}
      {imageCount > 0 && listing.hasVideo && (
        <span aria-hidden="true" className="h-3 w-px bg-white/40" />
      )}
      {listing.hasVideo && (
        <span className="inline-flex items-center gap-1">
          <Video className="h-3.5 w-3.5" />
          ویدیو
        </span>
      )}
    </div>
  );

  // Paid visibility promotions are shown as prominent pills in the card
  // body (under the title) instead of tiny overlays on the photo.
  // Ladder has no expiry in the data model (it only boosts sort order),
  // so its badge is shown for same-day ladders only.
  const isLadderedRecent = Boolean(
    listing.ladderedAt && Date.now() - new Date(listing.ladderedAt).getTime() < 24 * 60 * 60 * 1000
  );
  const hasPromotion = Boolean(listing.isPelle || listing.isUrgent || isLadderedRecent);
  const promotionBadges = hasPromotion && (
    <div className={`flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
      {listing.isPelle && (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-amber-500 font-bold text-white shadow-sm ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          <Pin className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          پله
        </span>
      )}
      {isLadderedRecent && (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-teal-600 font-bold text-white shadow-sm ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          <TrendingUp className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          نردبان
        </span>
      )}
      {listing.isUrgent && (
        <span
          className={`inline-flex items-center gap-1 rounded-full bg-rose-600 font-bold text-white shadow-sm ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
          }`}
        >
          <Zap className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          فوری
        </span>
      )}
    </div>
  );

  const mutedText = isForcedDark ? 'text-slate-400' : 'text-[#64748B] dark:text-slate-400';
  const priceText = isForcedDark ? 'text-[#2DD4BF]' : 'text-[#0F766E] dark:text-[#2DD4BF]';
  const dividerClass = isForcedDark ? 'border-slate-800' : 'border-slate-100 dark:border-slate-800';

  // Mobile Divar-inspired compact horizontal card
  if (layout === 'mobile-horizontal') {
    return (
      <article
        onClick={() => onSelect(listing.id)}
        className={`group flex items-stretch gap-3 p-3 rounded-2xl border transition-all duration-200 cursor-pointer ${cardSurface}`}
      >
        {/* Text side (right in RTL) */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold leading-snug line-clamp-2">{listing.title}</h3>
            </div>
            {hasPromotion && <div className="mt-1.5">{promotionBadges}</div>}
            <div className={`mt-1.5 flex items-center gap-1.5 text-xs ${mutedText}`}>
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {listing.neighborhood}، {listing.city}
              </span>
            </div>
          </div>

          <div className="mt-3 space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className={mutedText}>{displayPriceLabel}</span>
              <span className={`font-bold tabular-nums ${priceText}`}>
                {formatToman(displayPriceValue)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 text-[11px]">
              <span className={mutedText}>ودیعه</span>
              <span className="tabular-nums opacity-85">{formatToman(listing.deposit)}</span>
            </div>
          </div>
        </div>

        {/* Media side (left in RTL, matching Divar & user screenshot familiarity) */}
        <div
          style={{ aspectRatio: '100 / 80' }}
          className="relative w-28 sm:w-32 shrink-0 self-center aspect-[100/80] rounded-xl overflow-hidden"
        >
          <ListingMedia
            src={listing.images[0]}
            alt={listing.title}
            artType={listing.artType}
            className="w-full h-full"
          />
          <button
            type="button"
            onClick={handleFavoriteClick}
            aria-label={isFavorite ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
            className="absolute top-2 left-2 w-8 h-8 rounded-full bg-white/90 text-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
          <div className="absolute bottom-0 inset-x-0 px-2 py-1.5 bg-gradient-to-t from-black/75 to-transparent flex items-center justify-between text-[11px] text-white tabular-nums">
            <span className="inline-flex items-center gap-0.5">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {toPersianDigits(listing.rating.toFixed(1))}
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Camera className="w-3 h-3" />
              {toPersianDigits(listing.photoCount)}
            </span>
          </div>
        </div>
      </article>
    );
  }

  // Desktop List view
  if (layout === 'list') {
    return (
      <article
        onClick={() => onSelect(listing.id)}
        className={`group flex flex-col sm:flex-row items-stretch rounded-2xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${cardSurface}`}
      >
        <div
          style={{ aspectRatio: '100 / 80' }}
          className="relative sm:w-64 md:w-72 shrink-0 aspect-[100/80] overflow-hidden"
        >
          <ListingMedia
            src={listing.images[0]}
            alt={listing.title}
            artType={listing.artType}
            className="w-full h-full"
            imgClassName="group-hover:scale-[1.03]"
          />
          <button
            type="button"
            onClick={handleFavoriteClick}
            aria-label={isFavorite ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
            className="absolute top-3 left-3 w-9 h-9 rounded-full bg-white/90 text-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
          {mediaCountBadge}
        </div>

        <div className="flex-1 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" />
                {listing.city}، {listing.neighborhood}
              </span>
              <span aria-hidden="true">·</span>
              <span>{listing.postedAgo}</span>
              {owner?.verified && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    مالک تأیید شده
                  </span>
                </>
              )}
            </div>

            <h3 className="mt-2 text-lg font-bold leading-snug group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] transition-colors">
              {listing.title}
            </h3>
            {hasPromotion && <div className="mt-2">{promotionBadges}</div>}
            <p className={`mt-2 text-sm leading-relaxed line-clamp-2 ${mutedText}`}>
              {listing.description}
            </p>
          </div>

          <div className={`pt-4 border-t ${dividerClass} flex flex-wrap items-end justify-between gap-4`}>
            <div className="flex items-center gap-6">
              <div>
                <div className={`text-xs ${mutedText}`}>{displayPriceLabel}</div>
                <div className={`text-base font-bold tabular-nums ${priceText}`}>
                  {formatToman(displayPriceValue)}
                </div>
              </div>
              <div>
                <div className={`text-xs ${mutedText}`}>ودیعه قابل بازگشت</div>
                <div className="text-sm font-medium tabular-nums">
                  {formatToman(listing.deposit)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-1 text-sm font-semibold tabular-nums`}>
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                {toPersianDigits(listing.rating.toFixed(1))}
                <span className={`text-xs font-normal ${mutedText}`}>
                  ({toPersianDigits(listing.reviewCount)} نظر)
                </span>
              </span>
            </div>
          </div>
        </div>
      </article>
    );
  }

  // Standard clean Grid Card (uniform field order & baseline alignment)
  return (
    <article
      onClick={() => onSelect(listing.id)}
      className={`group flex flex-col rounded-2xl border overflow-hidden transition-all duration-200 hover:-translate-y-0.5 cursor-pointer ${cardSurface}`}
    >
      <div
        style={{ aspectRatio: '100 / 80' }}
        className="relative aspect-[100/80] w-full shrink-0 overflow-hidden"
      >
        <ListingMedia
          src={listing.images[0]}
          alt={listing.title}
          artType={listing.artType}
          className="w-full h-full"
          imgClassName="group-hover:scale-[1.03]"
        />
        <button
          type="button"
          onClick={handleFavoriteClick}
          aria-label={isFavorite ? 'حذف از نشان‌شده‌ها' : 'افزودن به نشان‌شده‌ها'}
          className={`absolute rounded-full bg-white/90 text-slate-700 flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer ${
            compact ? 'top-2 left-2 w-8 h-8' : 'top-3 left-3 w-9 h-9'
          }`}
        >
          <Heart
            className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
          />
        </button>
        {mediaCountBadge}
      </div>

      <div className={`flex-1 flex flex-col ${compact ? 'p-3' : 'p-4'}`}>
        {/* Quiet unboxed metadata line */}
        <div
          className={`flex items-center justify-between gap-2 ${compact ? 'text-[11px]' : 'text-xs'} ${mutedText}`}
        >
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {listing.city}، {listing.neighborhood}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 shrink-0 font-medium tabular-nums text-[#111827] dark:text-slate-200">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {toPersianDigits(listing.rating.toFixed(1))}
          </span>
        </div>

        <h3
          className={`font-bold leading-snug line-clamp-2 group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] transition-colors ${
            compact ? 'mt-1.5 text-sm min-h-[2.25rem]' : 'mt-2 text-[15px] min-h-[2.6rem]'
          }`}
        >
          {listing.title}
        </h3>

        {hasPromotion && <div className={compact ? 'mt-1.5' : 'mt-2'}>{promotionBadges}</div>}

        <div
          className={`flex items-center gap-2 ${compact ? 'mt-1.5 text-[11px]' : 'mt-2 text-xs'} ${mutedText}`}
        >
          {owner?.verified ? (
            <span className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              مالک تأیید شده
            </span>
          ) : (
            <span>کاربر عادی</span>
          )}
          <span aria-hidden="true">·</span>
          <span>{listing.postedAgo}</span>
        </div>

        {/* Baseline-aligned pricing footer */}
        <div
          className={`mt-auto border-t ${dividerClass} ${compact ? 'pt-2.5 space-y-1' : 'pt-3.5 space-y-1.5'}`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className={`${compact ? 'text-[11px]' : 'text-xs'} ${mutedText}`}>{displayPriceLabel}</span>
            <span
              className={`${compact ? 'text-sm' : 'text-[15px]'} font-extrabold tabular-nums ${priceText}`}
            >
              {formatToman(displayPriceValue)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className={mutedText}>ودیعه</span>
            <span className="font-medium tabular-nums opacity-85">
              {formatToman(listing.deposit)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};
