import { z } from 'zod';
import { deleteSiteGuide, updateSiteGuide } from '@shared/db/cmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const guideSectionSchema = z.object({
  heading: z.string().trim().min(1).max(200),
  paragraphs: z.array(z.string().trim().max(3000)).max(20).default([]),
  bullets: z.array(z.string().trim().max(500)).max(30).optional(),
});

const guideSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/^[a-z0-9-]+$/i, 'نامک انگلیسی باید فقط شامل حروف، عدد و خط تیره (-) باشد.'),
  title: z.string().trim().min(3).max(220),
  categoryLabel: z.string().trim().min(2).max(80).default('راهنمای اجاره'),
  readTime: z.string().trim().min(2).max(60).default('۳ دقیقه مطالعه'),
  summary: z.string().trim().min(5).max(500),
  searchCategoryId: z.string().trim().max(60).optional().nullable(),
  sections: z.array(guideSectionSchema).min(1).max(20),
  published: z.boolean().default(true),
});

/** Port of PATCH /api/admin/cms/guides/:id (src/server/routes/admin.ts). */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const guideId = Number(id);
  const parsed = guideSchema.partial().safeParse(await parseJsonBody(req));
  if (!Number.isInteger(guideId) || guideId <= 0 || !parsed.success) {
    return jsonError(
      400,
      (!parsed.success && parsed.error.issues[0]?.message) || 'اطلاعات ویرایش مقاله نامعتبر است.',
    );
  }
  try {
    const updated = await updateSiteGuide(guideId, parsed.data);
    if (!updated) {
      return jsonError(404, 'مقاله یافت نشد.');
    }
    return Response.json({ ok: true, guide: { ...updated, id: String(updated.id) } });
  } catch (error) {
    const msg = getSafeClientErrorMessage(error, '');
    if (msg.includes('unique') || msg.includes('duplicate')) {
      return jsonError(409, 'این نامک (slug) تکراری است.');
    }
    return jsonError(500, 'خطا در ویرایش مقاله');
  }
}

/** Port of DELETE /api/admin/cms/guides/:id (src/server/routes/admin.ts). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const { id } = await params;
  const guideId = Number(id);
  if (!Number.isInteger(guideId) || guideId <= 0) {
    return jsonError(400, 'شناسه مقاله نامعتبر است.');
  }
  try {
    const deleted = await deleteSiteGuide(guideId);
    if (!deleted) {
      return jsonError(404, 'مقاله یافت نشد.');
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در حذف مقاله'));
  }
}
