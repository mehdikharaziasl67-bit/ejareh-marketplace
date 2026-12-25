import { z } from 'zod';
import { addMessageRecord, getOrCreateUser } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const messageSchema = z.object({
  text: z.string().max(2000).optional(),
  imageUrl: z.string().max(460000).optional(),
  isRentalShortcut: z.boolean().optional(),
});

/** Port of POST /api/conversations/:id/messages (src/server/routes/requests.ts). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const convId = Number(id);
  const parsed = messageSchema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(convId) || convId <= 0 || !parsed.success) {
    return jsonError(400, 'متن پیام نامعتبر است.');
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const msg = await addMessageRecord(convId, user.id, parsed.data);
    if (!msg) {
      return jsonError(404, 'گفتگو یافت نشد.');
    }
    return Response.json({ message: msg }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      return jsonError(403, 'دسترسی به این گفتگو ندارید.');
    }
    if (error instanceof Error && error.message === 'EMPTY_MESSAGE') {
      return jsonError(400, 'متن یا تصویر معتبر برای ارسال پیام وارد کنید.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ارسال پیام'));
  }
}
