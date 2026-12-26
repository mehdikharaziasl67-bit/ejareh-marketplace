import { z } from 'zod';
import {
  getFavoriteListingIds,
  getOrCreateUser,
  getUserConversations,
  getUserRequestsAndNotifications,
  updateUserProfile,
} from '@shared/db/repository.ts';
import { isUserAdmin } from '@shared/lib/admin.ts';
import { getSafeClientErrorMessage } from '@shared/lib/httpErrors.ts';
import { requireAuth } from '../../../lib/auth';
import { jsonError, parseJsonBody } from '../../../lib/http';

// Port of GET/PATCH /api/me (src/server/routes/auth.ts).
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;
  try {
    const user = await getOrCreateUser(
      auth.user.uid,
      auth.user.email ?? '',
      auth.user.name,
      auth.user.phone
    );
    const [favorites, dashboard, conversations, adminFlag] = await Promise.all([
      getFavoriteListingIds(user.id),
      getUserRequestsAndNotifications(user.id),
      getUserConversations(user.id),
      isUserAdmin(auth.user),
    ]);
    return Response.json({
      user: {
        id: String(user.id),
        uid: user.uid,
        email: user.email,
        phone: user.phone ?? undefined,
        fullName: user.fullName,
        avatarInitials: user.avatarInitials,
        city: user.city,
        role: user.role,
        verified: user.verified,
        isAdmin: adminFlag,
        kycStatus: user.kycStatus,
        isBlacklisted: user.isBlacklisted,
        renterRating: user.renterRating,
        renterReviewCount: user.renterReviewCount,
        monetizationPlan: user.monetizationPlan,
        adCreditBalance: user.adCreditBalance,
        smsOptIn: user.smsOptIn,
      },
      favorites,
      requests: dashboard.requests,
      notifications: dashboard.notifications,
      conversations,
    });
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در همگام‌سازی حساب کاربری')
    );
  }
}

const patchMeSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(120).or(z.literal('')).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  role: z.enum(['renter', 'owner']).optional(),
  smsOptIn: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const auth = await requireAuth(req);
  if ('response' in auth) return auth.response;

  const parsed = patchMeSchema.safeParse(await parseJsonBody(req));
  if (!parsed.success) {
    return jsonError(400, 'اطلاعات پروفایل نامعتبر است.');
  }
  try {
    const updated = await updateUserProfile(auth.user.uid, parsed.data);
    if (!updated) {
      return jsonError(404, 'حساب کاربری یافت نشد.');
    }
    return Response.json({
      user: {
        id: String(updated.id),
        uid: updated.uid,
        email: updated.email,
        phone: updated.phone ?? undefined,
        fullName: updated.fullName,
        avatarInitials: updated.avatarInitials,
        city: updated.city,
        role: updated.role,
        verified: updated.verified,
        smsOptIn: updated.smsOptIn,
      },
    });
  } catch (error) {
    return jsonError(
      500,
      getSafeClientErrorMessage(error, 'خطا در بروزرسانی پروفایل')
    );
  }
}
