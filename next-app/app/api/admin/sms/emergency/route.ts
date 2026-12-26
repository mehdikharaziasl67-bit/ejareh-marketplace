import { z } from 'zod';
import { sendEmergencySmsToPhone } from '@shared/db/promoAndSmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  phone: z.string().trim().min(10).max(16),
  message: z.string().trim().min(5).max(400),
});

/** Port of POST /api/admin/sms/emergency (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'شماره موبایل معتبر و متن پیام اضطراری (حداقل ۵ حرف) را وارد کنید.');
  }
  try {
    const result = await sendEmergencySmsToPhone(parsed.data);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Error && error.message === 'INVALID_PHONE') {
      return jsonError(400, 'فرمت شماره موبایل صحیح نیست.');
    }
    if (error instanceof Error && error.message === 'INVALID_MESSAGE') {
      return jsonError(400, 'متن پیام اضطراری باید حداقل ۵ حرف باشد.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ارسال پیامک اضطراری'));
  }
}
