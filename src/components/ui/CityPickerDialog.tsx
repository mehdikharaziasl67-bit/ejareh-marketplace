import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, ChevronDown, ChevronLeft, MinusSquare, Search, Square, X } from 'lucide-react';
import { IRAN_CITIES, IRAN_PROVINCES } from '../../constants/iranCities';

interface CityPickerDialogProps {
  /** Cities currently applied to the site (empty = all cities). */
  appliedCities: string[];
  recentCities: string[];
  onClose: () => void;
  onApply: (cities: string[]) => void;
}

const ALL_NAMES = IRAN_CITIES.map((c) => c.name);

/** Canonical form of a selection: sorted, and "every city" collapses to []. */
function normalize(cities: string[]): string[] {
  const set = new Set(cities);
  const ordered = ALL_NAMES.filter((n) => set.has(n));
  return ordered.length === ALL_NAMES.length ? [] : ordered;
}

function sameSelection(a: string[], b: string[]): boolean {
  const x = normalize(a);
  const y = normalize(b);
  return x.length === y.length && x.every((c, i) => c === y[i]);
}

type CheckState = 'all' | 'some' | 'none';

function checkStateOf(names: string[], selected: Set<string>): CheckState {
  const count = names.filter((n) => selected.has(n)).length;
  if (count === 0) return 'none';
  return count === names.length ? 'all' : 'some';
}

const TriCheck: React.FC<{ state: CheckState; label: string; onToggle: () => void }> = ({
  state,
  label,
  onToggle,
}) => {
  const Icon = state === 'all' ? CheckSquare : state === 'some' ? MinusSquare : Square;
  const active = state !== 'none';
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === 'some' ? 'mixed' : state === 'all'}
      aria-label={label}
      onClick={onToggle}
      className="shrink-0 cursor-pointer"
    >
      <Icon className={`w-5 h-5 ${active ? 'text-[#DC2626] dark:text-rose-400' : 'text-slate-400'}`} />
    </button>
  );
};

/**
 * Centred city picker: pick one or several cities (or all of Iran) for the
 * listings shown across the site. The map view is planned, not built yet.
 */
