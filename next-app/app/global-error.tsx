'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
          <h1 className="text-xl font-extrabold">اختلال موقت در سرویس اجاره</h1>
          <p className="text-sm leading-7 text-slate-600">
            لطفاً چند لحظه دیگر دوباره تلاش کنید.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
          >
            بارگذاری مجدد
          </button>
        </div>
      </body>
    </html>
  );
}
