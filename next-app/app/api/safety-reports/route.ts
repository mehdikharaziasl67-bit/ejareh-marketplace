import { z } from 'zod';
import {
  createSafetyReportRecord,
  getOrCreateUser,
} from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { getOptionalUser } from '@/lib/auth';
import { jsonError, parseJsonBody } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

const reportSchema = z.object({
  reportType: z.enum(['listing', 'user', 'dispute']),
  targetRef: z.string().max(160).optional(),
  description: z.string().min(5).max(2000),
});

/** Port of POST /api/safety-reports (src/server/routes/listings.ts). */
export async function POST(req: Request) {
  const limited = await checkDbRateLimit(
    req,
    'report',
    10,
    15 * 60_000,
    'تعداد پیام یا گزارش ارسالی در بازه کوتاه بیش از حد مجاز است.',
  );
  if (limited) return limited;

  const parsed = reportSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات گزارش ناقص یا نامعتبر است.');
  }
  try {
    const authUser = await getOptionalUser(req);
    let reporterId: number | null = null;
    if (authUser) {
      const user = await getOrCreateUser(
        authUser.uid,
        authUser.email ?? '',
        authUser.name,
        authUser.phone,
      );
      reporterId = user.id;
    }
    const created = await createSafetyReportRecord(reporterId, parsed.data);
    return Response.json({ report: created }, { status: 201 });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'ثبت گزارش ناموفق بود.'));
  }
}
