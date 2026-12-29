import { findUserIdByUid, recordListingView } from '@shared/db/repository.ts';
import { buildAnonViewerKey } from '@shared/lib/listingStats.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { getOptionalUser } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { checkDbRateLimit } from '@/lib/rate-limit';

/**
 * Port of POST /api/listings/:id/view (src/server/routes/listings.ts).
 * Optional auth: signed-in viewers dedup by user id, guests by IP+UA
 * hash; owner and duplicate same-day views are accepted but not counted.
 */
export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const limited = await checkDbRateLimit(
    req,
    'listing_view',
    120,
    60_000,
    'تعداد بازدید ثبت‌شده در بازه کوتاه بیش از حد مجاز است.'
  );
  if (limited) return limited;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return jsonError(404, 'این آگهی یافت نشد.');
  }
  try {
    const viewer = await getOptionalUser(req);
    const userId =
      viewer?.userId ?? (viewer?.uid ? await findUserIdByUid(viewer.uid) : null) ?? null;
    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
    const result = await recordListingView({
      listingId,
      userId,
      anonKey: userId
        ? undefined
        : buildAnonViewerKey(forwardedFor, req.headers.get('user-agent') ?? ''),
    });
    if (result.reason === 'not_found') {
      return jsonError(404, 'این آگهی یافت نشد.');
    }
    return Response.json({ ok: true, counted: result.counted, reason: result.reason });
  } catch (error) {
    return jsonError(500, getSafeClientErrorMessage(error, 'خطا در ثبت بازدید آگهی'));
  }
}
