/**
 * Payment nudges for unpaid orders (listing registration fee, listing
 * renew and other promotion/package orders). Pure policy + copy builders
 * shared by the Express and Next.js servers; persistence and de-duping
 * live in src/db/trustAndRevenueRepo.ts (sendUnpaidPaymentReminders).
 *
 * A nudge is sent immediately when an unpaid order is created, then the
 * periodic sweep re-nudges at most once per PAYMENT_REMINDER_INTERVAL_MS
 * and at most PAYMENT_REMINDER_MAX_COUNT times per order. The order code
 * is embedded in every reminder description, which the sweep uses as the
 * de-dupe key (no extra schema needed).
 */

export const PAYMENT_NOTIFICATION_TYPE = 'payment';
export const PAYMENT_REMINDER_INTERVAL_MS = 24 * 60 * 60_000;
export const PAYMENT_REMINDER_MAX_COUNT = 5;
/** Marker/prefix embedded at the end of every reminder description. */
export const PAYMENT_REMINDER_MARKER_PREFIX = 'کد سفارش:';

export type PayableOrderType =
  | 'listing_fee'
  | 'ladder'
  | 'pelle'
  | 'urgent'
  | 'renew'
  | 'package_pro'
  | 'package_agency';

const ORDER_TYPE_LABELS: Record<PayableOrderType, string> = {
  listing_fee: 'هزینه ثبت آگهی',
  ladder: 'هزینه ارتقای نردبانی آگهی',
  pelle: 'هزینه پله آگهی',
  urgent: 'هزینه آگهی فوری',
  renew: 'هزینه تمدید آگهی',
  package_pro: 'بسته پرو',
  package_agency: 'بسته آژانس',
};

export function getPayableOrderLabel(orderType: string): string {
  return ORDER_TYPE_LABELS[orderType as PayableOrderType] ?? 'سفارش';
}

export interface PaymentReminderInput {
  orderCode: string;
  orderType: string;
  amount: number;
  listingTitle?: string | null;
}

export interface PaymentReminderMessage {
  title: string;
  description: string;
}

export function buildOrderPaymentReminder(
  input: PaymentReminderInput,
): PaymentReminderMessage {
  const label = getPayableOrderLabel(input.orderType);
  const amountLabel = `${Math.max(0, Math.round(input.amount)).toLocaleString('fa-IR')} تومان`;
  const listingTitle = input.listingTitle?.trim() || null;
  const listingPart = listingTitle ? ` «${listingTitle}»` : '';

  const title =
    input.orderType === 'listing_fee' && listingTitle
      ? `پرداخت هزینه ثبت آگهی «${listingTitle}» باقی مانده است`
      : input.orderType === 'renew' && listingTitle
        ? `پرداخت هزینه تمدید آگهی «${listingTitle}» باقی مانده است`
        : `پرداخت ${label} (${input.orderCode}) باقی مانده است`;

  const description =
    `برای تکمیل ${label}${listingPart}، مبلغ ${amountLabel} را از بخش «مالی و ارتقا» در داشبورد پرداخت کنید؛ ` +
    `سپس کد پیگیری کارت‌به‌کارت را ثبت کنید یا از درگاه آنلاین پرداخت کنید. ` +
    `تا زمان پرداخت، آگهی یا درخواست شما منتشر یا اعمال نمی‌شود. ${PAYMENT_REMINDER_MARKER_PREFIX} ${input.orderCode}`;

  return { title, description };
}

/**
 * Extract the order code embedded in a payment reminder description
 * («کد سفارش: …») so the UI can deep-link to the order in the billing tab.
 * Returns null for notifications that are not payment reminders.
 */
export function extractOrderCodeFromReminderDescription(
  description: string | null | undefined,
): string | null {
  if (!description) return null;
  const escapedPrefix = PAYMENT_REMINDER_MARKER_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = description.match(new RegExp(`${escapedPrefix}\\s*(\\S+)`));
  return match?.[1] ?? null;
}

export function shouldSendPaymentReminder(input: {
  now: number;
  lastSentAt: number | null;
  sentCount: number;
}): boolean {
  if (input.sentCount >= PAYMENT_REMINDER_MAX_COUNT) return false;
  if (input.lastSentAt === null) return true;
  return input.now - input.lastSentAt >= PAYMENT_REMINDER_INTERVAL_MS;
}
