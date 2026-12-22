import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  conversations,
  favorites,
  listings,
  listingSpecs,
  messages,
  notifications,
  rentalRequests,
  reviews,
  safetyReports,
  users,
} from './schema.ts';

function handleDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('خطا در ارتباط با پایگاه داده. لطفاً دوباره تلاش کنید.', { cause: error });
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'کا';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const safeName = displayName?.trim() || email.split('@')[0] || 'کاربر اجاره';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName: safeName,
        avatarInitials: makeInitials(safeName),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    handleDbError('getOrCreateUser', error);
  }
}

export async function updateUserProfile(
  uid: string,
  data: { fullName?: string; city?: string; role?: 'renter' | 'owner' }
) {
  try {
    const [updated] = await db
      .update(users)
      .set({
        ...(data.fullName ? { fullName: data.fullName, avatarInitials: makeInitials(data.fullName) } : {}),
        ...(data.city ? { city: data.city } : {}),
        ...(data.role ? { role: data.role } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  } catch (error) {
    handleDbError('updateUserProfile', error);
  }
}

export async function getMarketplaceData() {
  try {
    const [catRows, ownerRows, listingRows, specRows, reviewRows] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder)),
      db.select().from(users),
      db
        .select()
        .from(listings)
        .where(eq(listings.status, 'active'))
        .orderBy(desc(listings.createdAt)),
      db.select().from(listingSpecs).orderBy(asc(listingSpecs.sortOrder)),
      db.select().from(reviews).orderBy(desc(reviews.createdAt)),
    ]);

    const specsByListing = new Map<number, { label: string; value: string }[]>();
    for (const s of specRows) {
      const list = specsByListing.get(s.listingId) ?? [];
      list.push({ label: s.label, value: s.value });
      specsByListing.set(s.listingId, list);
    }

    const reviewsByListing = new Map<
      number,
      {
        id: string;
        authorName: string;
        authorInitials: string;
        rating: number;
        date: string;
        comment: string;
        verifiedRental: boolean;
      }[]
    >();
    for (const r of reviewRows) {
      const list = reviewsByListing.get(r.listingId) ?? [];
      list.push({
        id: `rv-${r.id}`,
        authorName: r.authorName,
        authorInitials: r.authorInitials,
        rating: r.rating,
        date: r.dateLabel,
        comment: r.comment,
        verifiedRental: r.verifiedRental,
      });
      reviewsByListing.set(r.listingId, list);
    }

    const countByCat = new Map<string, number>();
    for (const l of listingRows) {
      countByCat.set(l.categoryId, (countByCat.get(l.categoryId) ?? 0) + 1);
    }

    const ownersMap: Record<
      string,
      {
        id: string;
        name: string;
        avatarInitials: string;
        avatarBg: string;
        city: string;
        memberSince: string;
        rating: number;
        reviewCount: number;
        responseTime: string;
        verified: boolean;
        identityVerifiedAt?: string;
        activeListingsCount: number;
        completedRentals: number;
        online: boolean;
      }
    > = {};

    for (const u of ownerRows) {
      const activeCount = listingRows.filter((l) => l.ownerId === u.id).length;
      ownersMap[String(u.id)] = {
        id: String(u.id),
        name: u.fullName,
        avatarInitials: u.avatarInitials,
        avatarBg: u.avatarBg,
        city: u.city,
        memberSince: u.memberSince,
        rating: 4.8,
        reviewCount: Math.max(activeCount * 5, u.completedRentals),
        responseTime: u.responseTime,
        verified: u.verified,
        identityVerifiedAt: u.verificationNote ?? undefined,
        activeListingsCount: activeCount,
        completedRentals: u.completedRentals,
        online: true,
      };
    }

    const mappedListings = listingRows.map((l) => ({
      id: String(l.id),
      title: l.title,
      categoryId: l.categoryId,
      city: l.city,
      neighborhood: l.neighborhood,
      priceDaily: Number(l.priceDaily),
      priceWeekly: l.priceWeekly ? Number(l.priceWeekly) : undefined,
      priceMonthly: l.priceMonthly ? Number(l.priceMonthly) : undefined,
      deposit: Number(l.deposit),
      minDays: l.minDays,
      maxDays: l.maxDays,
      condition: l.condition,
      brand: l.brand ?? undefined,
      model: l.model ?? undefined,
      description: l.description,
      specs: specsByListing.get(l.id) ?? [],
      rules: Array.isArray(l.rules) ? l.rules : [],
      deliveryAvailable: l.deliveryAvailable,
      pickupAvailable: l.pickupAvailable,
      images: Array.isArray(l.images) ? l.images : [],
      hasVideo: l.hasVideo,
      artType: l.artType,
      ownerId: String(l.ownerId),
      rating: l.rating,
      reviewCount: l.reviewCount,
      postedAgo: 'ثبت‌شده در پایگاه داده',
      featured: l.featured,
      recommended: l.recommended,
      isNew: l.isNew,
      unavailableDays: Array.isArray(l.unavailableDays) ? l.unavailableDays : [],
      reviews: reviewsByListing.get(l.id) ?? [],
      photoCount: Math.max(1, Array.isArray(l.images) ? l.images.length : 1),
      cancellationPolicy: l.cancellationPolicy,
      requiredDocs: l.requiredDocs,
    }));

    const mappedCategories = catRows.map((c) => ({
      id: c.id,
      name: c.name,
      shortName: c.shortName,
      iconName: c.iconName,
      count: countByCat.get(c.id) ?? 0,
    }));

    return {
      categories: mappedCategories,
      owners: ownersMap,
      listings: mappedListings,
    };
  } catch (error) {
    handleDbError('getMarketplaceData', error);
  }
}

