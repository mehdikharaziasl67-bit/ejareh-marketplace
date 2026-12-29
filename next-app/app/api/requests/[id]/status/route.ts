import { z } from 'zod';
import {
  RentalCommissionRequiredError,
  getOrCreateUser,
  updateRequestStatusAuthorized,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const updateStatusSchema = z.object({
  status: z.enum(['در انتظار تایید', 'تایید شده', 'در حال اجاره', 'پایان‌یافته', 'لغو شده']),
});

/** Port of PATCH /api/requests/:id/status (src/server/routes/requests.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const requestId = Number(id);
  const parsed = updateStatusSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
    return jsonError(400, 'درخواست نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await updateRequestStatusAuthorized(
      requestId,
      user.id,
      parsed.data.status,
    );
    if (!updated) {
      return jsonError(404, 'درخواست اجاره یافت نشد.');
    }
    return Response.json({ request: updated });
  } catch (error) {
    if (error instanceof RentalCommissionRequiredError) {
      return Response.json(
        {
          error: error.message,
          requiresCommissionPayment: true,
          orderId: error.orderId,
          orderCode: error.orderCode,
          commissionAmount: error.commissionAmount,
          commissionPercent: error.commissionPercent,
          monthlyApprovedCount: error.monthlyApprovedCount,
          freeMonthlyLimit: error.freeMonthlyLimit,
          periodKey: error.periodKey,
        },
        { status: 402 },
      );
    }
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'شما اجازه تغییر وضعیت این درخواست را ندارید.');
    }
    if (error instanceof Error && error.message === 'INVALID_TRANSITION') {
      return jsonError(400, 'این تغییر وضعیت برای نقش یا مرحله فعلی مجاز نیست.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در تغییر وضعیت'));
  }
}
