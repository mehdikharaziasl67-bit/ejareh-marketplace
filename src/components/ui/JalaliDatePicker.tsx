import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addJalaliMonths,
  diffDays,
  formatJalaliFull,
  formatJalaliNumeric,
  getJalaliMonthLength,
  getJalaliParts,
  getTodayDateOnly,
  isBeforeDay,
  isSameDay,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS_SHORT,
  jalaliToDate,
} from '../../utils/jalali';
import { toPersianDigits } from '../../utils/format';

interface JalaliDatePickerProps {
  mode: 'start' | 'end';
  label: string;
  selectedDate: Date;
  rangeStart: Date;
  rangeEnd: Date;
  minDate: Date;
  maxDate?: Date;
  disabledDayCheck?: (date: Date) => boolean;
  onSelectDate: (date: Date) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placeholder?: string;
  hasValue?: boolean;
  onClear?: () => void;
}

export const JalaliDatePicker: React.FC<JalaliDatePickerProps> = ({
  mode,
  label,
  selectedDate,
  rangeStart,
  rangeEnd,
  minDate,
  maxDate,
  disabledDayCheck,
  onSelectDate,
  open,
  onOpenChange,
  placeholder,
  hasValue = true,
  onClear,
}) => {
  const today = useMemo(() => getTodayDateOnly(), []);
  const initialTarget = isBeforeDay(selectedDate, minDate) ? minDate : selectedDate;
  const initialParts = getJalaliParts(initialTarget);
  const [viewYear, setViewYear] = useState(initialParts.jy);
  const [viewMonth, setViewMonth] = useState(initialParts.jm);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      const target = isBeforeDay(selectedDate, minDate) ? minDate : selectedDate;
      const parts = getJalaliParts(target);
      setViewYear(parts.jy);
      setViewMonth(parts.jm);
    }
  }, [open, selectedDate, minDate]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, onOpenChange]);

  const minParts = getJalaliParts(minDate);
  const maxParts = maxDate ? getJalaliParts(maxDate) : null;

  const yearOptions = useMemo(() => {
    const startYear = minParts.jy;
    const endYear = maxParts ? maxParts.jy : minParts.jy + 5;
    const list: number[] = [];
    for (let y = startYear; y <= endYear; y += 1) {
      list.push(y);
    }
    return list;
  }, [minParts.jy, maxParts]);

  const isMonthDisabled = (jy: number, jm: number) => {
    if (jy < minParts.jy || (jy === minParts.jy && jm < minParts.jm)) return true;
    if (maxParts && (jy > maxParts.jy || (jy === maxParts.jy && jm > maxParts.jm))) return true;
    return false;
  };

  const canGoPrevMonth =
    viewYear > minParts.jy || (viewYear === minParts.jy && viewMonth > minParts.jm);
  const canGoNextMonth =
    !maxParts || viewYear < maxParts.jy || (viewYear === maxParts.jy && viewMonth < maxParts.jm);

  const daysInMonth = getJalaliMonthLength(viewYear, viewMonth);
  const firstDayOfMonth = jalaliToDate(viewYear, viewMonth, 1);
  const leadingEmptySlots = getJalaliParts(firstDayOfMonth).weekdayIndex;

  const calendarCells = useMemo(() => {
    const cells: (Date | null)[] = [];
    for (let i = 0; i < leadingEmptySlots; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(jalaliToDate(viewYear, viewMonth, d));
    }
    return cells;
  }, [viewYear, viewMonth, daysInMonth, leadingEmptySlots]);

  const goPrevMonth = () => {
    if (!canGoPrevMonth) return;
    const next = addJalaliMonths(viewYear, viewMonth, -1);
    setViewYear(next.jy);
    setViewMonth(next.jm);
  };

  const goNextMonth = () => {
    if (!canGoNextMonth) return;
    const next = addJalaliMonths(viewYear, viewMonth, 1);
    setViewYear(next.jy);
    setViewMonth(next.jm);
  };

  const handleYearChange = (nextYear: number) => {
    setViewYear(nextYear);
    let nextMonth = viewMonth;
    if (nextYear === minParts.jy && nextMonth < minParts.jm) {
      nextMonth = minParts.jm;
    }
    if (maxParts && nextYear === maxParts.jy && nextMonth > maxParts.jm) {
      nextMonth = maxParts.jm;
    }
    setViewMonth(nextMonth);
  };

  const handleMonthChange = (nextMonth: number) => {
    if (isMonthDisabled(viewYear, nextMonth)) return;
    setViewMonth(nextMonth);
  };

  const handleTodayClick = () => {
    const target = isBeforeDay(today, minDate) ? minDate : today;
    const parts = getJalaliParts(target);
    setViewYear(parts.jy);
    setViewMonth(parts.jm);
    const blocked = disabledDayCheck ? disabledDayCheck(target) : false;
    const afterMax = maxDate ? isBeforeDay(maxDate, target) : false;
    if (!blocked && !afterMax) {
      onSelectDate(target);
      onOpenChange(false);
    }
  };

  return (
    <div ref={wrapperRef} className={`relative space-y-1 ${open ? 'z-40' : 'z-10'}`}>
      <span className="block text-xs text-slate-500 dark:text-slate-400">{label}</span>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={hasValue ? formatJalaliFull(selectedDate) : placeholder || label}
        className={`w-full h-11 px-2.5 rounded-xl border text-right text-xs font-bold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
          open
            ? 'bg-white dark:bg-slate-900 border-[#14B8A6] ring-2 ring-[#14B8A6]/20 text-[#0F766E] dark:text-[#2DD4BF]'
            : 'bg-slate-50 dark:bg-slate-900 border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#14B8A6] text-[#111827] dark:text-white'
        }`}
      >
        <span
          className={`whitespace-nowrap truncate tabular-nums ${
            !hasValue ? 'font-medium text-slate-400 dark:text-slate-500' : ''
          }`}
        >
          {hasValue ? formatJalaliFull(selectedDate) : placeholder || 'انتخاب تاریخ'}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {hasValue && onClear && (
            <span
              role="button"
              tabIndex={0}
              aria-label="پاک کردن تاریخ"
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onClear();
                }
              }}
              className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <Calendar className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
        </span>
      </button>

      {open && (
        <>
          {/* Mobile backdrop for centered modal presentation */}
          <div
            className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] sm:hidden"
            onClick={() => onOpenChange(false)}
          />

          <div
            role="dialog"
            aria-label={mode === 'start' ? 'انتخاب تاریخ شروع شمسی' : 'انتخاب تاریخ پایان شمسی'}
            className={`fixed inset-x-4 top-1/2 -translate-y-1/2 sm:absolute sm:inset-x-auto sm:top-full sm:translate-y-0 sm:mt-2 sm:w-[320px] z-50 rounded-2xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#111827] shadow-2xl p-4 space-y-3 ${
              mode === 'start' ? 'sm:right-0' : 'sm:left-0'
            }`}
          >
            {/* Header with Month & Year selectors */}
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={goPrevMonth}
                disabled={!canGoPrevMonth}
                aria-label="ماه قبل"
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center hover:border-[#14B8A6] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 flex-1 justify-center">
                <select
                  value={viewMonth}
                  onChange={(e) => handleMonthChange(Number(e.target.value))}
                  aria-label="انتخاب ماه شمسی"
                  className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] outline-none text-xs font-bold text-[#111827] dark:text-white cursor-pointer"
                >
                  {JALALI_MONTH_NAMES.map((name, idx) => {
                    const monthNum = idx + 1;
                    return (
                      <option
                        key={name}
                        value={monthNum}
                        disabled={isMonthDisabled(viewYear, monthNum)}
                      >
                        {name}
                      </option>
                    );
                  })}
                </select>

                <select
                  value={viewYear}
                  onChange={(e) => handleYearChange(Number(e.target.value))}
                  aria-label="انتخاب سال شمسی"
                  className="h-8 px-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-[#E2E8F0] dark:border-[#1E293B] focus:border-[#14B8A6] outline-none text-xs font-bold text-[#111827] dark:text-white tabular-nums cursor-pointer"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {toPersianDigits(y)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={goNextMonth}
                disabled={!canGoNextMonth}
                aria-label="ماه بعد"
                className="w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-center hover:border-[#14B8A6] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="بستن تقویم"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 sm:hidden cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday labels */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {JALALI_WEEKDAYS_SHORT.map((wd) => (
                <div
                  key={wd}
                  className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cellDate, idx) => {
                if (!cellDate) {
                  return <div key={`empty-${idx}`} className="h-9" />;
                }

                const dayNum = getJalaliParts(cellDate).jd;
                const isPast = isBeforeDay(cellDate, minDate);
                const isAfterMax = maxDate ? isBeforeDay(maxDate, cellDate) : false;
                const isUnavailable = disabledDayCheck ? disabledDayCheck(cellDate) : false;
                const disabled = isPast || isAfterMax || isUnavailable;

                const isToday = isSameDay(cellDate, today);
                const isSelectedStart = hasValue && isSameDay(cellDate, rangeStart);
                const isSelectedEnd = hasValue && isSameDay(cellDate, rangeEnd);
                const isEdge = isSelectedStart || isSelectedEnd;
                const inRange =
                  hasValue &&
                  diffDays(rangeStart, cellDate) > 0 &&
                  diffDays(cellDate, rangeEnd) > 0;

                return (
                  <button
                    key={cellDate.toISOString()}
                    type="button"
                    disabled={disabled}
                    title={formatJalaliFull(cellDate)}
                    onClick={() => {
                      onSelectDate(cellDate);
                      onOpenChange(false);
                    }}
                    className={`h-9 rounded-lg text-xs font-semibold tabular-nums transition-colors relative ${
                      disabled
                        ? 'text-slate-300 dark:text-slate-600 cursor-not-allowed' +
                          (isUnavailable ? ' line-through bg-slate-100 dark:bg-slate-800/40' : '')
                        : isEdge
                        ? 'bg-[#0F766E] text-white cursor-pointer'
                        : inRange
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer'
                        : isToday
                        ? 'ring-1 ring-[#14B8A6] text-[#0F766E] dark:text-[#2DD4BF] hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    {toPersianDigits(dayNum)}
                  </button>
                );
              })}
            </div>

            {/* Footer */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleTodayClick}
                className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer"
              >
                {isBeforeDay(today, minDate)
                  ? `اولین تاریخ مجاز (${formatJalaliNumeric(minDate)})`
                  : `امروز (${formatJalaliNumeric(today)})`}
              </button>
              {onClear && hasValue ? (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    onOpenChange(false);
                  }}
                  className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
                >
                  پاک کردن
                </button>
              ) : (
                <span className="text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                  {hasValue ? formatJalaliNumeric(selectedDate) : placeholder || 'بدون تاریخ'}
                </span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
