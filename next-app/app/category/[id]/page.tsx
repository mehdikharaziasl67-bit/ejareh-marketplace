import type { Metadata } from 'next';
import { getMarketplaceData } from '@shared/db/repository.ts';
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
    const data = await getMarketplaceData({ category: id, page: 1, limit: 1 });
    const cat = data.categories.find((c) => c.id === id);
    const name = cat?.name ?? id;
    return {
      title: `اجاره ${name}`,
      description: `آگهی‌های اجاره ${name} در سراسر ایران؛ مشاهده قیمت، مشخصات و شرایط اجاره.`,
      alternates: { canonical: `/category/${id}` },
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
    });
    listings = data.listings;
    categories = data.categories;
  } catch {
    dbUnavailable = true;
  }
  const name = categories.find((c) => c.id === id)?.name ?? id;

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
