import { z } from 'zod';
import { getOrCreateUser } from '@shared/db/repository.ts';
import { adminUpdateUserControls } from '@shared/db/trustAndRevenueRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  isAdmin: z.boolean().optional(),
  adCreditDelta: z.number().int().min(-100).max(500).optional(),
  adCreditBalance: z.number().int().min(0).max(5000).optional(),
  fullName: z.string().trim().min(2).max(100).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  email: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
  monetizationPlan: z.enum(['free', 'pro', 'agency']).optional(),
  smsOptIn: z.boolean().optional(),
});

/** Port of PATCH /api/admin/users/:id/controls (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const targetUserId = Number(id);
  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!Number.isInteger(targetUserId) || targetUserId <= 0 || !parsed.success) {
    return jsonError(400, 'مقادیر تغییر وضعیت کاربر نامعتبر است.');
  }
  try {
    const actor = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const updated = await adminUpdateUserControls(targetUserId, actor.id, parsed.data);
    if (!updated) {
      return jsonError(404, 'کاربر یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'CANNOT_REVOKE_SELF') {
      return jsonError(400, 'نمی‌توانید دسترسی مدیریت حساب خودتان را لغو کنید.');
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در بروزرسانی کاربر'));
  }
}
