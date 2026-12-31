import { isValidIranianNationalCode } from '../utils/nationalCode.ts';

/**
 * Handover/return (تحویل و بازگشت کالا) requires a completed profile on both
 * sides: a real full name, the SMS-verified mobile number, a valid national
 * code and the last 4 digits of a bank card in the user's own name.
 */
export const PROFILE_INCOMPLETE_ERROR = 'PROFILE_INCOMPLETE';
export const PROFILE_INCOMPLETE_MESSAGE =
  'برای ثبت صورت‌جلسه تحویل یا بازگشت کالا، ابتدا پروفایل خود را کامل کنید: نام و نام خانوادگی واقعی، شماره موبایل، کد ملی ۱۰ رقمی و ۴ رقم آخر کارت بانکی به‌نام خودتان.';

export interface HandoverProfileFields {
  fullName: string;
  phone: string | null;
  nationalCode: string | null;
  bankCardLast4: string | null;
}

/** Persian labels of the profile fields that are still missing. */
export function getMissingProfileFields(profile: HandoverProfileFields): string[] {
  const missing: string[] = [];
  const name = (profile.fullName ?? '').trim();
  // Auto-generated placeholder names ("کاربر ۱۲۳۴", "کاربر اجاره") are not real names.
  if (name.length < 2 || /^کاربر(\s|$)/.test(name)) missing.push('نام و نام خانوادگی');
  if (!profile.phone || !profile.phone.trim()) missing.push('شماره موبایل');
  if (!profile.nationalCode || !isValidIranianNationalCode(profile.nationalCode)) {
    missing.push('کد ملی ۱۰ رقمی');
  }
  if (!/^\d{4}$/.test(profile.bankCardLast4 ?? '')) missing.push('۴ رقم آخر کارت بانکی');
  return missing;
}

export function isHandoverProfileComplete(profile: HandoverProfileFields): boolean {
  return getMissingProfileFields(profile).length === 0;
}
