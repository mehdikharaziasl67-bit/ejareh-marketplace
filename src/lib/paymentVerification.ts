const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

const DUMMY_PAYER_WORDS = new Set([
  'تست',
  'تستی',
  'آزمایشی',
  'ازمایشی',
  'فیک',
  'جعلی',
  'ندارد',
  'ندارم',
  'نامشخص',
  'مهمان',
  'کاربر',
  'ادمین',
  'فلانی',
  'بی‌نام',
  'بینام',
  'صاحب',
  'کارت',
  'test',
  'testing',
  'fake',
  'demo',
  'admin',
  'user',
  'guest',
  'none',
  'null',
  'asdf',
  'asdfg',
  'qwer',
  'qwerty',
  'abcd',
  'abcde',
  'xxxx',
  'zzzz',
]);

export function normalizeDigitsToAscii(raw: string): string {
  return String(raw ?? '')
    .split('')
    .map((ch) => {
      const faIdx = PERSIAN_DIGITS.indexOf(ch);
      if (faIdx >= 0) return String(faIdx);
      const arIdx = ARABIC_DIGITS.indexOf(ch);
      if (arIdx >= 0) return String(arIdx);
      return ch;
    })
    .join('');
}

export function normalizeTrackingCode(raw: string): string {
  return normalizeDigitsToAscii(raw).replace(/[\s\-_,٬،.]+/g, '').trim();
}

export function normalizeCardLast4(raw: string): string {
  return normalizeDigitsToAscii(raw).replace(/\D+/g, '').slice(0, 4);
}

function isSequentialDigits(digits: string): boolean {
  if (digits.length < 4) return false;
  let asc = true;
  let desc = true;
  for (let i = 1; i < digits.length; i++) {
    const prev = Number(digits[i - 1]);
    const curr = Number(digits[i]);
    if (curr !== (prev + 1) % 10) asc = false;
    if (curr !== (prev + 9) % 10) desc = false;
  }
  return asc || desc;
}

function isRepeatingPattern(digits: string): boolean {
  if (/^(\d)\1+$/.test(digits)) return true; // e.g., 000000, 11111111
  if (/^(\d{2})\1+$/.test(digits)) return true; // e.g., 545454, 121212, 010101
  if (/^(\d{3})\1+$/.test(digits)) return true; // e.g., 123123
  if (/^(\d{4})\1+$/.test(digits)) return true; // e.g., 12341234
  const uniqueDigits = new Set(digits.split(''));
  if (digits.length >= 6 && uniqueDigits.size <= 2) return true; // e.g., 1112111
  if (digits.length >= 10 && uniqueDigits.size <= 3) return true; // e.g., 1122331122
  return false;
}

function hasRepeatedSubstringRun(digits: string): boolean {
  if (/(.)\1{4,}/.test(digits)) return true; // 5+ identical digits in a row
  if (/(\d{2})\1{2,}/.test(digits)) return true; // 2-digit block repeated 3+ times (e.g. 545454)
  if (/(00000|12345|54321|98765|56789)/.test(digits)) return true;
  return false;
}

export function validateTrackingRef(raw: string): string | null {
  const trackingRef = normalizeTrackingCode(raw);
  if (!/^\d{6,24}$/.test(trackingRef)) {
    return 'کد پیگیری بانکی باید فقط شامل ۶ تا ۲۴ رقم واقعی باشد (شماره مرجع یا پیگیری رسید کارت‌به‌کارت).';
  }
  if (
    isRepeatingPattern(trackingRef) ||
    isSequentialDigits(trackingRef) ||
    hasRepeatedSubstringRun(trackingRef)
  ) {
    return 'کد پیگیری واردشده الگوی نامعتبر، تکراری یا تستی دارد؛ لطفاً شماره پیگیری واقعی رسید بانکی را وارد کنید.';
  }
  return null;
}

export function validatePayerCardLast4(raw: string): string | null {
  const last4 = normalizeCardLast4(raw);
  if (!/^\d{4}$/.test(last4)) {
    return 'لطفاً دقیقاً ۴ رقم آخر کارت بانکی مبدأ را وارد کنید.';
  }
  if (/^(\d)\1{3}$/.test(last4)) {
    return '۴ رقم آخر کارت بانکی نمی‌تواند همگی یکسان باشد (مثل 0000 یا 1111).';
  }
  if (/^(\d{2})\1$/.test(last4)) {
    return '۴ رقم آخر کارت بانکی الگوی تکراری/تستی دارد (مثل 5454 یا 1212). لطفاً رقم واقعی کارت خود را وارد کنید.';
  }
  if (isSequentialDigits(last4)) {
    return '۴ رقم آخر کارت بانکی الگوی متوالی/تستی دارد (مثل 1234 یا 4321).';
  }
  return null;
}

