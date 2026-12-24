import React, { useEffect, useState } from 'react';
import { Globe, Megaphone, Save } from 'lucide-react';
import { apiAdminUpdateCmsSettings } from '../../lib/api';
import type { SiteCmsSettings } from '../../types/marketplace';

interface AdminContentManagerProps {
  settings: SiteCmsSettings;
  onSaved: (next: SiteCmsSettings) => void;
  onShowToast: (msg: string) => void;
}

export const AdminContentManager: React.FC<AdminContentManagerProps> = ({
  settings,
  onSaved,
  onShowToast,
}) => {
  const [form, setForm] = useState<SiteCmsSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiAdminUpdateCmsSettings(form);
      onSaved(form);
      onShowToast('متن‌ها و تنظیمات عمومی سایت با موفقیت ذخیره شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره اطلاعات سایت ناموفق بود.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-6 space-y-6 text-xs"
    >
      <div className="space-y-1">
        <h3 className="font-bold text-base flex items-center gap-2">
          <Globe className="w-5 h-5 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>ویرایش متن صفحه اصلی، نوار اطلاعیه و اطلاعات پشتیبانی</span>
        </h3>
        <p className="text-slate-500">
          تغییرات این بخش بلافاصله روی صفحه اصلی، فوتر و صفحه «درباره ما و تماس» اعمال می‌شود.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Site-wide Announcement Bar */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
        <label className="flex items-center gap-2.5 cursor-pointer font-bold text-sm">
          <input
            type="checkbox"
            checked={form.announcementEnabled}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, announcementEnabled: e.target.checked }))
            }
            className="w-4 h-4 accent-[#14B8A6]"
          />
          <Megaphone className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
          <span>نمایش نوار اطلاعیه در بالای تمام صفحات سایت</span>
        </label>
        <input
          type="text"
          value={form.announcementText}
          onChange={(e) => setForm((prev) => ({ ...prev, announcementText: e.target.value }))}
          placeholder="مثلاً: ثبت اولین آگهی برای همه کاربران جدید کاملاً رایگان است!"
          className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
        />
      </div>

      {/* Hero Section */}
      <div className="space-y-3">
        <label className="block space-y-1.5">
          <span className="font-semibold">تیتر اصلی صفحه خانه (Hero)</span>
          <input
            type="text"
            required
            value={form.heroTitle}
            onChange={(e) => setForm((prev) => ({ ...prev, heroTitle: e.target.value }))}
            className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="font-semibold">زیرتیتر صفحه خانه</span>
          <textarea
            rows={2}
            required
            value={form.heroSubtitle}
            onChange={(e) => setForm((prev) => ({ ...prev, heroSubtitle: e.target.value }))}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
          />
        </label>
      </div>

      {/* Footer & Support Info */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="font-semibold">ایمیل پشتیبانی</span>
            <input
              type="email"
              dir="ltr"
              value={form.supportEmail}
              onChange={(e) => setForm((prev) => ({ ...prev, supportEmail: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="font-semibold">شماره تماس پشتیبانی (اختیاری)</span>
            <input
              type="text"
              dir="ltr"
              value={form.supportPhone}
              onChange={(e) => setForm((prev) => ({ ...prev, supportPhone: e.target.value }))}
              placeholder="021-xxxxxxx یا 09xxxxxxxxx"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none text-left tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="font-semibold">ساعات پاسخگویی</span>
            <input
              type="text"
              value={form.supportHours}
              onChange={(e) => setForm((prev) => ({ ...prev, supportHours: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="font-semibold">توضیح کوتاه معرفی سایت در فوتر</span>
          <textarea
            rows={2}
            value={form.footerAbout}
            onChange={(e) => setForm((prev) => ({ ...prev, footerAbout: e.target.value }))}
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
          />
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'در حال ذخیره...' : 'ذخیره محتوای سایت'}</span>
        </button>
      </div>
    </form>
  );
};
