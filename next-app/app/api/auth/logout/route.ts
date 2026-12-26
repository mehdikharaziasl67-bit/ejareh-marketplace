import { revokeUserSessionByHash } from '@shared/db/repository.ts';
import { hashSessionToken } from '@shared/lib/session.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import {
  applyClearSessionCookie,
  getBearerToken,
  getSessionToken,
  isValidCsrfRequest,
} from '../../../../lib/auth';
import { jsonError } from '../../../../lib/http';

// Port of POST /api/auth/logout (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const bearerToken = getBearerToken(req) ?? '';
  const cookieToken = getSessionToken(req);
  if (!bearerToken && cookieToken && !isValidCsrfRequest(req)) {
    return jsonError(403, 'درخواست خروج نامعتبر است.');
  }
  try {
    if (bearerToken && !bearerToken.includes('.')) {
      await revokeUserSessionByHash(hashSessionToken(bearerToken));
    }
    if (cookieToken) {
      await revokeUserSessionByHash(hashSessionToken(cookieToken));
    }
    const res = Response.json({ ok: true });
    return applyClearSessionCookie(res);
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در خروج از حساب کاربری')
    );
  }
}
