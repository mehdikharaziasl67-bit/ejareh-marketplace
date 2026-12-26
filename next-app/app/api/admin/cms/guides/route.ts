import { z } from 'zod';
import { createSiteGuide } from '@shared/db/cmsRepo.ts';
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

/** Port of POST /api/admin/cms/guides (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = guideSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message || 'اطلاعات مقاله ناقص یا نامعتبر است.');
  }
  try {
    const created = await createSiteGuide(parsed.data);
    return Response.json(
      { ok: true, guide: { ...created, id: String(created.id) } },
      { status: 201 },
    );
  } catch (error) {
    const msg = getSafeClientErrorMessage(error, '');
    if (msg.includes('unique') || msg.includes('duplicate')) {
      return jsonError(409, 'این نامک (slug) قبلاً برای مقاله دیگری ثبت شده است.');
    }
    return jsonError(500, 'خطا در ثبت مقاله جدید');
  }
}
