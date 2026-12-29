import type { Metadata } from 'next';
import {
  getMarketplaceData,
  getTopCategoriesForCity,
  getTopCitiesForCategory,
} from '@shared/db/repository.ts';
import { ListingCard } from '../../../../components/listing-card';
import { getSiteBaseUrl } from '../../../../lib/site';
import { getServerViewerId } from '../../../../lib/viewer';

// Programmatic landing page for "{category} rental in {city}" searches
// (e.g. /rent/electronics/مشهد). Always SSR: these pages are the SEO
// entry points for long-tail local queries and must render for everyone.
export const dynamic = 'force-dynamic';

type Params = Promise<{ category: string; city: string }>;

type MarketplaceResult = Awaited<ReturnType<typeof getMarketplaceData>>;

function comboPath(category: string, city: string): string {
  return `/rent/${encodeURIComponent(category)}/${encodeURIComponent(city)}`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { category, city } = await params;
  try {
    const data = await getMarketplaceData({ category, city, page: 1, limit: 1, light: true });
    const cat = data.categories.find((c) => c.id === category);
    const name = cat?.name ?? category;
    const count = data.pagination?.total ?? 0;
    const title =
      count > 0
        ? `اجاره ${name} در ${city} — ${count.toLocaleString('fa-IR')} آگهی فعال`
        : `اجاره ${name} در ${city}`;
    const description =
      count > 0
        ? `${count.toLocaleString('fa-IR')} آگهی اجاره ${name} در ${city}؛ مشاهده قیمت روزانه و شرایط اجاره بدون واسطه، با رسید دیجیتال و قرارداد مطمئن.`
        : `آگهی‌های اجاره ${name} در ${city}؛ مشاهده قیمت و شرایط اجاره بدون واسطه.`;
    return {
      title,
      description,
      alternates: { canonical: comboPath(category, city) },
      openGraph: { title, description, type: 'website' },
    };
  } catch {
    return {};
  }
}

export default async function RentComboPage({ params }: { params: Params }) {
  const { category, city } = await params;
  let data: MarketplaceResult | null = null;
  let topCities: { city: string; count: number }[] = [];
  let topCats: { categoryId: string; count: number }[] = [];
  let dbUnavailable = false;
  try {
    const viewerId = await getServerViewerId();
    const [marketplace, cities, cats] = await Promise.all([
      getMarketplaceData({
        category,
        city,
        page: 1,
        limit: 24,
        excludeOwnerId: viewerId ?? undefined,
        light: true,
      }),
      getTopCitiesForCategory(category, 13).catch(() => []),
      getTopCategoriesForCity(city, 13).catch(() => []),
    ]);
    data = marketplace;
    topCities = cities;
    topCats = cats;
  } catch {
    dbUnavailable = true;
  }

  const listings = data?.listings ?? [];
  const categories = data?.categories ?? [];
  const total = data?.pagination?.total ?? listings.length;
  const name = categories.find((c) => c.id === category)?.name ?? category;
  const baseUrl = getSiteBaseUrl();

  const otherCities = topCities.filter((t) => t.city !== city).slice(0, 12);
  const otherCats = topCats
    .filter((t) => t.categoryId !== category)
    .slice(0, 12)
    .map((t) => ({
      ...t,
      name: categories.find((c) => c.id === t.categoryId)?.name ?? t.categoryId,
    }));

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'خانه', item: `${baseUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: `اجاره ${name}`,
        item: `${baseUrl}/category/${encodeURIComponent(category)}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: `اجاره ${name} در ${city}`,
        item: `${baseUrl}${comboPath(category, city)}`,
      },
    ],
  };

  const itemListLd =
    listings.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: `اجاره ${name} در ${city}`,
          numberOfItems: listings.length,
          itemListElement: listings.slice(0, 10).map((l, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: {
              '@type': 'Product',
              name: l.title,
              url: `${baseUrl}/listing/${l.id}`,
            },
          })),
        }
      : null;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c'),
        }}
      />
      {itemListLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(itemListLd).replace(/</g, '\\u003c'),
          }}
        />
      )}

      <h1 className="text-xl font-extrabold sm:text-2xl">اجاره {name} در {city}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-8 text-[var(--app-text-secondary)]">
        {total > 0
          ? `در حال حاضر ${total.toLocaleString('fa-IR')} آگهی فعال اجاره ${name} در ${city} در اجاره ثبت شده است. قیمت‌ها به‌صورت روزانه و ماهانه مشخص شده‌اند و بدون واسطه با مالک در ارتباط خواهید بود؛ همه اجاره‌ها با رسید دیجیتال و قرارداد مطمئن انجام می‌شوند.`
          : `هنوز آگهی فعالی برای اجاره ${name} در ${city} ثبت نشده است. اگر ${name} دارید، اولین نفری باشید که آن را در ${city} اجاره می‌دهد و به هزاران اجاره‌گیرنده در این شهر دسترسی داشته باشید.`}
      </p>

      {dbUnavailable ? (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
        </p>
      ) : listings.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--app-border)] px-4 py-10 text-center">
          <p className="text-sm text-[var(--app-text-secondary)]">
            در حال حاضر آگهی فعالی برای اجاره {name} در {city} ثبت نشده است.
          </p>
          <a
            href="/wizard"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#0D625B]"
          >
            ثبت آگهی اجاره {name} در {city}
          </a>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {otherCities.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-extrabold">اجاره {name} در شهرهای دیگر</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {otherCities.map((t) => (
              <a
                key={t.city}
                href={comboPath(category, t.city)}
                className="rounded-full border border-[var(--app-border)] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold transition hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF]"
              >
                اجاره {name} در {t.city}
                <span className="mr-1 tabular-nums text-[var(--app-text-secondary)]">
                  ({t.count.toLocaleString('fa-IR')})
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {otherCats.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-extrabold">سایر اجاره‌ها در {city}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {otherCats.map((t) => (
              <a
                key={t.categoryId}
                href={comboPath(t.categoryId, city)}
                className="rounded-full border border-[var(--app-border)] bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-semibold transition hover:border-[#14B8A6] hover:text-[#0F766E] dark:hover:text-[#2DD4BF]"
              >
                اجاره {t.name} در {city}
                <span className="mr-1 tabular-nums text-[var(--app-text-secondary)]">
                  ({t.count.toLocaleString('fa-IR')})
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
