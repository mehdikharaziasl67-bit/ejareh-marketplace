import { z } from 'zod';
import {
  adminDeleteListing,
  adminUpdateListing,
} from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const updateSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(5).max(4000).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  neighborhood: z.string().trim().max(80).optional(),
  categoryId: z.string().trim().min(2).max(40).optional(),
  priceDaily: z.number().int().min(0).max(500_000_000).optional(),
  priceWeekly: z.number().int().min(0).max(2_000_000_000).nullable().optional(),
  priceMonthly: z.number().int().min(0).max(5_000_000_000).nullable().optional(),
  deposit: z.number().int().min(0).max(10_000_000_000).optional(),
  guaranteeType: z.string().trim().max(120).optional(),
  requiredDocs: z.string().trim().max(300).optional(),
  cancellationPolicy: z.string().trim().max(300).optional(),
  status: z
    .enum(['active', 'paused', 'expired', 'pending_payment', 'pending_review', 'rejected'])
    .optional(),
  isUrgent: z.boolean().optional(),
  isPelle: z.boolean().optional(),
  paymentStatus: z.enum(['paid', 'pending_payment', 'waived']).optional(),
  rejectionReason: z.string().trim().max(500).nullable().optional(),
  extendDays: z.number().int().min(1).max(365).optional(),
});

/** Port of PATCH /api/admin/listings/:id (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  const parsed = updateSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات ویرایش آگهی نامعتبر است.');
  }
  try {
    const updated = await adminUpdateListing(listingId, parsed.data);
    if (!updated) {
      return jsonError(404, 'آگهی یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بروزرسانی آگهی'));
  }
}

/** Port of DELETE /api/admin/listings/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return jsonError(400, 'شناسه آگهی نامعتبر است.');
  }
  try {
    const deleted = await adminDeleteListing(listingId);
    if (!deleted) {
      return jsonError(404, 'آگهی یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف آگهی'));
  }
}
