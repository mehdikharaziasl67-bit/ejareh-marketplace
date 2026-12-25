import { z } from 'zod';
import { updateSiteSettingsRow } from '@shared/db/cmsRepo.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  heroTitle: z.string().trim().min(3).max(200).optional(),
  heroSubtitle: z.string().trim().min(3).max(500).optional(),
  announcementText: z.string().trim().max(300).optional(),
  announcementEnabled: z.boolean().optional(),
  supportEmail: z.string().trim().email().max(120).or(z.literal('')).optional(),
  supportPhone: z.string().trim().max(40).optional(),
  supportHours: z.string().trim().max(120).optional(),
  footerAbout: z.string().trim().max(500).optional(),
});

/** Port of PATCH /api/admin/cms/settings (src/server/routes/admin.ts). */
export async function PATCH(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'مقادیر تنظیمات محتوای سایت نامعتبر است.');
  }
  try {
    const updated = await updateSiteSettingsRow(parsed.data);
    return Response.json({ ok: true, settings: updated });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ذخیره محتوای سایت'));
  }
}
