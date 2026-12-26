import { getOrCreateUser } from '@shared/db/repository.ts';
import { sendReturnReminder } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError } from '@/lib/http';

/** Port of POST /api/requests/:id/reminder (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const requestId = Number(id);
  if (!Number.isInteger(requestId) || requestId <= 0) {
    return jsonError(400, 'شناسه درخواست نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const result = await sendReturnReminder(requestId, user.id);
    if (!result) {
      return jsonError(404, 'درخواست یافت نشد.');
    }
    return Response.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'فقط مالک می‌تواند یادآوری بازگشت ارسال کند.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ارسال یادآوری'));
  }
}
