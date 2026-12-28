import { z } from 'zod';
import { updateMonetizationSettingsRow } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  itemListingFee: z.number().int().min(0).max(10_000_000).optional(),
  shortStayListingFee: z.number().int().min(0).max(10_000_000).optional(),
  longTermListingFee: z.number().int().min(0).max(10_000_000).optional(),
  ladderFee: z.number().int().min(0).max(10_000_000).optional(),
  pelleFee: z.number().int().min(0).max(10_000_000).optional(),
  pelleDays: z.number().int().min(1).max(5).optional(),
  urgentFee: z.number().int().min(0).max(10_000_000).optional(),
  renewFee: z.number().int().min(0).max(10_000_000).optional(),
  proPackagePrice: z.number().int().min(0).max(50_000_000).optional(),
  agencyPackagePrice: z.number().int().min(0).max(100_000_000).optional(),
  proPackageListings: z.number().int().min(0).max(1000).optional(),
  agencyPackageListings: z.number().int().min(0).max(1000).optional(),
  listingValidityDays: z.number().int().min(7).max(365).optional(),
  reminderDaysBeforeExpiry: z.number().int().min(1).max(14).optional(),
  smsNotificationsEnabled: z.boolean().optional(),
  welcomeCreditAmount: z.number().int().min(0).max(20).optional(),
  firstListingFree: z.boolean().optional(),
  freeListingDays: z.number().int().min(0).max(3650).optional(),
  freeListingMaxCount: z.number().int().min(0).max(1000).optional(),
  freePelleDays: z.number().int().min(0).max(3650).optional(),
  freePellePerListingCount: z.number().int().min(0).max(100).optional(),
  freeLadderDays: z.number().int().min(0).max(3650).optional(),
  freeLadderCount: z.number().int().min(0).max(100).optional(),
  freeUrgentDays: z.number().int().min(0).max(3650).optional(),
  freeUrgentCount: z.number().int().min(0).max(100).optional(),
  freeRenewDays: z.number().int().min(0).max(3650).optional(),
  freeRenewCount: z.number().int().min(0).max(100).optional(),
  freeApprovedRentalsPerMonth: z.number().int().min(0).max(1000).optional(),
  rentalCommissionPercent: z.number().min(0).max(100).optional(),
  renterCommissionPercent: z.number().min(0).max(100).optional(),
  proCommissionPercent: z.number().min(0).max(100).nullable().optional(),
  agencyCommissionPercent: z.number().min(0).max(100).nullable().optional(),
  requirePaymentBeforePublish: z.boolean().optional(),
  requireAdminApproval: z.boolean().optional(),
  autoApproveVerifiedUsers: z.boolean().optional(),
  autoPauseReportThreshold: z.number().int().min(0).max(50).optional(),
  bannedKeywords: z.string().max(4000).optional(),
  gatewayMode: z.enum(['manual', 'zarinpal', 'zibal']).optional(),
  manualCardNumber: z.string().max(40).optional(),
  manualAccountOwner: z.string().max(100).optional(),
});

/** Port of PATCH /api/admin/settings (src/server/routes/admin.ts). */
export async function PATCH(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'مقادیر تنظیمات تعرفه نامعتبر است.');
  }
  try {
    const updated = await updateMonetizationSettingsRow(parsed.data);
    return Response.json({ ok: true, settings: updated });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ذخیره تنظیمات'));
  }
}
