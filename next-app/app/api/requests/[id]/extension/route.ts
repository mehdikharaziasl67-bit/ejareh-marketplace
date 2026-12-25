import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { handleRequestExtension } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const extensionSchema = z.object({
  action: z.enum(['request', 'approve', 'reject']),
  extraDays: z.number().int().min(1).max(365).optional(),
});

/** Port of POST /api/requests/:id/extension (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const requestId = Number(id);
  const parsed = extensionSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(requestId) || requestId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات درخواست تمدید نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await handleRequestExtension(
      requestId,
      user.id,
      parsed.data.action,
      parsed.data.extraDays,
    );
    if (!updated) {
      return jsonError(404, 'درخواست اجاره یافت نشد.');
    }
    return Response.json({ ok: true, request: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'شما اجازه انجام این عملیات را ندارید.');
    }
    if (error instanceof Error && error.message === 'EXTENSION_NOT_ALLOWED') {
      return jsonError(400, 'در وضعیت فعلی درخواست امکان ثبت تمدید وجود ندارد.');
    }
    // Express parity: other extension errors surface as 400, not 500.
    return jsonError(400, getSafeClientErrorMessage(error, 'خطا در بررسی تمدید'));
  }
}
