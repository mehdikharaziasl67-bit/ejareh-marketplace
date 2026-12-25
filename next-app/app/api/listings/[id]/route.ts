import { getListingDetailData } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { jsonError } from '../../../../lib/http';

// Port of GET /api/listings/:id (src/server/routes/public.ts).
export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return jsonError(404, 'این آگهی یافت نشد.');
    }
    const data = await getListingDetailData(id);
    if (!data) {
      return jsonError(404, 'این آگهی یافت نشد.');
    }
    return Response.json(data);
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطای سرور در دریافت اطلاعات آگهی')
    );
  }
}
