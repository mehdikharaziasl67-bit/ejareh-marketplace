'use client';

import Link from 'next/link';
import { useEffect } from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Next.js route error:', error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <div className="w-full rounded-3xl border border-[var(--app-border)] bg-[var(--app-surface)] p-8 shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300 text-xl font-black">
          !
        </div>
        <h1 className="text-xl font-extrabold">خطایی در بارگذاری این صفحه رخ داد</h1>
        <p className="text-sm leading-7 text-[var(--app-text-secondary)]">
          ممکن است اتصال موقتاً قطع شده باشد. لطفاً دوباره تلاش کنید یا به صفحه اصلی برگردید.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0D625B] cursor-pointer"
          >
            تلاش مجدد
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[var(--app-border)] px-5 py-2.5 text-xs font-bold transition hover:border-[#14B8A6]"
          >
            بازگشت به خانه
          </Link>
        </div>
      </div>
    </main>
  );
}
