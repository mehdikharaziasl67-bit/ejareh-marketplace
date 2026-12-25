import { getPublicCmsPayload } from '@shared/db/cmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { jsonError } from '../../../lib/http';

// Port of GET /api/cms (src/server/routes/public.ts).
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const payload = await getPublicCmsPayload();
    return Response.json(payload);
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در دریافت محتوای سایت')
    );
  }
}
