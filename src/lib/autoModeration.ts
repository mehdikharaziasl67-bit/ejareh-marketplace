/**
 * موتور فیلتر خودکار و امتیازدهی ریسک آگهی‌ها (Auto-Moderation)
 * -------------------------------------------------------------
 * بدون وابستگی خارجی و با سرعت بالا روی هر آگهی اجرا می‌شود تا:
 *   1. کلمات ممنوعه پیش‌فرض + کلمات ممنوعه تعریف‌شده توسط مدیر را شناسایی کند
 *   2. لینک‌های خارجی، آیدی تلگرام/اینستاگرام، شماره کارت ۱۶ رقمی یا شماره تماس در متن را تشخیص دهد
 *   3. قیمت‌های غیرعادی یا توضیحات خیلی کوتاه / بدون تصویر را پرچم‌گذاری کند
 *   4. تصمیم‌گیری کند آیا آگهی کاربر احراز هویت‌شده مجاز به انتشار خودکار هست یا خیر
 */

export type ModerationRiskLevel = 'low' | 'medium' | 'high';

export interface ListingModerationResult {
  riskLevel: ModerationRiskLevel;
  score: number; // 0..100
  flags: string[];
  matchedKeywords: string[];
  blockedByKeywords: boolean;
  eligibleForAutoApprove: boolean;
}

const DEFAULT_BANNED_KEYWORDS: string[] = [
  'سلاح',
  'اسلحه',
  'کلت',
  'تفنگ',
  'شوکر',
  'اسپری فلفل',
  'مواد مخدر',
  'گل ماریجوانا',
  'شیشه مخدر',
  'ترامادول',
  'قمار',
  'شرط بندی',
  'شرطبندی',
  'کازینو',
  'صیغه',
  'همسر موقت',
  'ماساژ خصوصی',
  'ارز تقلبی',
  'اسکناس تقلبی',
  'پولشویی',
  'هک حساب',
  'فیشینگ',
  'مدرک جعلی',
  'کارت ملی جعلی',
  'کلاهبرداری',
];

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

function normalizePersianText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseCustomBannedKeywords(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[\n,،;؛]+/)
    .map((k) => normalizePersianText(k))
    .filter((k) => k.length >= 2);
}

export function evaluateListingModeration(
  input: {
    title: string;
    description: string;
    priceDaily: number;
    deposit?: number;
    imagesCount?: number;
    rules?: string[];
  },
  customBannedKeywordsRaw?: string | null
): ListingModerationResult {
  const combinedRaw = [input.title, input.description, ...(input.rules ?? [])].join(' ');
  const normalized = normalizePersianText(combinedRaw);

  const flags: string[] = [];
  const matchedKeywords: string[] = [];
  let score = 0;

  // 1) Banned keywords (default + admin custom list)
  const allKeywords = Array.from(
    new Set([
      ...DEFAULT_BANNED_KEYWORDS.map(normalizePersianText),
      ...parseCustomBannedKeywords(customBannedKeywordsRaw),
    ])
  );

  for (const kw of allKeywords) {
    if (kw && normalized.includes(kw)) {
      matchedKeywords.push(kw);
    }
  }

  const blockedByKeywords = matchedKeywords.length > 0;
  if (blockedByKeywords) {
    score += 70;
    flags.push(`کلمه ممنوعه/حساس: ${matchedKeywords.slice(0, 3).join('، ')}`);
  }

  // 2) External URLs & social links
  if (
    /https?:\/\/|www\.|t\.me\/|telegram\.me\/|instagram\.com\/|wa\.me\/|rubika\.ir\//i.test(
      normalized
    )
  ) {
    score += 35;
    flags.push('وجود لینک خارجی یا شبکه اجتماعی در متن');
  }

  // 3) 16-digit bank card numbers in text (common off-platform scam signal)
  if (/(?:\d[\s\-]?){16}/.test(normalized)) {
    score += 45;
    flags.push('درج شماره کارت بانکی در متن آگهی');
  }

  // 4) Phone numbers embedded directly in description (bypassing platform chat)
  if (/(?:^|[^\d])09\d{9}(?:[^\d]|$)/.test(normalized)) {
    score += 20;
    flags.push('درج شماره تماس در متن آگهی');
  }

  // 5) Pricing sanity checks
  if (input.priceDaily > 0 && input.priceDaily < 10_000) {
    score += 25;
    flags.push('قیمت روزانه غیرواقعی (کمتر از ۱۰٬۰۰۰ تومان)');
  }
  if ((input.deposit ?? 0) > 5_000_000_000) {
    score += 25;
    flags.push('مبلغ ودیعه بسیار بالا (نیازمند بررسی)');
  }

  // 6) Content quality checks
  if (input.description.trim().length < 20) {
    score += 15;
    flags.push('توضیحات بسیار کوتاه');
  }
  if (input.imagesCount !== undefined && input.imagesCount === 0) {
    score += 15;
    flags.push('بدون تصویر');
  }

  score = Math.min(100, score);
  const riskLevel: ModerationRiskLevel =
    blockedByKeywords || score >= 50 ? 'high' : score >= 20 ? 'medium' : 'low';

  return {
    riskLevel,
    score,
    flags,
    matchedKeywords,
    blockedByKeywords,
    eligibleForAutoApprove: !blockedByKeywords && riskLevel === 'low',
  };
}