export const CityPickerDialog: React.FC<CityPickerDialogProps> = ({
  appliedCities,
  recentCities,
  onClose,
  onApply,
}) => {
  const [draft, setDraft] = useState<string[]>(() => normalize(appliedCities));
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // An empty draft means "all cities": every city is shown as selected.
  const effectiveSelected = useMemo(
    () => (draft.length === 0 ? new Set(ALL_NAMES) : new Set(draft)),
    [draft]
  );

  const setSelection = (names: string[], on: boolean) => {
    setDraft((prev) => {
      const base = prev.length === 0 ? new Set(ALL_NAMES) : new Set(prev);
      names.forEach((n) => (on ? base.add(n) : base.delete(n)));
      return normalize([...base]);
    });
  };

  const toggleNames = (names: string[]) => {
    const state = checkStateOf(names, effectiveSelected);
    // "Every city" is the empty selection: unticking it would just reset to all cities.
    if (state === 'all' && names.length === ALL_NAMES.length) return;
    setSelection(names, state !== 'all');
  };

  const q = query.trim();
  const searchResults = q ? IRAN_CITIES.filter((c) => c.name.includes(q)) : null;
  const provinceNames = (prov: string) =>
    IRAN_CITIES.filter((c) => c.province === prov).map((c) => c.name);
  const visibleRecent = recentCities.filter((c) => ALL_NAMES.includes(c));

  const applyDisabled = sameSelection(draft, appliedCities);

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/40 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-picker-title"
      dir="rtl"
    >
      <div
        className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#111827] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setDraft([])}
              className="px-3 py-1 rounded-full border border-rose-200 bg-rose-50 text-[#DC2626] text-xs font-semibold cursor-pointer"
            >
              حذف همه
            </button>
            <h2 id="city-picker-title" className="text-base font-bold">
              انتخاب شهر
            </h2>
          </div>

          <div className="flex gap-6 text-sm font-semibold">
            <button type="button" className="pb-2 border-b-2 border-[#DC2626] text-[#DC2626] cursor-pointer">
              لیست شهرها
            </button>
            <button
              type="button"
              disabled
              title="به‌زودی"
              className="pb-2 text-slate-400 cursor-not-allowed"
            >
              نقشه (به‌زودی)
            </button>
          </div>

          <div className="flex items-center gap-2 h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در شهرهای ایران..."
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>

          {draft.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {draft.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 pl-2 pr-3 py-1 rounded-full border border-rose-300 text-[#DC2626] text-xs font-semibold"
                >
                  {c}
                  <button
                    type="button"
                    onClick={() => setSelection([c], false)}
                    aria-label={`حذف ${c}`}
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1">
          {searchResults ? (
            searchResults.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">شهری با این نام پیدا نشد.</p>
            ) : (
              searchResults.map((c) => (
                <CityRow
                  key={c.name}
                  name={c.name}
                  checked={effectiveSelected.has(c.name)}
                  onToggle={() => toggleNames([c.name])}
                />
              ))
            )
          ) : (
            <>
              {visibleRecent.length > 0 && (
                <div className="pb-2">
                  <h3 className="text-sm font-bold mb-1">انتخاب‌های قبلی</h3>
                  {visibleRecent.map((c) => (
                    <CityRow
                      key={`recent-${c}`}
                      name={c}
                      checked={effectiveSelected.has(c)}
                      onToggle={() => toggleNames([c])}
                    />
                  ))}
                </div>
              )}

              <h3 className="text-sm font-bold pt-2 pb-1">همه شهرها</h3>
              <div className="flex items-center gap-3 py-2.5 border-b border-slate-200 dark:border-slate-800">
                <TriCheck
                  state={checkStateOf(ALL_NAMES, effectiveSelected)}
                  label="کل ایران"
                  onToggle={() => toggleNames(ALL_NAMES)}
                />
                <span className="text-sm font-semibold">کل ایران</span>
              </div>

              {IRAN_PROVINCES.map((prov) => {
                const names = provinceNames(prov);
                const open = Boolean(expanded[prov]);
                return (
                  <div key={prov} className="border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3 py-2.5">
                      <TriCheck
                        state={checkStateOf(names, effectiveSelected)}
                        label={`همه شهرهای ${prov}`}
                        onToggle={() => toggleNames(names)}
                      />
                      <button
                        type="button"
                        onClick={() => setExpanded((prev) => ({ ...prev, [prov]: !open }))}
                        aria-expanded={open}
                        className="flex-1 flex items-center justify-between text-sm cursor-pointer text-start"
                      >
                        <span>{prov}</span>
                        {open ? (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronLeft className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                    </div>
                    {open && (
                      <div className="pb-2 pr-8 space-y-1">
                        {names.map((n) => (
                          <CityRow
                            key={n}
                            name={n}
                            checked={effectiveSelected.has(n)}
                            onToggle={() => toggleNames([n])}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="button"
            disabled={applyDisabled}
            onClick={() => onApply(normalize(draft))}
            className="h-11 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] dark:bg-[#14B8A6] text-white text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            تأیید
          </button>
        </div>
      </div>
    </div>
  );
};

/** One city: the whole row is a single toggle button (no nested interactive elements). */
const CityRow: React.FC<{ name: string; checked: boolean; onToggle: () => void }> = ({
  name,
  checked,
  onToggle,
}) => {
  const Icon = checked ? CheckSquare : Square;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center gap-3 py-2 text-start cursor-pointer"
    >
      <Icon className={`w-5 h-5 shrink-0 ${checked ? 'text-[#DC2626] dark:text-rose-400' : 'text-slate-400'}`} />
      <span className="text-sm">{name}</span>
    </button>
  );
};
