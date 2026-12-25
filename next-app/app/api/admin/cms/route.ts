import { getAdminCmsPayload } from '@shared/db/cmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of GET /api/admin/cms (src/server/routes/admin.ts). */
export async function GET(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  try {
    const payload = await getAdminCmsPayload();
    return Response.json(payload);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در دریافت محتوای مدیریت'));
  }
}
