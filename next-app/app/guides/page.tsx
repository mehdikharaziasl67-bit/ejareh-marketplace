import type { Metadata } from 'next';
import { loadPublishedGuides } from '../../lib/guides';
import { ShellGate } from '@/components/shell-gate';
import { AppFrame } from '@/components/app-frame';
import { GuidesShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'راهنمای اجاره',
  description: 'آموزش اجاره امن کالا و تجهیزات؛ چک‌لیست تحویل، قرارداد و نکات حقوقی اجاره.',
};

async function GuidesPageSsr() {
  const guides = await loadPublishedGuides();

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-xl font-extrabold sm:text-2xl">راهنمای اجاره</h1>
      <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--app-text-secondary)]">
        راهنماهای کاربردی برای اجاره امن و بدون دردسر؛ از چک‌لیست تحویل کالا تا نکات قرارداد و بازگشت ودیعه.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {guides.map((guide) => (
          <a
            key={guide.slug}
            href={`/guides/${guide.slug}`}
            className="group rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 shadow-sm transition hover:shadow-md"
          >
            <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{guide.categoryLabel}</p>
            <h2 className="mt-2 text-base font-extrabold leading-7 group-hover:text-teal-700 dark:group-hover:text-teal-300">
              {guide.title}
            </h2>
            <p className="mt-2 line-clamp-3 text-sm leading-7 text-[var(--app-text-secondary)]">{guide.summary}</p>
            <p className="mt-4 text-xs text-[var(--app-text-secondary)]">{guide.readTime}</p>
          </a>
        ))}
      </div>
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function GuidesPage() {
  const ssrContent = await GuidesPageSsr();
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <AppFrame><GuidesShellPage /></AppFrame>
    </ShellGate>
  );
}
