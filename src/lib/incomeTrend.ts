/**
 * Owner rental-income trend aggregation (pure helpers, no I/O).
 *
 * Approved-rental amounts are bucketed by Jalali (Persian) calendar month
 * so the dashboard chart aligns with the fa-IR dates users see across the
 * site. Kept free of node:* imports so it stays unit-testable in isolation.
 */

export const INCOME_TREND_MONTHS = 12;

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export interface IncomeTrendInputRow {
  at: Date | string;
  amount: number;
}

export interface IncomeTrendBucket {
  /** Jalali year-month key, e.g. "1404-02". */
  key: string;
  label: string;
  year: number;
  month: number; // 1..12 (Jalali)
  amount: number;
  requests: number;
}

export interface IncomeTrend {
  series: IncomeTrendBucket[];
  totalAllTime: number;
  thisMonthAmount: number;
  previousMonthAmount: number;
  /** Month-over-month change in percent (1 decimal); null when previous month is 0. */
  growthPercent: number | null;
  months: number;
}

const persianYearMonthFmt = new Intl.DateTimeFormat('en-u-ca-persian', {
  year: 'numeric',
  month: 'numeric',
});

export function getJalaliYearMonth(date: Date): { year: number; month: number } {
  const parts = persianYearMonthFmt.formatToParts(date);
  let year = 0;
  let month = 1;
  for (const p of parts) {
    if (p.type === 'year') year = Number.parseInt(p.value, 10);
    if (p.type === 'month') month = Number.parseInt(p.value, 10);
  }
  return { year, month };
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Build the last `months` Jalali-month income buckets ending at the current
 * month (zero-filled), plus all-time totals and month-over-month growth.
 * Rows outside the window still count toward `totalAllTime`.
 */
export function buildIncomeTrend(
  rows: IncomeTrendInputRow[],
  options?: { months?: number; now?: Date },
): IncomeTrend {
  const months = Math.max(1, Math.floor(options?.months ?? INCOME_TREND_MONTHS));
  const now = options?.now ?? new Date();
  const current = getJalaliYearMonth(now);

  const series: IncomeTrendBucket[] = [];
  let year = current.year;
  let month = current.month;
  for (let i = 0; i < months; i += 1) {
    series.unshift({
      key: monthKey(year, month),
      label: JALALI_MONTH_NAMES[month - 1],
      year,
      month,
      amount: 0,
      requests: 0,
    });
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  const byKey = new Map(series.map((b) => [b.key, b]));

  let totalAllTime = 0;
  for (const row of rows) {
    const amount = Number(row?.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const at = row.at instanceof Date ? row.at : new Date(row.at);
    if (Number.isNaN(at.getTime())) continue;
    totalAllTime += amount;
    const ym = getJalaliYearMonth(at);
    const bucket = byKey.get(monthKey(ym.year, ym.month));
    if (bucket) {
      bucket.amount += amount;
      bucket.requests += 1;
    }
  }

  const thisMonthAmount = series[series.length - 1]?.amount ?? 0;
  const previousMonthAmount = series[series.length - 2]?.amount ?? 0;
  const growthPercent =
    previousMonthAmount > 0
      ? Math.round(((thisMonthAmount - previousMonthAmount) / previousMonthAmount) * 1000) / 10
      : null;

  return { series, totalAllTime, thisMonthAmount, previousMonthAmount, growthPercent, months };
}
