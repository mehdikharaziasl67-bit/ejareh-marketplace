import { z } from 'zod';
import {
  deleteListingForOwner,
  getListingDetailData,
  getOrCreateUser,
  ListingEditLimitError,
  updateListingForOwner,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { jsonError } from '../../../../lib/http';
import { requireAuth } from '@/lib/auth';
import { parseJsonBody } from '@/lib/http';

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

const updateListingSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(1).max(3000).optional(),
  priceDaily: z.number().int().positive().optional(),
  deposit: z.number().int().min(0).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  neighborhood: z.string().trim().min(2).max(80).optional(),
  status: z.enum(['active', 'paused']).optional(),
});

/** Port of PATCH /api/listings/:id (src/server/routes/listings.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  const parsed = updateListingSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات ویرایش آگهی نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const updated = await updateListingForOwner(listingId, user.id, parsed.data);
    if (!updated) {
      return jsonError(404, 'آگهی یافت نشد یا دسترسی ویرایش ندارید.');
    }
    return Response.json({ listing: updated });
  } catch (error) {
    if (error instanceof ListingEditLimitError) {
      return jsonError(403, error.message);
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ویرایش آگهی'));
  }
}

/** Port of DELETE /api/listings/:id (src/server/routes/listings.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return jsonError(400, 'شناسه آگهی نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const deleted = await deleteListingForOwner(listingId, user.id);
    if (!deleted) {
      return jsonError(404, 'آگهی یافت نشد یا دسترسی حذف ندارید.');
    }
    return Response.json({ deleted: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف آگهی'));
  }
}
