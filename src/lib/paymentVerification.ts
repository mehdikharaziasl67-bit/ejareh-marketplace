const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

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
  if (/^(\d{2})\1+$/.test(digits)) return true; // e.g., 121212, 010101
  if (/^(\d{3})\1+$/.test(digits)) return true; // e.g., 123123
  const uniqueDigits = new Set(digits.split(''));
  if (digits.length >= 6 && uniqueDigits.size <= 2) return true; // e.g., 1112111
  return false;
}

export function isValidReceiptImageDataUrl(raw?: string | null): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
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
      receiptImageUrl: string | null;
    }
  | {
      valid: false;
      error: string;
    };

export function validateCardTransferSubmission(
  input: CardTransferSubmissionInput
): CardTransferValidationResult {
  const trackingRef = normalizeTrackingCode(input.trackingRef);
  if (!/^\d{6,24}$/.test(trackingRef)) {
    return {
      valid: false,
      error: 'کد پیگیری بانکی باید فقط شامل ۶ تا ۲۴ رقم باشد (شماره مرجع یا پیگیری رسید کارت‌به‌کارت).',
    };
  }

  if (isRepeatingPattern(trackingRef) || isSequentialDigits(trackingRef)) {
    return {
      valid: false,
      error: 'کد پیگیری واردشده الگوی نامعتبر یا تکراری دارد؛ لطفاً شماره پیگیری واقعی رسید بانکی را وارد کنید.',
    };
  }

  const payerCardLast4 = normalizeCardLast4(input.payerCardLast4);
  if (!/^\d{4}$/.test(payerCardLast4) || payerCardLast4 === '0000') {
    return {
      valid: false,
      error: 'لطفاً ۴ رقم آخر کارت بانکی مبدأ را به‌صورت صحیح (۴ رقم معتبر) وارد کنید.',
    };
  }

  const payerName = String(input.payerName ?? '').trim().replace(/\s+/g, ' ');
  const letterCount = (payerName.match(/[\u0600-\u06FFa-zA-Z]/g) ?? []).length;
  if (payerName.length < 3 || payerName.length > 80 || letterCount < 2) {
    return {
      valid: false,
      error: 'نام و نام خانوادگی صاحب کارت واریزکننده را کامل و معتبر وارد کنید (حداقل ۳ حرف).',
    };
  }

  const rawReceipt = typeof input.receiptImageUrl === 'string' ? input.receiptImageUrl.trim() : '';
  if (rawReceipt && !isValidReceiptImageDataUrl(rawReceipt)) {
    return {
      valid: false,
      error: 'فرمت یا حجم تصویر فیش واریزی نامعتبر است (فقط JPG/PNG/WebP با حجم زیر ۴۰۰ کیلوبایت مجاز است).',
    };
  }

  return {
    valid: true,
    trackingRef,
    payerCardLast4,
    payerName,
    receiptImageUrl: rawReceipt || null,
  };
}

export const MAX_CARD_TRACKING_ATTEMPTS = 3;
