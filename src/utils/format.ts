const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

/**
 * تبدیل ورودی کاربر (اعداد فارسی، عربی یا انگلیسی با هر نوع جداکننده) به رشته عددی خالص ASCII
 */
export function parsePersianNumberInput(raw: string): string {
  const asciiDigits = raw
    .replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_DIGIT_MAP[ch] ?? '')
    .replace(/[^\d]/g, '');
  if (!asciiDigits) return '';
  return asciiDigits.replace(/^0+(?=\d)/, '');
}

/**
 * نمایش زنده مبلغ داخل input با ارقام فارسی و جداکننده سه‌رقمی (مثل ۶۵۰٬۰۰۰)
 */
export function formatPersianCurrencyInput(raw: string | number | undefined): string {
  if (raw === undefined || raw === null) return '';
  const digits = parsePersianNumberInput(String(raw));
  if (!digits) return '';
  const withCommas = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '٬');
  return toPersianDigits(withCommas);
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

export const LISTING_REGISTRATION_FEES = {
  item: 35_000,
  shortStayProperty: 90_000,
  longTermProperty: 120_000,
} as const;

export function isLongTermRealEstate(input: {
  categoryId?: string;
  title?: string;
  description?: string;
  specs?: { label: string; value: string }[];
}): boolean {
  if (input.specs?.some((s) => s.label === 'مدل قیمت‌گذاری' && s.value.includes('ماهانه'))) {
    return true;
  }
  if (input.specs?.some((s) => s.label === 'مدل قیمت‌گذاری' && s.value.includes('روزانه'))) {
    return false;
  }
  if (input.categoryId !== 'real-estate') return false;
  const hay = `${input.title ?? ''} ${input.description ?? ''}`;
  const shortStayKeywords = ['سوئیت', 'سوییت', 'اتاق', 'ویلا', 'اقامتگاه', 'بوم‌گردی', 'کلبه', 'پانسیون', 'هتل'];
  if (shortStayKeywords.some((kw) => hay.includes(kw))) return false;
  const longTermKeywords = ['خانه', 'خونه', 'آپارتمان', 'زمین', 'مغازه', 'دفتر', 'اداری', 'انبار', 'سوله', 'تجاری', 'باغ', 'واحد مسکونی'];
  return longTermKeywords.some((kw) => hay.includes(kw));
}

export function getListingRegistrationFee(input: {
  categoryId?: string;
  title?: string;
  description?: string;
  specs?: { label: string; value: string }[];
}): number {
  if (isLongTermRealEstate(input)) return LISTING_REGISTRATION_FEES.longTermProperty;
  if (input.categoryId === 'real-estate') return LISTING_REGISTRATION_FEES.shortStayProperty;
  return LISTING_REGISTRATION_FEES.item;
}

export function getEffectiveMonthlyPrice(priceDaily: number, priceMonthly?: number): number {
  return priceMonthly && priceMonthly > 0 ? priceMonthly : priceDaily * 30;
}

export function getEffectiveYearlyPrice(priceDaily: number, priceMonthly?: number): number {
  return getEffectiveMonthlyPrice(priceDaily, priceMonthly) * 12;
}

export function formatDurationFa(days: number): string {
  const safe = Math.max(1, Math.round(days));
  if (safe > 365) {
    const years = Math.floor(safe / 365);
    const remDays = safe % 365;
    const remMonths = Math.floor(remDays / 30);
    if (remMonths > 0) {
      return `${toPersianDigits(years)} سال و ${toPersianDigits(remMonths)} ماه (${toPersianDigits(safe)} روز)`;
    }
    return `${toPersianDigits(years)} سال و ${toPersianDigits(remDays)} روز`;
  }
  if (safe === 365) {
    return `۱۲ ماه (${toPersianDigits(365)} روز)`;
  }
  if (safe >= 30) {
    const months = Math.floor(safe / 30);
    const remDays = safe % 30;
    if (remDays === 0) return `${toPersianDigits(months)} ماه (${toPersianDigits(safe)} روز)`;
    return `${toPersianDigits(months)} ماه و ${toPersianDigits(remDays)} روز`;
  }
  return `${toPersianDigits(safe)} روز`;
}

export interface CostBreakdown {
  days: number;
  appliedTier: 'daily' | 'weekly' | 'monthly' | 'yearly';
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
  deposit: number,
  options?: { isLongTermProperty?: boolean }
): CostBreakdown {
  const safeDays = Math.max(1, days);
  const fullDailyCost = safeDays * priceDaily;
  const isLongTerm = Boolean(options?.isLongTermProperty);
  const effectiveMonthly = getEffectiveMonthlyPrice(priceDaily, priceMonthly);

  let baseRentalFee = fullDailyCost;
  let appliedTier: 'daily' | 'weekly' | 'monthly' | 'yearly' = isLongTerm ? 'monthly' : 'daily';
  let appliedTierLabel = isLongTerm ? 'تعرفه ماهانه' : 'تعرفه روزانه';

  if (safeDays > 365) {
    if (isLongTerm || priceMonthly) {
      const years = Math.floor(safeDays / 365);
      const remDays = safeDays % 365;
      const remMonths = Math.floor(remDays / 30);
      const remExtraDays = remDays % 30;
      const perDayRem = isLongTerm ? Math.round(effectiveMonthly / 30) : priceDaily;
      baseRentalFee =
        years * (effectiveMonthly * 12) + remMonths * effectiveMonthly + remExtraDays * perDayRem;
    } else {
      baseRentalFee = fullDailyCost;
    }
    appliedTier = 'yearly';
    appliedTierLabel = 'تعرفه سالانه (بیش از ۱۲ ماه)';
  } else if (isLongTerm) {
    const months = Math.floor(safeDays / 30);
    const remDays = safeDays % 30;
    baseRentalFee = months * effectiveMonthly + Math.round((remDays / 30) * effectiveMonthly);
    appliedTier = 'monthly';
    appliedTierLabel = safeDays >= 360 ? 'تعرفه ماهانه (۱۲ ماه)' : 'تعرفه ماهانه';
  } else if (safeDays >= 30 && priceMonthly) {
    const months = Math.floor(safeDays / 30);
    const remainderDays = safeDays % 30;
    baseRentalFee = months * priceMonthly + remainderDays * priceDaily;
    appliedTier = 'monthly';
    appliedTierLabel = safeDays >= 360 ? 'تعرفه ماهانه (۱ سال)' : 'تعرفه ماهانه به‌صرفه';
  } else if (safeDays >= 7 && priceWeekly) {
    const weeks = Math.floor(safeDays / 7);
    const remainderDays = safeDays % 7;
    baseRentalFee = weeks * priceWeekly + remainderDays * priceDaily;
    appliedTier = 'weekly';
    appliedTierLabel = 'تعرفه هفتگی به‌صرفه';
  }

  const savings = isLongTerm ? 0 : Math.max(0, fullDailyCost - baseRentalFee);
  // Divar-style monetization: zero commission from renters; revenue comes solely from listing registration fees paid by owners
  const serviceFee = 0;
  const totalEstimated = baseRentalFee + deposit;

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
