import { getMarketplaceData } from '@shared/db/repository.ts';
import { ListingCard } from '../components/listing-card';
import { ShellGate } from '@/components/shell-gate';
import { HomeShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';
import { getServerViewerId } from '../lib/viewer';

// Always fetch fresh marketplace data on the server (never prerendered
// against a build-time database).
export const dynamic = 'force-dynamic';

async function HomePageSsr() {
  let categories: Awaited<ReturnType<typeof getMarketplaceData>>['categories'] = [];
  let listings: Awaited<ReturnType<typeof getMarketplaceData>>['listings'] = [];
  let dbUnavailable = false;
  try {
    const viewerId = await getServerViewerId();
    const data = await getMarketplaceData({
      excludeOwnerId: viewerId ?? undefined,
      light: true,
    });
    categories = data.categories;
    listings = data.listings;
  } catch {
    dbUnavailable = true;
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <section className="rounded-3xl bg-[var(--app-surface)] border border-[var(--app-border)] px-6 py-12 text-center shadow-sm">
        <h1 className="text-2xl font-extrabold sm:text-3xl">بازار هوشمند اجاره کالا، تجهیزات و املاک</h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-[var(--app-text-secondary)]">
          به‌جای خرید وسایل کم‌مصرف، هوشمندانه اجاره کنید؛ با رسید دیجیتال، عکس تحویل و تقویم کامل شمسی.
        </p>
        <form action="/search" method="get" className="mx-auto mt-6 flex max-w-xl gap-2">
          <input
            type="search"
            name="q"
            placeholder="دنبال چه چیزی هستید؟ دوربین، ابزار، خودرو…"
            className="min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            className="shrink-0 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-teal-700"
          >
            جستجو
          </button>
        </form>
      </section>

      {categories.length > 0 && (
        <section className="mt-10">
          <h2 className="text-base font-extrabold">دسته‌بندی‌ها</h2>
          <ul className="mt-4 flex flex-wrap gap-2">
            {categories.map((c) => (
              <li key={c.id}>
                <a
                  href={`/category/${c.id}`}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-sm font-medium transition hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300"
                >
                  {c.name}
                  <span className="text-xs text-[var(--app-text-secondary)]">{c.count} آگهی</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-base font-extrabold">تازه‌ترین آگهی‌ها</h2>
        {dbUnavailable ? (
          <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            در حال حاضر اتصال به پایگاه داده برقرار نیست؛ لطفاً چند دقیقه دیگر تلاش کنید.
          </p>
        ) : listings.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--app-text-secondary)]">هنوز آگهی فعالی ثبت نشده است.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function HomePage() {
  const ssrContent = await HomePageSsr();
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <HomeShellPage />
    </ShellGate>
  );
}
