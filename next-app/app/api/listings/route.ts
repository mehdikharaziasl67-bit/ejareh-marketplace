import { z } from 'zod';
import { createListingRecord, getOrCreateUser } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';

const createListingSchema = z.object({
  title: z.string().min(3).max(160),
  categoryId: z.string().min(1).max(60),
  city: z.string().min(1).max(60),
  neighborhood: z.string().min(1).max(80),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  description: z.string().min(1).max(3000),
  brand: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  condition: z.enum(['نو', 'در حد نو', 'کارکرده تمیز', 'خوب']).default('در حد نو'),
  priceDaily: z.number().int().positive(),
  priceWeekly: z.number().int().positive().optional(),
  priceMonthly: z.number().int().positive().optional(),
  deposit: z.number().int().min(0).default(0),
  minDays: z.number().int().min(1).default(1),
  maxDays: z.number().int().min(1).default(30),
  deliveryAvailable: z.boolean().default(false),
  pickupAvailable: z.boolean().default(true),
  images: z.array(z.string()).default([]),
  hasVideo: z.boolean().default(false),
  artType: z.string().default('camera'),
  rules: z.array(z.string()).default([]),
  requiredDocs: z.string().default('کارت ملی هوشمند'),
  cancellationPolicy: z.string().default('لغو رایگان تا ۲۴ ساعت قبل از تحویل'),
  specs: z
    .array(
      z.object({
        label: z.string().trim().max(80),
        value: z.string().trim().max(240),
      })
    )
    .max(30)
    .default([]),
  guaranteeType: z.string().max(120).optional(),
  lateFeeMultiplier: z.number().min(1).max(3).optional(),
  itemDeclaredValue: z.number().int().min(0).optional(),
});

/** Port of POST /api/listings (src/server/routes/listings.ts). */
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = createListingSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات آگهی نامعتبر است.', {
      issues: parsed.error.issues,
    });
  }
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone,
    );
    const created = await createListingRecord(user.id, parsed.data);
    return Response.json(
      {
        id: String(created.id),
        status: created.status,
        order: created.order ?? null,
        listing: created,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === 'BLACKLISTED') {
      return jsonError(
        403,
        'حساب شما به دلیل مسدودی در لیست سیاه مجاز به ثبت آگهی نیست.',
      );
    }
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت آگهی'));
  }
}
