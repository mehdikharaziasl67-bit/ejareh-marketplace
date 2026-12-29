import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getListingDetailData, recordListingView } from '@shared/db/repository.ts';
import { getServerAnonViewerKey, getServerViewerId } from '../../../lib/viewer';
import { formatToman } from '@shared/utils/format.ts';
import { getSiteBaseUrl } from '../../../lib/site';
import { ListingCard } from '../../../components/listing-card';
import { ShellGate } from '@/components/shell-gate';
import { ListingShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;
type DetailData = Awaited<ReturnType<typeof getListingDetailData>>;

function listingDescription(listing: NonNullable<DetailData>['listing']): string {
  const parts = [
    `${listing.title} برای اجاره در ${listing.city}`,
    listing.neighborhood ? `(${listing.neighborhood})` : '',
    `قیمت روزانه ${formatToman(listing.priceDaily)} تومان`,
    listing.deposit ? `ودیعه ${formatToman(listing.deposit)} تومان` : '',
  ];
  return parts.join(' ').trim().slice(0, 160);
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) return {};
  try {
    const data = await getListingDetailData(num);
    if (!data) return {};
    const { listing } = data;
    const url = `/listing/${listing.id}`;
    const description = listingDescription(listing);
    // OpenGraph/Twitter validators only fetch http(s) image URLs; listing
    // photos stored as data URLs cannot be used as social preview images.
    const image = (Array.isArray(listing.images) ? listing.images : []).find((src) =>
      /^https?:\/\//i.test(src)
    );
    return {
      title: listing.title,
      description,
      alternates: { canonical: url },
      openGraph: {
        title: listing.title,
        description,
        url,
        type: 'website',
        images: image ? [{ url: image, alt: listing.title }] : undefined,
      },
      twitter: {
        card: 'summary_large_image',
        title: listing.title,
        description,
        images: image ? [image] : undefined,
      },
    };
  } catch {
    return {};
  }
}

