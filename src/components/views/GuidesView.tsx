import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Clock, Plus } from 'lucide-react';
import { RENTAL_GUIDES } from '../../constants/guides';
import type { CategoryId, SiteGuide } from '../../types/marketplace';

interface GuidesViewProps {
  activeSlug?: string;
  guides?: SiteGuide[];
  onSelectGuide: (slug: string | null) => void;
  onBrowseCategory: (categoryId: CategoryId | 'all') => void;
  onOpenWizard: () => void;
}

export const GuidesView: React.FC<GuidesViewProps> = ({
  activeSlug,
  guides,
  onSelectGuide,
  onBrowseCategory,
  onOpenWizard,
}) => {
  const sourceGuides = guides && guides.length > 0 ? guides : RENTAL_GUIDES;
  const activeArticle = useMemo(
    () => (activeSlug ? sourceGuides.find((g) => g.slug === activeSlug) ?? null : null),
    [activeSlug, sourceGuides]
  );

  if (activeArticle) {
    return (
      <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 space-y-8">
        <button
          type="button"
          onClick={() => onSelectGuide(null)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F766E] dark:hover:text-[#2DD4BF] cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فهرست راهنماها</span>
        </button>

        <header className="space-y-3 border-b border-[#E2E8F0] dark:border-[#1E293B] pb-6">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              {activeArticle.categoryLabel}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {activeArticle.readTime}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug text-balance">
            {activeArticle.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
            {activeArticle.summary}
          </p>
        </header>

        <div className="space-y-7">
          {activeArticle.sections.map((section) => (
            <section
              key={section.heading}
              className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-3"
            >
              <h2 className="text-lg font-bold">{section.heading}</h2>
              {section.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="text-sm leading-8 text-slate-600 dark:text-slate-300"
                >
                  {p}
                </p>
              ))}
              {section.bullets && (
                <ul className="space-y-2 pt-2 text-sm text-slate-700 dark:text-slate-200">
                  {section.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#14B8A6] shrink-0 mt-1" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="rounded-2xl bg-[#111827] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="font-bold text-base">آماده ثبت آگهی یا اجاره امن هستید؟</div>
            <p className="text-xs text-slate-300">
              بدون کارمزد از اجاره‌گیرنده و همراه با رسید دیجیتال و عکس قبل و بعد از تحویل.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onBrowseCategory((activeArticle.searchCategoryId as CategoryId) || 'all')
              }
              className="px-4 py-2.5 rounded-xl border border-slate-600 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              مشاهده آگهی‌های مرتبط
            </button>
            <button
              type="button"
              onClick={onOpenWizard}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#14B8A6] hover:bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت آگهی</span>
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 space-y-10">
      <div className="max-w-2xl space-y-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
          <BookOpen className="w-4 h-4" />
          <span>راهنما و مقالات آموزشی اجاره</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-balance">
          همه چیز برای اجاره ایمن، به‌صرفه و بی‌دردسر
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          چک‌لیست‌های کاربردی تحویل کالا، نکات حقوقی و ضمانت، و راهنمای قیمت‌گذاری املاک و
          تجهیزات در پلتفرم اجاره.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sourceGuides.map((guide) => (
          <article
            key={guide.slug}
            onClick={() => onSelectGuide(guide.slug)}
            className="group rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] hover:border-[#14B8A6] p-6 flex flex-col justify-between gap-4 transition-colors cursor-pointer"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {guide.categoryLabel}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {guide.readTime}
                </span>
              </div>
              <h2 className="text-lg font-bold leading-snug group-hover:text-[#0F766E] dark:group-hover:text-[#2DD4BF] transition-colors">
                {guide.title}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {guide.summary}
              </p>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF]">
              <span>مطالعه کامل</span>
              <ArrowLeft className="w-4 h-4" />
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
