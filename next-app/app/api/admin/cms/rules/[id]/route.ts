import { z } from 'zod';
import { deleteSiteRule, updateSiteRule } from '@shared/db/cmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const ruleSchema = z.object({
  section: z.enum(['terms', 'privacy', 'safety']),
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(5).max(3000),
  sortOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

/** Port of PATCH /api/admin/cms/rules/:id (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const ruleId = Number(id);
  const parsed = ruleSchema.partial().safeParse(await parseJsonBody(req));
  if (!Number.isInteger(ruleId) || ruleId <= 0 || !parsed.success) {
    return jsonError(400, 'اطلاعات ویرایش قانون نامعتبر است.');
  }
  try {
    const updated = await updateSiteRule(ruleId, parsed.data);
    if (!updated) {
      return jsonError(404, 'قانون یافت نشد.');
    }
    return Response.json({ ok: true, rule: { ...updated, id: String(updated.id) } });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ویرایش قانون'));
  }
}

/** Port of DELETE /api/admin/cms/rules/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const ruleId = Number(id);
  if (!Number.isInteger(ruleId) || ruleId <= 0) {
    return jsonError(400, 'شناسه قانون نامعتبر است.');
  }
  try {
    const deleted = await deleteSiteRule(ruleId);
    if (!deleted) {
      return jsonError(404, 'قانون یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف قانون'));
  }
}