async function ListingDetailPageSsr({ params }: { params: Params }) {
  const { id } = await params;
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) notFound();

  let data: DetailData = null;
  let dbUnavailable = false;
  try {
    data = await getListingDetailData(num);
  } catch {
    dbUnavailable = true;
  }
  if (!dbUnavailable && !data) notFound();

  if (dbUnavailable || !data) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
        </p>
      </main>
    );
  }

  const { listing, similarListings, owners } = data;

  // View tracking + owner banner: the owner's own visit is never counted.
  const viewerId = await getServerViewerId();
  const isOwnerViewer = viewerId !== null && viewerId === Number(listing.ownerId);
  try {
    await recordListingView({
      listingId: num,
      userId: viewerId,
      anonKey: viewerId ? undefined : await getServerAnonViewerKey(),
    });
  } catch {
    // View tracking must never break the public listing page.
  }

  const owner = owners[listing.ownerId];
  const images = Array.isArray(listing.images) ? listing.images : [];
  const baseUrl = getSiteBaseUrl();
  const httpImages = images.filter((src) => /^https?:\/\//i.test(src));
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: listing.title,
    description: listing.description || listingDescription(listing),
    image: httpImages.length > 0 ? httpImages : undefined,
    sku: String(listing.id),
    url: `${baseUrl}/listing/${listing.id}`,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'IRR',
      price: Math.max(0, Math.round(Number(listing.priceDaily) * 10)),
      availability:
        listing.status === 'active'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      url: `${baseUrl}/listing/${listing.id}`,
    },
    ...(listing.reviewCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(listing.rating.toFixed(1)),
            reviewCount: listing.reviewCount,
          },
        }
      : {}),
  };

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'خانه', item: `${baseUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: `اجاره در ${listing.city}`,
        item: `${baseUrl}/city/${encodeURIComponent(listing.city)}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: listing.title,
        item: `${baseUrl}/listing/${listing.id}`,
      },
    ],
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {isOwnerViewer && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300 bg-teal-50 px-4 py-3 dark:border-teal-800 dark:bg-teal-950/40">
          <p className="text-sm font-bold text-teal-800 dark:text-teal-200">
            این آگهی شماست — آمار بازدید و درخواست‌ها در پنل کاربری قابل مشاهده است.
          </p>
          <a
            href="/dashboard"
            className="rounded-xl bg-[#0F766E] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#0D625B]"
          >
            مشاهده آمار و مدیریت آگهی
          </a>
        </div>
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbLd).replace(/</g, '\\u003c'),
        }}
      />
      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div>
          {images.length > 0 ? (
            <>
              <img
                src={images[0]}
                alt={listing.title}
                fetchPriority="high"
                style={{ aspectRatio: '100 / 80' }}
                className="aspect-[100/80] w-full rounded-3xl border border-[var(--app-border)] object-cover"
              />
              {images.length > 1 && (
                <div className="mt-3 grid grid-cols-4 gap-3">
                  {images.slice(1, 5).map((src, i) => (
                    <img
                      key={`${src}-${i}`}
                      src={src}
                      alt={`${listing.title} - تصویر ${i + 2}`}
                      loading="lazy"
                      style={{ aspectRatio: '100 / 80' }}
                      className="aspect-[100/80] w-full rounded-xl border border-[var(--app-border)] object-cover"
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex aspect-[100/80] items-center justify-center rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] text-sm text-slate-400">
              بدون تصویر
            </div>
          )}

          <section className="mt-8 rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6">
            <h2 className="text-base font-extrabold">توضیحات</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-8 text-[var(--app-text-secondary)]">
              {listing.description}
            </p>
          </section>

          {listing.specs && listing.specs.length > 0 && (
            <section className="mt-6 rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6">
              <h2 className="text-base font-extrabold">مشخصات</h2>
              <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {listing.specs.map((spec, i) => (
                  <div key={`${spec.label}-${i}`} className="flex items-center justify-between gap-4 border-b border-[var(--app-border)] pb-2 text-sm">
                    <dt className="text-[var(--app-text-secondary)]">{spec.label}</dt>
                    <dd className="font-medium">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {listing.rules && listing.rules.length > 0 && (
            <section className="mt-6 rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6">
              <h2 className="text-base font-extrabold">شرایط اجاره</h2>
              <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-7 text-[var(--app-text-secondary)]">
                {listing.rules.map((rule, i) => (
                  <li key={i}>{rule}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6">
            <h1 className="text-lg font-extrabold leading-8">{listing.title}</h1>
            <p className="mt-2 text-sm text-[var(--app-text-secondary)]">
              {listing.city}
              {listing.neighborhood ? ` • ${listing.neighborhood}` : ''}
            </p>
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-[var(--app-text-secondary)]">اجاره روزانه</dt>
                <dd className="font-extrabold text-teal-700 dark:text-teal-300">{formatToman(listing.priceDaily)} تومان</dd>
              </div>
              {listing.priceWeekly ? (
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--app-text-secondary)]">اجاره هفتگی</dt>
                  <dd className="font-medium">{formatToman(listing.priceWeekly)} تومان</dd>
                </div>
              ) : null}
              {listing.priceMonthly ? (
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--app-text-secondary)]">اجاره ماهانه</dt>
                  <dd className="font-medium">{formatToman(listing.priceMonthly)} تومان</dd>
                </div>
              ) : null}
              {listing.deposit ? (
                <div className="flex items-center justify-between">
                  <dt className="text-[var(--app-text-secondary)]">ودیعه</dt>
                  <dd className="font-medium">{formatToman(listing.deposit)} تومان</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-5 rounded-2xl bg-[var(--app-surface-muted)] px-4 py-3 text-xs leading-6 text-[var(--app-text-secondary)]">
              برای ثبت درخواست اجاره و گفتگو با مالک، وارد حساب کاربری شوید. تحویل و بازگشت کالا با رسید دیجیتال و عکس ثبت می‌شود.
            </p>
          </section>

          {owner && (
            <section className="rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6">
              <h2 className="text-sm font-extrabold">مالک آگهی</h2>
              <p className="mt-2 text-sm">{owner.name}</p>
            </section>
          )}
        </aside>
      </div>

      {similarListings.length > 0 && (
        <section className="mt-12">
          <h2 className="text-base font-extrabold">آگهی‌های مشابه</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {similarListings.slice(0, 5).map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function ListingDetailPage({ params }: { params: Params }) {
  const ssrContent = await ListingDetailPageSsr({ params });
  const { id } = await params;
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <ListingShellPage id={id} />
    </ShellGate>
  );
}
