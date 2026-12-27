import { Camera, Video } from 'lucide-react';
import type { getMarketplaceData } from '@shared/db/repository.ts';
import { formatToman, toPersianDigits } from '@shared/utils/format.ts';

/** Listing shape returned by the shared marketplace repository. */
export type MarketplaceListing = Awaited<ReturnType<typeof getMarketplaceData>>['listings'][number];

/** Server-rendered listing card (no client JS) used by public SSR pages. */
export function ListingCard({ listing }: { listing: MarketplaceListing }) {
  const image = Array.isArray(listing.images) ? listing.images[0] : undefined;
  const imageCount = Array.isArray(listing.images) ? listing.images.length : 0;
  const hasVideo = (listing as { hasVideo?: boolean }).hasVideo === true;
  return (
    <a
      href={`/listing/${listing.id}`}
      className="group block overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-sm transition hover:shadow-md"
    >
      <div
        style={{ aspectRatio: '100 / 80' }}
        className="relative aspect-[100/80] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
      >
        {image ? (
          <img
            src={image}
            alt={listing.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            بدون تصویر
          </div>
        )}
        {(imageCount > 0 || hasVideo) && (
          <div className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white shadow-sm backdrop-blur-sm">
            {imageCount > 0 && (
              <span className="inline-flex items-center gap-1">
                <Camera className="h-3 w-3" />
                {toPersianDigits(imageCount)}
              </span>
            )}
            {imageCount > 0 && hasVideo && <span aria-hidden="true" className="h-3 w-px bg-white/40" />}
            {hasVideo && (
              <span className="inline-flex items-center gap-1">
                <Video className="h-3 w-3" />
                ویدیو
              </span>
            )}
          </div>
        )}
      </div>
      <div className="space-y-1 p-3">
        <h3 className="line-clamp-1 text-[13px] font-bold leading-snug text-[var(--app-text)]">{listing.title}</h3>
        <p className="truncate text-[11px] text-[var(--app-text-secondary)]">
          {listing.city}
          {listing.neighborhood ? ` • ${listing.neighborhood}` : ''}
        </p>
        <p className="pt-0.5 text-[13px] font-extrabold text-teal-700 dark:text-teal-300">
          {formatToman(listing.priceDaily)}{' '}
          <span className="text-[10px] font-medium text-[var(--app-text-secondary)]">تومان / روز</span>
        </p>
      </div>
    </a>
  );
}
