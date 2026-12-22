const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

export function formatNumberFa(value: number): string {
  const rounded = Math.round(value);
  const withCommas = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return toPersianDigits(withCommas);
}

export function formatToman(value: number): string {
  return `${formatNumberFa(value)} تومان`;
}

export function formatCompactToman(value: number): string {
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    const formatted = Number.isInteger(millions)
      ? millions.toString()
      : millions.toFixed(1).replace(/\.0$/, '');
    return `${toPersianDigits(formatted)} میلیون تومان`;
  }
  return formatToman(value);
}

export interface CostBreakdown {
  days: number;
  appliedTier: 'daily' | 'weekly' | 'monthly';
  appliedTierLabel: string;
  baseRentalFee: number;
  serviceFee: number;
  deposit: number;
  savings: number;
  totalEstimated: number;
}

export function calculateRentalCost(
  days: number,
  priceDaily: number,
  priceWeekly: number | undefined,
  priceMonthly: number | undefined,
  deposit: number
): CostBreakdown {
  const safeDays = Math.max(1, days);
  const fullDailyCost = safeDays * priceDaily;

  let baseRentalFee = fullDailyCost;
  let appliedTier: 'daily' | 'weekly' | 'monthly' = 'daily';
  let appliedTierLabel = 'تعرفه روزانه';

  if (safeDays >= 30 && priceMonthly) {
    const months = Math.floor(safeDays / 30);
    const remainderDays = safeDays % 30;
    baseRentalFee = months * priceMonthly + remainderDays * priceDaily;
    appliedTier = 'monthly';
    appliedTierLabel = 'تعرفه ماهانه به‌صرفه';
  } else if (safeDays >= 7 && priceWeekly) {
    const weeks = Math.floor(safeDays / 7);
    const remainderDays = safeDays % 7;
    baseRentalFee = weeks * priceWeekly + remainderDays * priceDaily;
    appliedTier = 'weekly';
    appliedTierLabel = 'تعرفه هفتگی به‌صرفه';
  }

  const savings = Math.max(0, fullDailyCost - baseRentalFee);
  // 5% transparent platform service fee (prototype calculation)
  const serviceFee = Math.round(baseRentalFee * 0.05);
  const totalEstimated = baseRentalFee + serviceFee + deposit;

  return {
    days: safeDays,
    appliedTier,
    appliedTierLabel,
    baseRentalFee,
    serviceFee,
    deposit,
    savings,
    totalEstimated,
  };
}

export const JALALI_DAYS_SAMPLE = Array.from({ length: 28 }, (_, index) => {
  // Starting from 2 Dey 1405 (approx 2026-12-22)
  const startDay = 1 + index;
  const dayOfMonth = startDay <= 30 ? startDay : startDay - 30;
  const monthName = startDay <= 30 ? 'دی' : 'بهمن';
  const weekdayNames = ['سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه', 'یکشنبه', 'دوشنبه'];
  return {
    index,
    dayNumber: dayOfMonth,
    monthName,
    weekday: weekdayNames[index % 7],
    label: `${toPersianDigits(dayOfMonth)} ${monthName}`,
  };
});
