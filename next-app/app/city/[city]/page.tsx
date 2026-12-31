import type { Metadata } from 'next';
import {
  countActivePublicListings,
  getMarketplaceData,
  getTopCategoriesForCity,
} from '@shared/db/repository.ts';
import { ListingCard } from '../../../components/listing-card';
import { ShellGate } from '@/components/shell-gate';
import { SearchShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';
import { getServerViewerId } from '../../../lib/viewer';

export const dynamic = 'force-dynamic';

type Params = Promise<{ city: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { city } = await params;
  let count = 0;
  try {
    count = await countActivePublicListings({ city });
  } catch {
    count = 0;
  }
  const title =
    count > 0
      ? `اجاره کالا در ${city} — ${count.toLocaleString('fa-IR')} آگهی فعال`
      : `اجاره کالا در ${city}`;
  const description =
    count > 0
      ? `${count.toLocaleString('fa-IR')} آگهی اجاره کالا و تجهیزات در ${city}؛ مشاهده قیمت روزانه، مشخصات و شرایط اجاره در محله‌های ${city} بدون واسطه.`
      : `آگهی‌های اجاره کالا و تجهیزات در ${city}؛ مشاهده قیمت و شرایط اجاره.`;
  return {
    title,
    description,
    alternates: { canonical: `/city/${encodeURIComponent(city)}` },
    openGraph: { title, description, type: 'website' },
  };
}

async function CityPageSsr({ params }: { params: Params }) {
  const { city } = await params;
  let listings: Awaited<ReturnType<typeof getMarketplaceData>>['listings'] = [];
  let categories: Awaited<ReturnType<typeof getMarketplaceData>>['categories'] = [];
  let dbUnavailable = false;
  try {
    const viewerId = await getServerViewerId();
    const data = await getMarketplaceData({
      city,
      page: 1,
      limit: 24,
      excludeOwnerId: viewerId ?? undefined,
      light: true,
    });
    listings = data.listings;
    categories = data.categories;
  } catch {
    dbUnavailable = true;
  }

  const topCats = await getTopCategoriesForCity(city, 12).catch(() => []);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-xl font-extrabold sm:text-2xl">اجاره کالا در {city}</h1>
      {dbUnavailable ? (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
        </p>
      ) : listings.length === 0 ? (
        <p className="mt-6 text-sm text-[var(--app-text-secondary)]">در این شهر هنوز آگهی فعالی ثبت نشده است.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {topCats.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-extrabold">دسته‌های محبوب در {city}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {topCats.map((t) => {
              const catName =
                categories.find((c) => c.id === t.categoryId)?.name ?? t.categoryId;
              return (
                <a
                  key={t.categoryId}
                  href={`/rent/${encodeURIComponent(t.categoryId)}/${encodeURIComponent(city)}`}
                  className="rounded-full border border-[var(--app-border)] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold transition hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF]"
                >
                  اجاره {catName} در {city}
                  <span className="mr-1 tabular-nums text-[var(--app-text-secondary)]">
                    ({t.count.toLocaleString('fa-IR')})
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function CityPage({ params }: { params: Params }) {
  const ssrContent = await CityPageSsr({ params });
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <SearchShellPage />
    </ShellGate>
  );
}