export async function createListingRecord(
  ownerId: number,
  input: {
    title: string;
    categoryId: string;
    city: string;
    neighborhood: string;
    description: string;
    brand?: string;
    model?: string;
    condition: string;
    priceDaily: number;
    priceWeekly?: number;
    priceMonthly?: number;
    deposit: number;
    minDays: number;
    maxDays: number;
    deliveryAvailable: boolean;
    pickupAvailable: boolean;
    images: string[];
    hasVideo: boolean;
    artType: string;
    rules: string[];
    requiredDocs: string;
    cancellationPolicy: string;
    specs: { label: string; value: string }[];
  }
) {
  try {
    const slug = `lst-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const [created] = await db
      .insert(listings)
      .values({
        slug,
        ownerId,
        categoryId: input.categoryId,
        title: input.title,
        description: input.description,
        city: input.city,
        neighborhood: input.neighborhood,
        brand: input.brand ?? null,
        model: input.model ?? null,
        condition: input.condition,
        priceDaily: input.priceDaily,
        priceWeekly: input.priceWeekly ?? null,
        priceMonthly: input.priceMonthly ?? null,
        deposit: input.deposit,
        minDays: input.minDays,
        maxDays: input.maxDays,
        deliveryAvailable: input.deliveryAvailable,
        pickupAvailable: input.pickupAvailable,
        images: input.images.filter((u) => !u.startsWith('blob:')), // don't persist ephemeral blob URLs
        hasVideo: input.hasVideo,
        artType: input.artType,
        rules: input.rules,
        requiredDocs: input.requiredDocs,
        cancellationPolicy: input.cancellationPolicy,
        isNew: true,
        status: 'active',
      })
      .returning();

    if (input.specs.length > 0) {
      await db.insert(listingSpecs).values(
        input.specs
          .filter((s) => s.label.trim() && s.value.trim())
          .map((s, idx) => ({
            listingId: created.id,
            label: s.label.trim(),
            value: s.value.trim(),
            sortOrder: idx + 1,
          }))
      );
    }

    return created;
  } catch (error) {
    handleDbError('createListingRecord', error);
  }
}

export async function deleteListingForOwner(listingId: number, ownerId: number) {
  try {
    const deleted = await db
      .delete(listings)
      .where(and(eq(listings.id, listingId), eq(listings.ownerId, ownerId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    handleDbError('deleteListingForOwner', error);
  }
}

export async function getFavoriteListingIds(userId: number): Promise<string[]> {
  try {
    const rows = await db
      .select({ listingId: favorites.listingId })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return rows.map((r) => String(r.listingId));
  } catch (error) {
    handleDbError('getFavoriteListingIds', error);
  }
}

export async function toggleFavoriteRecord(userId: number, listingId: number) {
  try {
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)));

    if (existing.length > 0) {
      await db
        .delete(favorites)
        .where(and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)));
      return { favorited: false };
    }

    await db.insert(favorites).values({ userId, listingId });
    return { favorited: true };
  } catch (error) {
    handleDbError('toggleFavoriteRecord', error);
  }
}

export async function createRentalRequestRecord(
  renterId: number,
  input: {
    listingId: number;
    startDateLabel: string;
    endDateLabel: string;
    days: number;
    notes?: string;
  }
) {
  try {
    const [item] = await db.select().from(listings).where(eq(listings.id, input.listingId));
    if (!item) return null;

    // Server-authoritative cost calculation (never trust client-sent prices!)
    const safeDays = Math.max(item.minDays, Math.min(item.maxDays, input.days));
    let rentalFee = safeDays * Number(item.priceDaily);
    if (safeDays >= 30 && item.priceMonthly) {
      rentalFee =
        Math.floor(safeDays / 30) * Number(item.priceMonthly) +
        (safeDays % 30) * Number(item.priceDaily);
    } else if (safeDays >= 7 && item.priceWeekly) {
      rentalFee =
        Math.floor(safeDays / 7) * Number(item.priceWeekly) +
        (safeDays % 7) * Number(item.priceDaily);
    }
    const serviceFee = Math.round(rentalFee * 0.05);
    const deposit = Number(item.deposit);
    const totalEstimated = rentalFee + serviceFee + deposit;

    const [created] = await db
      .insert(rentalRequests)
      .values({
        listingId: item.id,
        renterId,
        ownerId: item.ownerId,
        startDateLabel: input.startDateLabel,
        endDateLabel: input.endDateLabel,
        days: safeDays,
        rentalFee,
        serviceFee,
        deposit,
        totalEstimated,
        status: 'در انتظار تایید',
        notes: input.notes ?? null,
      })
      .returning();

    // Notify both parties cleanly
    await db.insert(notifications).values([
      {
        userId: item.ownerId,
        title: `درخواست اجاره جدید برای «${item.title}»`,
        description: `بازه ${input.startDateLabel} تا ${input.endDateLabel} (${safeDays} روز)`,
        type: 'request',
      },
      {
        userId: renterId,
        title: 'درخواست اجاره شما در پایگاه داده ثبت شد',
        description: `برای «${item.title}» در انتظار تایید مالک است.`,
        type: 'request',
      },
    ]);

    return {
      ...created,
      listingTitle: item.title,
      listingImage: Array.isArray(item.images) ? item.images[0] ?? '' : '',
    };
  } catch (error) {
    handleDbError('createRentalRequestRecord', error);
  }
}

export async function getUserRequestsAndNotifications(userId: number) {
  try {
    const [reqRows, notifRows, userRows, listingRows] = await Promise.all([
      db
        .select()
        .from(rentalRequests)
        .where(or(eq(rentalRequests.renterId, userId), eq(rentalRequests.ownerId, userId)))
        .orderBy(desc(rentalRequests.createdAt)),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt)),
      db.select().from(users),
      db.select().from(listings),
    ]);

    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const listingMap = new Map(listingRows.map((l) => [l.id, l]));

    const mappedRequests = reqRows.map((r) => {
      const l = listingMap.get(r.listingId);
      const isOwner = r.ownerId === userId;
      const other = userMap.get(isOwner ? r.renterId : r.ownerId);
      return {
        id: String(r.id),
        listingId: String(r.listingId),
        listingTitle: l?.title ?? 'کالا',
        listingImage: l && Array.isArray(l.images) ? l.images[0] ?? '' : '',
        startDateLabel: r.startDateLabel,
        endDateLabel: r.endDateLabel,
        days: r.days,
        rentalFee: Number(r.rentalFee),
        deposit: Number(r.deposit),
        totalEstimated: Number(r.totalEstimated),
        status: r.status,
        roleView: isOwner ? 'owner' : 'renter',
        counterpartyName: other?.fullName ?? 'کاربر',
        createdAt: 'ذخیره‌شده',
      };
    });

    const mappedNotifications = notifRows.map((n) => ({
      id: String(n.id),
      title: n.title,
      description: n.description,
      timeAgo: 'ثبت‌شده',
      read: n.read,
      type: n.type,
    }));

    return { requests: mappedRequests, notifications: mappedNotifications };
  } catch (error) {
    handleDbError('getUserRequestsAndNotifications', error);
  }
}

export async function updateRequestStatusAuthorized(
  requestId: number,
  userId: number,
  nextStatus: string
) {
  try {
    const [existing] = await db
      .select()
      .from(rentalRequests)
      .where(eq(rentalRequests.id, requestId));
    if (!existing) return null;

    if (existing.ownerId !== userId && existing.renterId !== userId) {
      throw new Error('FORBIDDEN');
    }

    const [updated] = await db
      .update(rentalRequests)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(eq(rentalRequests.id, requestId))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') throw error;
    handleDbError('updateRequestStatusAuthorized', error);
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userId, userId));
  } catch (error) {
    handleDbError('markAllNotificationsRead', error);
  }
}

export async function getOrCreateConversationRecord(userId: number, listingId: number) {
  try {
    const [item] = await db.select().from(listings).where(eq(listings.id, listingId));
    if (!item) return null;

    const existing = await db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.listingId, listingId),
          eq(conversations.renterId, userId),
          eq(conversations.ownerId, item.ownerId)
        )
      );

    if (existing.length > 0) return existing[0];

    const [created] = await db
      .insert(conversations)
      .values({
        listingId,
        renterId: userId,
        ownerId: item.ownerId,
      })
      .returning();

    return created;
  } catch (error) {
    handleDbError('getOrCreateConversationRecord', error);
  }
}

export async function getUserConversations(userId: number) {
  try {
    const convRows = await db
      .select()
      .from(conversations)
      .where(or(eq(conversations.renterId, userId), eq(conversations.ownerId, userId)))
      .orderBy(desc(conversations.lastMessageAt));

    if (convRows.length === 0) return [];

    const convIds = convRows.map((c) => c.id);
    const [msgRows, userRows, listingRows] = await Promise.all([
      db
        .select()
        .from(messages)
        .where(inArray(messages.conversationId, convIds))
        .orderBy(asc(messages.createdAt)),
      db.select().from(users),
      db.select().from(listings),
    ]);

    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const listingMap = new Map(listingRows.map((l) => [l.id, l]));

    return convRows.map((c) => {
      const l = listingMap.get(c.listingId);
      const otherId = c.renterId === userId ? c.ownerId : c.renterId;
      const other = userMap.get(otherId);
      const cMsgs = msgRows
        .filter((m) => m.conversationId === c.id)
        .map((m) => ({
          id: String(m.id),
          sender: m.senderId === userId ? 'me' : 'other',
          text: m.text ?? undefined,
          imageUrl: m.imageUrl ?? undefined,
          isRentalShortcut: m.isRentalShortcut,
          timestamp: m.createdAt.toLocaleTimeString('fa-IR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }));

      return {
        id: String(c.id),
        listingId: String(c.listingId),
        listingTitle: l?.title ?? 'کالا',
        listingPriceDaily: l ? Number(l.priceDaily) : 0,
        listingImage: l && Array.isArray(l.images) ? l.images[0] ?? '' : '',
        listingArtType: l?.artType ?? 'camera',
        otherOwnerId: String(otherId),
        otherName: other?.fullName ?? 'کاربر',
        otherInitials: other?.avatarInitials ?? 'کا',
        otherVerified: other?.verified ?? false,
        otherOnline: true,
        unreadCount: 0,
        lastMessageAt: 'ثبت‌شده',
        messages: cMsgs,
      };
    });
  } catch (error) {
    handleDbError('getUserConversations', error);
  }
}

export async function addMessageRecord(
  conversationId: number,
  senderId: number,
  payload: { text?: string; imageUrl?: string; isRentalShortcut?: boolean }
) {
  try {
    const [conv] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId));
    if (!conv) return null;
    if (conv.renterId !== senderId && conv.ownerId !== senderId) {
      throw new Error('FORBIDDEN');
    }

    const [created] = await db
      .insert(messages)
      .values({
        conversationId,
        senderId,
        text: payload.text ?? null,
        imageUrl: payload.imageUrl && !payload.imageUrl.startsWith('blob:') ? payload.imageUrl : null,
        isRentalShortcut: Boolean(payload.isRentalShortcut),
      })
      .returning();

    await db
      .update(conversations)
      .set({ lastMessageAt: new Date() })
      .where(eq(conversations.id, conversationId));

    return created;
  } catch (error) {
    if (error instanceof Error && error.message === 'FORBIDDEN') throw error;
    handleDbError('addMessageRecord', error);
  }
}

export async function createSafetyReportRecord(
  reporterId: number | null,
  input: { reportType: 'listing' | 'user' | 'dispute'; targetRef?: string; description: string }
) {
  try {
    const [created] = await db
      .insert(safetyReports)
      .values({
        reporterId,
        reportType: input.reportType,
        targetRef: input.targetRef ?? null,
        description: input.description,
      })
      .returning();
    return created;
  } catch (error) {
    handleDbError('createSafetyReportRecord', error);
  }
}
