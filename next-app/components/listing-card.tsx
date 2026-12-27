import type { getMarketplaceData } from '@shared/db/repository.ts';
import { formatToman } from '@shared/utils/format.ts';

/** Listing shape returned by the shared marketplace repository. */
export type MarketplaceListing = Awaited<ReturnType<typeof getMarketplaceData>>['listings'][number];

/** Server-rendered listing card (no client JS) used by public SSR pages. */
export function ListingCard({ listing }: { listing: MarketplaceListing }) {
  const image = Array.isArray(listing.images) ? listing.images[0] : undefined;
  return (
    <a
      href={`/listing/${listing.id}`}
      className="group block overflow-hidden rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] shadow-sm transition hover:shadow-md"
    >
      <div
        style={{ aspectRatio: '100 / 80' }}
        className="aspect-[100/80] w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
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
      </div>
      <div className="space-y-1.5 p-4">
        <h3 className="line-clamp-1 text-sm font-bold text-[var(--app-text)]">{listing.title}</h3>
        <p className="text-xs text-[var(--app-text-secondary)]">
          {listing.city}
          {listing.neighborhood ? ` • ${listing.neighborhood}` : ''}
        </p>
        <p className="pt-1 text-sm font-extrabold text-teal-700 dark:text-teal-300">
          {formatToman(listing.priceDaily)}{' '}
          <span className="text-[11px] font-medium text-[var(--app-text-secondary)]">تومان / روز</span>
        </p>
      </div>
    </a>
  );
}
