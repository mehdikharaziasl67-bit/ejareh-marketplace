import type { Metadata } from 'next';
import {
  getMarketplaceData,
  getPriceRangeActiveListings,
  getTopCitiesForCategory,
} from '@shared/db/repository.ts';
import { formatToman } from '@shared/utils/format.ts';
import { ListingCard } from '../../../components/listing-card';
import { ShellGate } from '@/components/shell-gate';
import { SearchShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';
import { getServerViewerId } from '../../../lib/viewer';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  try {
    const data = await getMarketplaceData({ category: id, page: 1, limit: 1, light: true });
    const cat = data.categories.find((c) => c.id === id);
    const name = cat?.name ?? id;
    const count = cat?.count ?? 0;
    const title =
      count > 0 ? `اجاره ${name} — ${count.toLocaleString('fa-IR')} آگهی فعال` : `اجاره ${name}`;
    const description =
      count > 0
        ? `${count.toLocaleString('fa-IR')} آگهی اجاره ${name} در سراسر ایران؛ مشاهده قیمت روزانه و ماهانه، مشخصات و شرایط اجاره بدون واسطه.`
        : `آگهی‌های اجاره ${name} در سراسر ایران؛ مشاهده قیمت، مشخصات و شرایط اجاره.`;
    return {
      title,
      description,
      alternates: { canonical: `/category/${id}` },
      openGraph: { title, description, type: 'website' },
    };
  } catch {
    return {};
  }
}

async function CategoryPageSsr({ params }: { params: Params }) {
  const { id } = await params;
  let listings: Awaited<ReturnType<typeof getMarketplaceData>>['listings'] = [];
  let categories: Awaited<ReturnType<typeof getMarketplaceData>>['categories'] = [];
  let dbUnavailable = false;
  try {
    const viewerId = await getServerViewerId();
    const data = await getMarketplaceData({
      category: id,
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
  const name = categories.find((c) => c.id === id)?.name ?? id;

  const [topCities, priceRange] = await Promise.all([
    getTopCitiesForCategory(id, 12).catch(() => []),
    getPriceRangeActiveListings({ categoryId: id }).catch(() => null),
  ]);

  const faqItems = priceRange
    ? [
        {
          q: `قیمت اجاره ${name} چقدر است؟`,
          a: `قیمت روزانه اجاره ${name} در اجاره از ${formatToman(priceRange.min)} تا ${formatToman(priceRange.max)} متغیر است و به شهر، مدت اجاره و شرایط هر آگهی بستگی دارد.`,
        },
        {
          q: `چطور می‌توانم ${name} اجاره کنم؟`,
          a: `آگهی ${name} موردنظرتان را انتخاب کنید، بازه تاریخ و تعداد روز را مشخص و درخواست اجاره ثبت کنید. پس از تأیید مالک، تحویل با رسید دیجیتال و عکس انجام می‌شود و هزینه‌ها به‌صورت شفاف در صورتحساب نمایش داده می‌شوند.`,
        },
        {
          q: `برای اجاره ${name} چه مدارکی لازم است؟`,
          a: `مدارک موردنیاز هر آگهی در صفحه همان آگهی نوشته شده است. معمولاً کارت ملی و یک مدرک تضمینی لازم است؛ شرایط دقیق در توضیحات هر آگهی آمده است.`,
        },
      ]
    : [];
  const faqLd =
    faqItems.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqItems.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        }
      : null;

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-xl font-extrabold sm:text-2xl">اجاره {name}</h1>
      {dbUnavailable ? (
        <p className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
        </p>
      ) : listings.length === 0 ? (
        <p className="mt-6 text-sm text-[var(--app-text-secondary)]">در این دسته هنوز آگهی فعالی ثبت نشده است.</p>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} />
          ))}
        </div>
      )}

      {topCities.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-extrabold">اجاره {name} در شهرهای مختلف</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {topCities.map((t) => (
              <a
                key={t.city}
                href={`/rent/${encodeURIComponent(id)}/${encodeURIComponent(t.city)}`}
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

      {faqItems.length > 0 && (
        <section className="mt-10 max-w-3xl">
          <h2 className="text-sm font-extrabold">سوالات متداول اجاره {name}</h2>
          <dl className="mt-3 space-y-4">
            {faqItems.map((f) => (
              <div key={f.q}>
                <dt className="text-sm font-bold">{f.q}</dt>
                <dd className="mt-1 text-sm leading-7 text-[var(--app-text-secondary)]">{f.a}</dd>
              </div>
            ))}
          </dl>
          {faqLd && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(faqLd).replace(/</g, '\\u003c'),
              }}
            />
          )}
        </section>
      )}
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function CategoryPage({ params }: { params: Params }) {
  const ssrContent = await CategoryPageSsr({ params });
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <SearchShellPage />
    </ShellGate>
  );
}
