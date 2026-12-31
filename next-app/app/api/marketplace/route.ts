import { findUserIdByUid, getMarketplaceData } from '@shared/db/repository.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { getOptionalUser } from '../../../lib/auth';
import { jsonError } from '../../../lib/http';

// Port of GET /api/marketplace (src/server/routes/public.ts) — identical
// query-param semantics, including the legacy bare-call showcase behaviour.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const parseIntParam = (value: string | null): number | undefined => {
      if (typeof value !== 'string' || value.trim() === '') return undefined;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? Math.trunc(parsed) : undefined;
    };
    const strParam = (value: string | null): string | undefined =>
      typeof value === 'string' && value.trim() !== '' ? value : undefined;

    const page = parseIntParam(searchParams.get('page'));
    const limitRaw = parseIntParam(searchParams.get('limit'));
    const paginated = page !== undefined || limitRaw !== undefined;
    const sort = (
      [
        'priority',
        'urgent',
        'pelle',
        'ladder',
        'newest',
        'cheapest',
        'popular',
        'highest-rated',
      ] as const
    ).find((s) => s === strParam(searchParams.get('sort')));

    const idsRaw = strParam(searchParams.get('ids'));
    const ids = idsRaw
      ? idsRaw
          .split(',')
          .map((part) => Number(part.trim()))
          .filter((n) => Number.isInteger(n) && n > 0)
          .slice(0, 100)
      : undefined;

    // Signed-in owners don't see their own ads in public browse/search.
    const viewer = await getOptionalUser(req);
    const viewerId =
      viewer?.userId ?? (viewer?.uid ? await findUserIdByUid(viewer.uid) : null) ?? undefined;

    const data = await getMarketplaceData({
      excludeOwnerId: viewerId,
      q: strParam(searchParams.get('q')),
      category: strParam(searchParams.get('category')),
      city: strParam(searchParams.get('city')),
      nearby: searchParams.get('nearby') === '1',
      maxPrice: parseIntParam(searchParams.get('maxPrice')),
      maxDeposit: parseIntParam(searchParams.get('maxDeposit')),
      verifiedOnly:
        searchParams.get('verifiedOnly') === '1' || searchParams.get('verifiedOnly') === 'true',
      condition: strParam(searchParams.get('condition')),
      rentalUnit: strParam(searchParams.get('rentalUnit')),
      availableDate: strParam(searchParams.get('availableDate')),
      sort,
      page,
      limit: limitRaw !== undefined ? Math.min(100, Math.max(1, limitRaw)) : undefined,
      ids: ids && ids.length > 0 ? ids : undefined,
      ownerId: parseIntParam(searchParams.get('ownerId')),
      excludeId: parseIntParam(searchParams.get('excludeId')),
      light: searchParams.get('light') === '1',
      // Showcase (demo data) is included for the legacy bare call and when
      // explicitly requested, but skipped on paginated/search requests.
      includeShowcase:
        searchParams.get('showcase') === '1' || (!paginated && searchParams.get('showcase') !== '0'),
    });
    return Response.json(data);
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطای سرور در دریافت اطلاعات بازار')
    );
  }
}