export function validatePayerName(raw: string): string | null {
  const normalized = String(raw ?? '')
    .trim()
    .replace(/\u200c+/g, '\u200c')
    .replace(/\s+/g, ' ');

  if (normalized.length < 5 || normalized.length > 80) {
    return 'نام و نام خانوادگی کامل صاحب کارت واریزکننده را وارد کنید (حداقل نام و نام خانوادگی).';
  }

  // Only allow Persian/Arabic/Latin letters, spaces, ZWNJ, and hyphens (no digits or symbols)
  if (!/^[\u0600-\u06FF\u200cA-Za-z\s\-]+$/.test(normalized)) {
    return 'نام صاحب کارت فقط باید شامل حروف باشد (بدون عدد یا کاراکتر خاص).';
  }

  // Reject 3+ identical consecutive characters (catches keyboard mash like "یییییییب" or "اااا")
  if (/(.)\1{2,}/u.test(normalized.replace(/\s+/g, ''))) {
    return 'نام واردشده شامل حروف تکراری غیرواقعی است؛ لطفاً نام و نام خانوادگی واقعی صاحب کارت را وارد کنید.';
  }

  const words = normalized
    .split(/\s+/)
    .map((w) => w.replace(/[\u200c\-]+/g, ''))
    .filter(Boolean);

  if (words.length < 2) {
    return 'لطفاً هم نام و هم نام خانوادگی صاحب کارت واریزکننده را وارد کنید (مثلاً: علی رضایی).';
  }

  for (const word of words) {
    if (word.length < 2) {
      return 'هر بخش از نام و نام خانوادگی صاحب کارت باید حداقل ۲ حرف باشد.';
    }
    const lower = word.toLowerCase();
    if (DUMMY_PAYER_WORDS.has(lower)) {
      return 'نام واردشده غیرواقعی یا آزمایشی است؛ لطفاً نام واقعی صاحب کارت بانکی را وارد کنید.';
    }
    const uniqueChars = new Set(lower.split(''));
    if (word.length >= 3 && uniqueChars.size <= 1) {
      return 'نام واردشده الگوی غیرواقعی دارد؛ لطفاً نام واقعی صاحب کارت را وارد کنید.';
    }
    if (word.length >= 6 && uniqueChars.size <= 2) {
      return 'نام واردشده الگوی غیرواقعی دارد؛ لطفاً نام واقعی صاحب کارت را وارد کنید.';
    }
  }

  return null;
}

export function isValidReceiptImageDataUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.length > 550_000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}

export interface CardTransferSubmissionInput {
  trackingRef: string;
  payerCardLast4: string;
  payerName: string;
  receiptImageUrl?: string | null;
}

export type CardTransferValidationResult =
  | {
      valid: true;
      trackingRef: string;
      payerCardLast4: string;
      payerName: string;
      receiptImageUrl: string;
    }
  | {
      valid: false;
      error: string;
    };

export function validateCardTransferSubmission(
  input: CardTransferSubmissionInput
): CardTransferValidationResult {
  const trackingErr = validateTrackingRef(input.trackingRef);
  if (trackingErr) {
    return { valid: false, error: trackingErr };
  }

  const cardErr = validatePayerCardLast4(input.payerCardLast4);
  if (cardErr) {
    return { valid: false, error: cardErr };
  }

  const nameErr = validatePayerName(input.payerName);
  if (nameErr) {
    return { valid: false, error: nameErr };
  }

  const rawReceipt = typeof input.receiptImageUrl === 'string' ? input.receiptImageUrl.trim() : '';
  if (!rawReceipt) {
    return {
      valid: false,
      error: 'لطفاً تصویر واضح فیش یا اسکرین‌شات رسید بانکی را پیوست کنید.',
    };
  }
  if (!isValidReceiptImageDataUrl(rawReceipt)) {
    return {
      valid: false,
      error: 'فرمت یا حجم تصویر فیش واریزی نامعتبر است (فقط JPG/PNG/WebP با حجم زیر ۴۰۰ کیلوبایت مجاز است).',
    };
  }

  return {
    valid: true,
    trackingRef: normalizeTrackingCode(input.trackingRef),
    payerCardLast4: normalizeCardLast4(input.payerCardLast4),
    payerName: String(input.payerName ?? '').trim().replace(/\u200c+/g, '\u200c').replace(/\s+/g, ' '),
    receiptImageUrl: rawReceipt,
  };
}

export const MAX_CARD_TRACKING_ATTEMPTS = 3;
