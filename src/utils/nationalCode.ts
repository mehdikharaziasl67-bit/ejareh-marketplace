/**
 * Validates a 10-digit Iranian national ID (کد ملی) using the official check-digit rule.
 */
export function isValidIranianNationalCode(raw: string): boolean {
  const digits = raw.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  // Reject repeated digits like 0000000000 or 1111111111
  if (/^(\d)\1{9}$/.test(digits)) return false;
  const check = Number(digits[9]);
  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += Number(digits[i]) * (10 - i);
  }
  const rem = sum % 11;
  return rem < 2 ? check === rem : check === 11 - rem;
}

export function normalizeDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
}
