import React, { useState } from 'react';
import { BookOpen, Eye, EyeOff, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import {
  apiAdminCreateGuide,
  apiAdminDeleteGuide,
  apiAdminUpdateGuide,
} from '../../lib/api';
import type { SiteGuide } from '../../types/marketplace';

interface AdminGuidesManagerProps {
  guides: SiteGuide[];
  onRefresh: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

interface EditableSection {
  heading: string;
  bodyText: string;
  bulletsText: string;
}

const emptySection = (): EditableSection => ({
  heading: '',
  bodyText: '',
  bulletsText: '',
});

export const AdminGuidesManager: React.FC<AdminGuidesManagerProps> = ({
  guides,
  onRefresh,
  onShowToast,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('اجاره ایمن');
  const [readTime, setReadTime] = useState('۳ دقیقه مطالعه');
  const [summary, setSummary] = useState('');
  const [searchCategoryId, setSearchCategoryId] = useState('');
  const [published, setPublished] = useState(true);
  const [sections, setSections] = useState<EditableSection[]>([emptySection()]);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setShowForm(false);
    setSlug('');
    setTitle('');
    setCategoryLabel('اجاره ایمن');
    setReadTime('۳ دقیقه مطالعه');
    setSummary('');
    setSearchCategoryId('');
    setPublished(true);
    setSections([emptySection()]);
    setError('');
  };

  const startCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const startEdit = (guide: SiteGuide) => {
    setEditingId(guide.id ?? null);
    setSlug(guide.slug);
    setTitle(guide.title);
    setCategoryLabel(guide.categoryLabel);
    setReadTime(guide.readTime);
    setSummary(guide.summary);
    setSearchCategoryId(guide.searchCategoryId ?? '');
    setPublished(guide.published !== false);
    setSections(
      guide.sections.length > 0
        ? guide.sections.map((s) => ({
            heading: s.heading,
            bodyText: (s.paragraphs ?? []).join('\n\n'),
            bulletsText: (s.bullets ?? []).join('\n'),
          }))
        : [emptySection()]
    );
    setShowForm(true);
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const formattedSections = sections
      .map((s) => ({
        heading: s.heading.trim(),
        paragraphs: s.bodyText
          .split(/\n+/)
          .map((p) => p.trim())
          .filter(Boolean),
        bullets: s.bulletsText
          .split('\n')
          .map((b) => b.trim())
          .filter(Boolean),
      }))
      .filter((s) => s.heading);

    if (formattedSections.length === 0) {
      setError('حداقل یک بخش دارای عنوان برای مقاله اضافه کنید.');
      return;
    }

    const payload = {
      slug: slug.trim().toLowerCase(),
      title: title.trim(),
      categoryLabel: categoryLabel.trim(),
      readTime: readTime.trim(),
      summary: summary.trim(),
      searchCategoryId: searchCategoryId.trim() || null,
      sections: formattedSections.map((s) => ({
        heading: s.heading,
        paragraphs: s.paragraphs,
        ...(s.bullets.length > 0 ? { bullets: s.bullets } : {}),
      })),
      published,
    };

    setBusy(true);
    try {
      if (editingId) {
        await apiAdminUpdateGuide(editingId, payload);
        onShowToast('مقاله با موفقیت ویرایش و در نقشه سایت بروزرسانی شد.');
      } else {
        await apiAdminCreateGuide(payload);
        onShowToast('مقاله جدید ایجاد و در بخش راهنما منتشر شد.');
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره مقاله ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePublished = async (guide: SiteGuide) => {
    if (!guide.id) return;
    setBusy(true);
    try {
      await apiAdminUpdateGuide(guide.id, { published: guide.published === false });
      await onRefresh();
      onShowToast(
        guide.published === false ? 'مقاله منتشر شد.' : 'مقاله به پیش‌نویس تغییر کرد.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت مقاله ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (guideId: string) => {
    setBusy(true);
    try {
      await apiAdminDeleteGuide(guideId);
      setConfirmDeleteId(null);
      if (editingId === guideId) resetForm();
      await onRefresh();
      onShowToast('مقاله حذف شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف مقاله ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>مدیریت مقالات و راهنماهای سایت (متصل به سئو و نقشه سایت)</span>
          </h3>
          <p className="text-slate-500 mt-0.5">
            مقالات منتشرشده در صفحه «راهنما و مقالات» و `sitemap.xml` نمایش داده می‌شوند.
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>ایجاد مقاله جدید</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm">
              {editingId ? 'ویرایش مقاله' : 'نگارش مقاله جدید'}
            </h4>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>بستن</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">عنوان مقاله *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="مثلاً: راهنمای کامل اجاره دوربین عکاسی"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">نامک آدرس انگلیسی (slug) *</span>
              <input
                type="text"
                dir="ltr"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="camera-rental-guide"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-semibold">برچسب دسته</span>
              <input
                type="text"
                value={categoryLabel}
                onChange={(e) => setCategoryLabel(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">زمان مطالعه</span>
              <input
                type="text"
                value={readTime}
                onChange={(e) => setReadTime(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold">لینک به دسته‌بندی (اختیاری)</span>
              <select
                value={searchCategoryId}
                onChange={(e) => setSearchCategoryId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
              >
                <option value="">همه دسته‌ها</option>
                <option value="real-estate">املاک و اقامتگاه</option>
                <option value="vehicles">خودرو و وسایل نقلیه</option>
                <option value="cameras">دوربین و تجهیزات تصویر</option>
                <option value="tools">ابزار و لوازم فنی</option>
                <option value="electronics">لپ‌تاپ و کالای دیجیتال</option>
                <option value="events">تجهیزات مراسم و رویداد</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold">خلاصه مقاله (برای کارت و توضیحات گوگل) *</span>
            <textarea
              rows={2}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
            />
          </label>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">بخش‌ها و متن مقاله</span>
              <button
                type="button"
                onClick={() => setSections((prev) => [...prev, emptySection()])}
                className="inline-flex items-center gap-1 text-[#0F766E] dark:text-[#2DD4BF] font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن بخش جدید</span>
              </button>
            </div>

            {sections.map((sec, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={sec.heading}
                    onChange={(e) =>
                      setSections((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, heading: e.target.value } : item
                        )
                      )
                    }
                    placeholder="تیتر بخش"
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                  />
                  {sections.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSections((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-2 text-rose-600 cursor-pointer"
                      title="حذف بخش"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={sec.bodyText}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, bodyText: e.target.value } : item
                      )
                    )
                  }
                  placeholder="متن پاراگراف‌ها (هر خط یک پاراگراف)"
                  className="w-full p-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                />
                <textarea
                  rows={2}
                  value={sec.bulletsText}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, bulletsText: e.target.value } : item
                      )
                    )
                  }
                  placeholder="نکات تیتروار (اختیاری — هر مورد در یک خط)"
                  className="w-full p-3 rounded-lg bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="w-4 h-4 accent-[#14B8A6]"
              />
              <span>انتشار عمومی در سایت و نقشه سایت</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{editingId ? 'ذخیره ویرایش مقاله' : 'انتشار مقاله'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing guides list */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {guides.map((guide) => (
          <div
            key={guide.id || guide.slug}
            className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
              guide.published === false
                ? 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40'
                : 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827]'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {guide.categoryLabel}
                </span>
                <span>{guide.published === false ? 'پیش‌نویس' : 'منتشرشده'}</span>
              </div>
              <div className="font-bold text-sm leading-snug">{guide.title}</div>
              <p className="text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                {guide.summary}
              </p>
              <div className="text-[11px] text-slate-400" dir="ltr">
                /guides/{guide.slug}
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTogglePublished(guide)}
                className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] cursor-pointer"
                title={guide.published === false ? 'انتشار' : 'تبدیل به پیش‌نویس'}
              >
                {guide.published === false ? (
                  <Eye className="w-4 h-4 text-[#0F766E]" />
                ) : (
                  <EyeOff className="w-4 h-4 text-slate-500" />
                )}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => startEdit(guide)}
                className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] cursor-pointer"
                title="ویرایش مقاله"
              >
                <Pencil className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
              </button>
              {guide.id &&
                (confirmDeleteId === guide.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDelete(guide.id!)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                    >
                      تأیید حذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(guide.id!)}
                    className="p-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 cursor-pointer"
                    title="حذف مقاله"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
