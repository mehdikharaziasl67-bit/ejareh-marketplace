import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { adminSetBlacklist } from '@shared/db/trustAndRevenueRepo.ts';
import { normalizeDigits } from '@shared/utils/nationalCode.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  userId: z.coerce.number().int().positive().optional(),
  phone: z.string().max(20).optional(),
  nationalCode: z.string().max(14).optional(),
  reason: z.string().trim().min(3).max(400),
  ban: z.boolean().default(true),
});

/** Port of POST /api/admin/blacklist (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات لیست سیاه نامعتبر است.');
  }
  try {
    const admin = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const result = await adminSetBlacklist(admin.id, {
      ...parsed.data,
      nationalCode: parsed.data.nationalCode
        ? normalizeDigits(parsed.data.nationalCode)
        : undefined,
    });
    return Response.json(result);
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت لیست سیاه'));
  }
}
