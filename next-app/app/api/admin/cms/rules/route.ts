import { z } from 'zod';
import { createSiteRule } from '@shared/db/cmsRepo.ts';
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

/** Port of POST /api/admin/cms/rules (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = ruleSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'عنوان و متن قانون را کامل وارد کنید.');
  }
  try {
    const created = await createSiteRule(parsed.data);
    return Response.json(
      { ok: true, rule: { ...created, id: String(created.id) } },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ایجاد قانون'));
  }
}
