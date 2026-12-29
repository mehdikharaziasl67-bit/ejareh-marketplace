import type { Metadata } from 'next';
import { Search } from 'lucide-react';
import { getMarketplaceData } from '@shared/db/repository.ts';
import { CITIES } from '@shared/constants/marketplace.ts';
import { SEARCH_SORT_OPTIONS, type SearchSortKey } from '@shared/types/marketplace.ts';
import { ListingCard } from '../../components/listing-card';
import { ShellGate } from '@/components/shell-gate';
import { SearchShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';
import { getServerViewerId } from '../../lib/viewer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'جستجوی آگهی‌ها',
  description: 'جستجو و فیلتر آگهی‌های اجاره کالا، تجهیزات و املاک در سراسر ایران.',
  // Query-string result pages must not compete with category/city pages in
  // the index; links on them still pass ranking signals.
  robots: { index: false, follow: true },
  alternates: { canonical: '/search' },
};

type SearchParams = Promise<{
  q?: string;
  cat?: string;
  city?: string;
  sort?: string;
  page?: string;
}>;

const SORT_OPTIONS = SEARCH_SORT_OPTIONS;

function parseSort(value?: string): SearchSortKey {
  return SORT_OPTIONS.some((o) => o.value === value) ? (value as SearchSortKey) : 'priority';
}

async function SearchPageSsr({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1);
  const sort = parseSort(sp.sort);

  let categories: Awaited<ReturnType<typeof getMarketplaceData>>['categories'] = [];
  let listings: Awaited<ReturnType<typeof getMarketplaceData>>['listings'] = [];
  let pagination: Awaited<ReturnType<typeof getMarketplaceData>>['pagination'] | null = null;
  let dbUnavailable = false;
  try {
    const viewerId = await getServerViewerId();
    const data = await getMarketplaceData({
      excludeOwnerId: viewerId ?? undefined,
      q: sp.q?.trim() || undefined,
      category: sp.cat && sp.cat !== 'all' ? sp.cat : undefined,
      city: sp.city && sp.city !== 'همه شهرها' ? sp.city : undefined,
      sort,
      page,
      limit: 24,
      light: true,
    });
    categories = data.categories;
    listings = data.listings;
    pagination = data.pagination;
  } catch {
    dbUnavailable = true;
  }

  const pageHref = (target: number) => {
    const qs = new URLSearchParams();
    if (sp.q) qs.set('q', sp.q);
    if (sp.cat) qs.set('cat', sp.cat);
    if (sp.city) qs.set('city', sp.city);
    if (sort !== 'newest') qs.set('sort', sort);
    qs.set('page', String(target));
    return `/search?${qs.toString()}`;
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-xl font-extrabold sm:text-2xl">جستجوی آگهی‌ها</h1>

      <form
        action="/search"
        method="get"
        className="mt-6 grid gap-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <div className="flex h-12 min-w-0 items-center gap-2 rounded-xl border border-[var(--app-border)] bg-white px-3 transition-colors focus-within:border-teal-600 focus-within:ring-2 focus-within:ring-teal-500/15 dark:bg-slate-900">
          <Search className="h-[18px] w-[18px] shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ''}
            placeholder="جستجو در آگهی‌ها…"
            aria-label="جستجوی آگهی‌ها"
            className="h-full w-full min-w-0 bg-transparent text-sm font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>
        <select
          name="cat"
          defaultValue={sp.cat ?? 'all'}
          aria-label="دسته‌بندی"
          className="h-12 rounded-xl border border-[var(--app-border)] bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-900 dark:text-white"
        >
          <option value="all">همه دسته‌ها</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          name="city"
          defaultValue={sp.city ?? 'همه شهرها'}
          aria-label="شهر"
          className="h-12 rounded-xl border border-[var(--app-border)] bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-900 dark:text-white"
        >
          {CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-12 rounded-xl bg-teal-600 px-5 text-sm font-bold text-white transition hover:bg-teal-700"
        >
          اعمال فیلتر
        </button>
      </form>

      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-[var(--app-text-secondary)]">
          {pagination ? `${pagination.total} آگهی پیدا شد` : ''}
        </p>
        <form action="/search" method="get" className="flex items-center gap-2 text-sm">
          <input type="hidden" name="q" value={sp.q ?? ''} />
          <input type="hidden" name="cat" value={sp.cat ?? 'all'} />
          <input type="hidden" name="city" value={sp.city ?? 'همه شهرها'} />
          <label htmlFor="sort" className="text-[var(--app-text-secondary)]">مرتب‌سازی:</label>
          <select
            id="sort"
            name="sort"
            defaultValue={sort}
            className="rounded-lg border border-[var(--app-border)] bg-white px-2 py-1.5 text-sm text-slate-900 dark:bg-slate-900 dark:text-white"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-lg border border-[var(--app-border)] px-3 py-1.5 font-medium transition hover:border-teal-500">
            اعمال
          </button>
        </form>
      </div>

      {dbUnavailable ? (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
        </p>
      ) : listings.length === 0 ? (
        <p className="mt-6 text-sm text-[var(--app-text-secondary)]">آگهی‌ای با این مشخصات پیدا نشد.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3 text-sm" aria-label="صفحه‌بندی">
          {pagination.page > 1 && (
            <a href={pageHref(pagination.page - 1)} className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-2 font-medium transition hover:border-teal-500">
              صفحه قبل
            </a>
          )}
          <span className="text-[var(--app-text-secondary)]">
            صفحه {pagination.page} از {pagination.totalPages}
          </span>
          {pagination.page < pagination.totalPages && (
            <a href={pageHref(pagination.page + 1)} className="rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-2 font-medium transition hover:border-teal-500">
              صفحه بعد
            </a>
          )}
        </nav>
      )}
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const ssrContent = await SearchPageSsr({ searchParams });
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <SearchShellPage />
    </ShellGate>
  );
}
