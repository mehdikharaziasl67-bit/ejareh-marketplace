export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-24 text-center">
      <h1 className="text-xl font-extrabold">صفحه پیدا نشد</h1>
      <p className="mt-3 text-sm text-[var(--app-text-secondary)]">
        این آگهی یا صفحه دیگر وجود ندارد یا حذف شده است.
      </p>
      <a
        href="/"
        className="mt-6 inline-block rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700"
      >
        بازگشت به صفحه اصلی
      </a>
    </main>
  );
}
