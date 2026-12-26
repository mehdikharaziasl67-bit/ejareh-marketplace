import { getPublicPromoCodes } from '@shared/db/promoAndSmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { jsonError } from '../../../../lib/http';

// Port of GET /api/promos/active (src/server/routes/public.ts).
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const promos = await getPublicPromoCodes();
    return Response.json({ promos });
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در دریافت طرح‌های تشویقی')
    );
  }
}
