import { getMonetizationSettingsRow } from '@shared/db/trustAndRevenueRepo.ts';
import { getConfiguredGateways } from '@shared/lib/paymentGateways.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { jsonError } from '../../../../lib/http';

// Port of GET /api/monetization/settings (src/server/routes/public.ts).
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const s = await getMonetizationSettingsRow();
    return Response.json({
      settings: {
        itemListingFee: Number(s.itemListingFee),
        shortStayListingFee: Number(s.shortStayListingFee),
        longTermListingFee: Number(s.longTermListingFee),
        ladderFee: Number(s.ladderFee),
        pelleFee: Number(s.pelleFee),
        pelleDays: s.pelleDays,
        urgentFee: Number(s.urgentFee),
        renewFee: Number(s.renewFee),
        proPackagePrice: Number(s.proPackagePrice),
        agencyPackagePrice: Number(s.agencyPackagePrice),
        listingValidityDays: s.listingValidityDays,
        reminderDaysBeforeExpiry: s.reminderDaysBeforeExpiry,
        smsNotificationsEnabled: s.smsNotificationsEnabled,
        welcomeCreditAmount: s.welcomeCreditAmount,
        firstListingFree: s.firstListingFree,
        freeListingDays: s.freeListingDays,
        freeListingMaxCount: s.freeListingMaxCount,
        freePelleDays: s.freePelleDays,
        freePellePerListingCount: s.freePellePerListingCount,
        freeLadderDays: s.freeLadderDays,
        freeLadderCount: s.freeLadderCount,
        freeUrgentDays: s.freeUrgentDays,
        freeUrgentCount: s.freeUrgentCount,
        freeRenewDays: s.freeRenewDays,
        freeRenewCount: s.freeRenewCount,
        freeApprovedRentalsPerMonth: s.freeApprovedRentalsPerMonth,
        rentalCommissionPercent: s.rentalCommissionPercent,
        requirePaymentBeforePublish: s.requirePaymentBeforePublish,
        requireAdminApproval: s.requireAdminApproval,
        gatewayMode: s.gatewayMode,
        manualCardNumber: s.manualCardNumber,
        manualAccountOwner: s.manualAccountOwner,
        configuredGateways: getConfiguredGateways(),
      },
    });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت تعرفه‌ها'));
  }
}
