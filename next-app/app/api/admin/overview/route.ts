import { getAdminDashboardData } from '@shared/db/trustAndRevenueRepo.ts';
import { getConfiguredGateways } from '@shared/lib/paymentGateways.ts';
import { getSmsTemplatesStatus, isMelipayamakConfigured } from '@shared/lib/melipayamak.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of GET /api/admin/overview (src/server/routes/admin.ts). */
export async function GET(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  try {
    const overview = await getAdminDashboardData();
    const gateways = getConfiguredGateways();
    return Response.json({
      ...overview,
      settings: {
        ...overview.settings,
        configuredGateways: gateways,
      },
      readiness: {
        smsConfigured: isMelipayamakConfigured(),
        smsTemplates: getSmsTemplatesStatus(),
        zarinpalConfigured: gateways.zarinpal,
        zibalConfigured: gateways.zibal,
        appUrlConfigured: Boolean(process.env.APP_URL?.trim()),
        adminEmailsConfigured: Boolean(process.env.ADMIN_EMAILS?.trim()),
      },
    });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت اطلاعات پنل مدیریت'));
  }
}
