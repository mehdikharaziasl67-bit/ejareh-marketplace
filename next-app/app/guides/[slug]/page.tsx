import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadPublishedGuides } from '../../../lib/guides';
import { ShellGate } from '@/components/shell-gate';
import { AppFrame } from '@/components/app-frame';
import { GuidesShellPage } from '@/components/shell-pages';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const guides = await loadPublishedGuides();
  const guide = guides.find((g) => g.slug === slug);
  if (!guide) return {};
  return {
    title: guide.title,
    description: guide.summary.slice(0, 160),
    alternates: { canonical: `/guides/${guide.slug}` },
  };
}

async function GuideArticlePageSsr({ params }: { params: Params }) {
  const { slug } = await params;
  const guides = await loadPublishedGuides();
  const guide = guides.find((g) => g.slug === slug);
  if (!guide) notFound();

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{guide.categoryLabel}</p>
      <h1 className="mt-2 text-2xl font-extrabold leading-10">{guide.title}</h1>
      <p className="mt-2 text-xs text-[var(--app-text-secondary)]">{guide.readTime}</p>

      <article className="mt-8 space-y-8">
        {guide.sections.map((section, i) => (
          <section key={`${section.heading}-${i}`}>
            <h2 className="text-base font-extrabold">{section.heading}</h2>
            {section.paragraphs.map((paragraph, j) => (
              <p key={j} className="mt-3 text-sm leading-8 text-[var(--app-text-secondary)]">
                {paragraph}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-8 text-[var(--app-text-secondary)]">
                {section.bullets.map((bullet, j) => (
                  <li key={j}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>

      <div className="mt-12 rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center">
        <p className="text-sm leading-7 text-[var(--app-text-secondary)]">
          دنبال کالا یا تجهیزاتی برای اجاره هستید؟ همین حالا بین آگهی‌های فعال جستجو کنید.
        </p>
        <a
          href="/search"
          className="mt-4 inline-block rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700"
        >
          مشاهده آگهی‌ها
        </a>
      </div>
    </main>
  );
}

// Phase 3: guests/crawlers get the SSR page above (fallback); signed-in
// users get the full app shell for this URL instead.
export default async function GuideArticlePage({ params }: { params: Params }) {
  const ssrContent = await GuideArticlePageSsr({ params });
  const { slug } = await params;
  const serverShell = (await cookies()).has('ejareh_session');
  return (
    <ShellGate serverShell={serverShell} fallback={ssrContent}>
      <AppFrame><GuidesShellPage slug={slug} /></AppFrame>
    </ShellGate>
  );
}
