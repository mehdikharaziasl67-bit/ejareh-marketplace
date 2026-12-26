import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Scale, Trash2, X } from 'lucide-react';
import {
  apiAdminCreateRule,
  apiAdminDeleteRule,
  apiAdminUpdateRule,
} from '../../lib/api';
import type { SiteRule } from '../../types/marketplace';
import { toPersianDigits } from '../../utils/format';

interface AdminRulesManagerProps {
  rules: SiteRule[];
  onRefresh: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

const SECTION_LABEL: Record<SiteRule['section'], string> = {
  terms: 'قوانین و مقررات',
  privacy: 'حریم خصوصی',
  safety: 'اصول اعتماد و امنیت',
};

export const AdminRulesManager: React.FC<AdminRulesManagerProps> = ({
  rules,
  onRefresh,
  onShowToast,
}) => {
  const [filterSection, setFilterSection] = useState<SiteRule['section']>('terms');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const visibleRules = rules
    .filter((r) => r.section === filterSection)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setSortOrder(visibleRules.length + 1);
    setIsActive(true);
    setError('');
  };

  const startEdit = (rule: SiteRule) => {
    setEditingId(rule.id);
    setFilterSection(rule.section);
    setTitle(rule.title);
    setBody(rule.body);
    setSortOrder(rule.sortOrder);
    setIsActive(rule.isActive);
    setError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2 || body.trim().length < 5) {
      setError('عنوان و متن قانون را کامل بنویسید.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (editingId) {
        await apiAdminUpdateRule(editingId, {
          section: filterSection,
          title: title.trim(),
          body: body.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        });
        onShowToast('قانون با موفقیت ویرایش شد.');
      } else {
        await apiAdminCreateRule({
          section: filterSection,
          title: title.trim(),
          body: body.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        });
        onShowToast('قانون جدید به سایت اضافه شد.');
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیره قانون ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (rule: SiteRule) => {
    setBusy(true);
    try {
      await apiAdminUpdateRule(rule.id, { isActive: !rule.isActive });
      await onRefresh();
      onShowToast(rule.isActive ? 'نمایش قانون موقتاً مخفی شد.' : 'قانون دوباره فعال شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تغییر وضعیت قانون ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (ruleId: string) => {
    setBusy(true);
    try {
      await apiAdminDeleteRule(ruleId);
      setConfirmDeleteId(null);
      if (editingId === ruleId) resetForm();
      await onRefresh();
      onShowToast('قانون برای همیشه حذف شد.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف قانون ناموفق بود.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Section selector */}
      <div className="flex flex-wrap items-center gap-2">
        {(['terms', 'privacy', 'safety'] as const).map((sec) => {
          const count = rules.filter((r) => r.section === sec).length;
          return (
            <button
              key={sec}
              type="button"
              onClick={() => {
                setFilterSection(sec);
                setEditingId(null);
                setTitle('');
                setBody('');
                setConfirmDeleteId(null);
              }}
              className={`px-4 py-2 rounded-xl font-bold border transition-colors cursor-pointer ${
                filterSection === sec
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1E293B] text-slate-600 dark:text-slate-300'
              }`}
            >
              {SECTION_LABEL[sec]} ({toPersianDigits(count)})
            </button>
          );
        })}
      </div>

      {/* Add / Edit Rule Form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
            <span>
              {editingId
                ? `ویرایش بند قانون در «${SECTION_LABEL[filterSection]}»`
                : `افزودن بند جدید به «${SECTION_LABEL[filterSection]}»`}
            </span>
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>انصراف از ویرایش</span>
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <label className="sm:col-span-9 space-y-1">
            <span className="font-semibold">عنوان بند یا قانون</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: ۶. شرایط بازگشت کالا در روزهای تعطیل"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
            />
          </label>
          <label className="sm:col-span-3 space-y-1">
            <span className="font-semibold">ترتیب نمایش</span>
            <input
              type="number"
              min={0}
              max={999}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none tabular-nums"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="font-semibold">متن کامل قانون</span>
          <textarea
            rows={3}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="توضیح دقیق و شفاف این قانون برای کاربران..."
            className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] outline-none focus:border-[#14B8A6]"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-[#14B8A6]"
            />
            <span>نمایش عمومی در سایت</span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white font-bold cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{editingId ? 'ذخیره تغییرات قانون' : 'افزودن قانون'}</span>
          </button>
        </div>
      </form>

      {/* Rules List */}
      <div className="space-y-3">
        {visibleRules.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] p-8 text-center text-slate-500">
            هنوز بندی در بخش «{SECTION_LABEL[filterSection]}» ثبت نشده است.
          </div>
        ) : (
          visibleRules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-2xl border p-4 space-y-2 ${
                rule.isActive
                  ? 'border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827]'
                  : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 opacity-75'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-bold text-sm flex flex-wrap items-center gap-2">
                    <span>{rule.title}</span>
                    <span className="text-[11px] font-normal text-slate-400 tabular-nums">
                      (ترتیب {toPersianDigits(rule.sortOrder)})
                    </span>
                    {!rule.isActive && (
                      <span className="text-[11px] text-amber-600 font-semibold">مخفی</span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-7">{rule.body}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleActive(rule)}
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] cursor-pointer"
                    title={rule.isActive ? 'مخفی کردن' : 'نمایش دادن'}
                  >
                    {rule.isActive ? (
                      <EyeOff className="w-4 h-4 text-slate-500" />
                    ) : (
                      <Eye className="w-4 h-4 text-[#0F766E]" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEdit(rule)}
                    className="p-2 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] cursor-pointer"
                    title="ویرایش"
                  >
                    <Pencil className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                  </button>
                  {confirmDeleteId === rule.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(rule.id)}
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
                      onClick={() => setConfirmDeleteId(rule.id)}
                      className="p-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      title="حذف قانون"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
