import { z } from 'zod';
import { createAdminDiscountCode } from '@shared/db/promoAndSmsRepo.ts';
import { requireAdminUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const schema = z.object({
  code: z.string().trim().min(3).max(32).regex(/^[A-Za-z0-9_-]+$/),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(300).optional(),
  discountType: z.enum(['percent', 'fixed']),
  discountValue: z.number().int().positive().max(10_000_000),
  maxDiscountAmount: z.number().int().positive().max(50_000_000).nullable().optional(),
  minOrderAmount: z.number().int().min(0).max(50_000_000).optional(),
  appliesTo: z.enum(['all', 'listing_fee', 'ladder', 'pelle', 'urgent', 'renew', 'package_pro', 'package_agency']),
  usageLimit: z.number().int().positive().max(100_000).nullable().optional(),
  perUserLimit: z.number().int().min(1).max(100).optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  isPublicPromo: z.boolean().optional(),
});

/** Port of POST /api/admin/discounts (src/server/routes/admin.ts). */
export async function POST(req: Request) {
  const auth = await requireAdminUser(req);
  if ('response' in auth) return auth.response;

  const parsed = schema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات کد تخفیف نامعتبر است (کد فقط شامل حروف انگلیسی، عدد، - و _ باشد).');
  }
  try {
    const created = await createAdminDiscountCode(parsed.data);
    return Response.json({ ok: true, discount: created }, { status: 201 });
  } catch (error) {
    return jsonError(
      400,
      error instanceof Error && error.message.includes('unique')
        ? 'این کد تخفیف قبلاً ثبت شده است.'
        : 'خطا در ایجاد کد تخفیف',
    );
  }
}
