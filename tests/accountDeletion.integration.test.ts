/**
 * Integration tests for deleteMyAccountRecord against a real PostgreSQL.
 *
 * Skipped unless EJAREH_RUN_DB_TESTS=1 and a database is configured
 * (DATABASE_URL or SQL_* env vars — CI smoke jobs set both). Rows created
 * here use unique markers and are cleaned up in `after`.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomInt } from 'crypto';
import { after, describe, it } from 'node:test';
import { and, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import {
  categories,
  conversations,
  favorites,
  listings,
  notifications,
  otpCodes,
  paymentOrders,
  rentalRequests,
  userSessions,
  users,
} from '../src/db/schema.ts';
import {
  deleteMyAccountRecord,
  getOrCreateUser,
} from '../src/db/repository.ts';
import { hashSessionToken } from '../src/lib/session.ts';

const hasDbEnv = Boolean(
  process.env['DATABASE_URL']?.startsWith('postgres') || process.env['SQL_HOST'],
);
const runDbTests = process.env['EJAREH_RUN_DB_TESTS'] === '1' && hasDbEnv;

const stamp = `${Date.now().toString(36)}${randomInt(0, 1_000_000)}`;
const createdUserIds: number[] = [];
const createdPhones: string[] = [];
const createdCategoryIds: string[] = [];

function makePhone(): string {
  return `0912${String(randomInt(1_000_000, 9_999_999))}`;
}

async function insertTestUser(fullName = 'کاربر تست حذف حساب') {
  const phone = makePhone();
  const [row] = await db
    .insert(users)
    .values({
      uid: `phone:${phone}`,
      email: 'deleted-account-test@example.invalid',
      fullName,
      phone,
      nationalCode: '0012345678',
      bankCardLast4: '6037',
      kycStatus: 'verified',
      verified: true,
    })
    .returning();
  assert.ok(row);
  createdUserIds.push(row.id);
  createdPhones.push(phone);
  return row;
}

async function insertSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.insert(userSessions).values({
    userId,
    tokenHash: hashSessionToken(token),
    userAgent: 'account-deletion-integration-test',
    expiresAt: new Date(Date.now() + 60 * 60_000),
  });
  return token;
}

async function insertCategory(): Promise<string> {
  const id = `test-cat-${stamp}-${randomInt(0, 1_000_000_000)}`;
  await db.insert(categories).values({ id, name: 'دسته تست حذف حساب', shortName: 'تست' });
  createdCategoryIds.push(id);
  return id;
}

async function insertListing(ownerId: number, categoryId: string, status = 'active') {
  const [row] = await db
    .insert(listings)
    .values({
      slug: `test-listing-${stamp}-${ownerId}-${randomInt(0, 1_000_000)}`,
      ownerId,
      categoryId,
      title: 'آگهی تست حذف حساب',
      description: 'آگهی آزمایشی برای تست یکپارچه حذف حساب',
      city: 'تهران',
      neighborhood: 'مرکز',
      priceDaily: 10000,
      status,
    })
    .returning();
  assert.ok(row);
  return row;
}

after(async () => {
  if (!runDbTests) return;
  const sweeps: Array<() => Promise<unknown>> = [
    () =>
      db
        .delete(rentalRequests)
        .where(
          or(
            inArray(rentalRequests.renterId, createdUserIds),
            inArray(rentalRequests.ownerId, createdUserIds),
          ),
        ),
    () =>
      db
        .delete(conversations)
        .where(
          or(
            inArray(conversations.renterId, createdUserIds),
            inArray(conversations.ownerId, createdUserIds),
          ),
        ),
    () =>
      db
        .delete(paymentOrders)
        .where(inArray(paymentOrders.userId, createdUserIds)),
    () => db.delete(favorites).where(inArray(favorites.userId, createdUserIds)),
    () => db.delete(notifications).where(inArray(notifications.userId, createdUserIds)),
    () => db.delete(userSessions).where(inArray(userSessions.userId, createdUserIds)),
    () => db.delete(listings).where(inArray(listings.ownerId, createdUserIds)),
    () => db.delete(otpCodes).where(inArray(otpCodes.phone, createdPhones)),
    () => db.delete(categories).where(inArray(categories.id, createdCategoryIds)),
    () => db.delete(users).where(inArray(users.id, createdUserIds)),
  ];
  for (const sweep of sweeps) {
    try {
      await sweep();
    } catch {
      // best-effort cleanup of test fixtures
    }
  }
});

describe(
  'deleteMyAccountRecord (integration)',
  { skip: runDbTests ? false : 'set EJAREH_RUN_DB_TESTS=1 and DATABASE_URL/SQL_* to run' },
  () => {
    it('soft-deletes: anonymizes, revokes sessions, pauses listings, keeps financial rows', async () => {
      const categoryId = await insertCategory();
      const user = await insertTestUser();
      const other = await insertTestUser('کاربر دیگر نباید تغییر کند');
      const realPhone = user.phone as string;

      await insertSession(user.id);
      const otherToken = await insertSession(other.id);
      const listing = await insertListing(user.id, categoryId);
      await db
        .insert(favorites)
        .values({ userId: user.id, listingId: listing.id })
        .onConflictDoNothing();
      await db.insert(notifications).values({
        userId: user.id,
        title: 'اعلان تست',
        description: 'این اعلان باید حذف شود',
      });
      await db.insert(otpCodes).values({
        phone: realPhone,
        codeHash: 'pending-hash',
        expiresAt: new Date(Date.now() + 2 * 60_000),
      });
      const [conversation] = await db
        .insert(conversations)
        .values({ listingId: listing.id, renterId: other.id, ownerId: user.id })
        .returning();
      assert.ok(conversation);
      await db.insert(paymentOrders).values({
        userId: user.id,
        listingId: listing.id,
        orderCode: `TEST-DEL-${stamp}`,
        orderType: 'listing_fee',
        amount: 42000,
        status: 'paid',
        payerName: user.fullName,
        payerCardLast4: '6037',
        trackingRef: 'BANKREF-TEST-1',
      });

      const result = await deleteMyAccountRecord(user.id);
      assert.deepEqual(result, { ok: true });

      const [afterUser] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      assert.ok(afterUser);
      assert.equal(afterUser.phone, `deleted-${user.id}`);
      assert.equal(afterUser.uid, `deleted-${user.id}`);
      assert.equal(afterUser.fullName, 'کاربر حذف‌شده');
      assert.equal(afterUser.email, '');
      assert.equal(afterUser.nationalCode, null);
      assert.equal(afterUser.bankCardLast4, null);
      assert.equal(afterUser.kycStatus, 'unverified');
      assert.equal(afterUser.verified, false);
      assert.equal(afterUser.isBlacklisted, true);
      assert.equal(afterUser.blacklistReason, 'حذف حساب توسط کاربر');
      assert.ok(afterUser.deletedAt instanceof Date);

      const sessions = await db
        .select()
        .from(userSessions)
        .where(eq(userSessions.userId, user.id));
      assert.ok(sessions.length >= 1);
      assert.ok(sessions.every((s) => s.revokedAt !== null));

      const userFavorites = await db
        .select()
        .from(favorites)
        .where(eq(favorites.userId, user.id));
      assert.equal(userFavorites.length, 0);
      const userNotifications = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, user.id));
      assert.equal(userNotifications.length, 0);
      const pendingOtps = await db
        .select()
        .from(otpCodes)
        .where(and(eq(otpCodes.phone, realPhone), eq(otpCodes.consumed, false)));
      assert.equal(pendingOtps.length, 0);

      const [afterListing] = await db
        .select()
        .from(listings)
        .where(eq(listings.id, listing.id))
        .limit(1);
      assert.equal(afterListing?.status, 'paused');

      // Financial history remains, with the payer snapshot anonymized.
      const orders = await db
        .select()
        .from(paymentOrders)
        .where(eq(paymentOrders.userId, user.id));
      assert.equal(orders.length, 1);
      assert.equal(orders[0]?.orderCode, `TEST-DEL-${stamp}`);
      assert.equal(Number(orders[0]?.amount), 42000);
      assert.equal(orders[0]?.payerName, 'کاربر حذف‌شده');
      assert.equal(orders[0]?.payerCardLast4, null);

      // Conversations survive; counterpart reads the anonymized users row.
      const remainingConversation = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, conversation.id))
        .limit(1);
      assert.equal(remainingConversation.length, 1);

      // The other user is untouched (data and live session).
      const [afterOther] = await db
        .select()
        .from(users)
        .where(eq(users.id, other.id))
        .limit(1);
      assert.equal(afterOther?.phone, other.phone);
      assert.equal(afterOther?.fullName, other.fullName);
      assert.equal(afterOther?.isBlacklisted, false);
      assert.equal(afterOther?.deletedAt, null);
      const otherSessions = await db
        .select()
        .from(userSessions)
        .where(
          and(
            eq(userSessions.userId, other.id),
            eq(userSessions.tokenHash, hashSessionToken(otherToken)),
          ),
        );
      assert.equal(otherSessions[0]?.revokedAt, null);

      // The freed real phone registers as a brand-new account.
      const fresh = await getOrCreateUser(`phone:${realPhone}`, '', '', realPhone);
      assert.notEqual(fresh.id, user.id);
      assert.equal(fresh.isBlacklisted, false);
      assert.equal(fresh.deletedAt, null);
      createdUserIds.push(fresh.id);

      // Deleting again reports the already-inactive account.
      const again = await deleteMyAccountRecord(user.id);
      assert.equal(again.ok, false);
      if (!again.ok) {
        assert.equal(again.code, 'ALREADY_INACTIVE');
        assert.equal(again.status, 403);
      }
    });

    it('blocks with 409 while an active rental request exists (no writes)', async () => {
      const categoryId = await insertCategory();
      const owner = await insertTestUser('مالک تست');
      const renter = await insertTestUser('مستأجر تست');
      await insertSession(renter.id);
      const listing = await insertListing(owner.id, categoryId);
      await db.insert(rentalRequests).values({
        listingId: listing.id,
        renterId: renter.id,
        ownerId: owner.id,
        startDateLabel: '1405-01-01',
        endDateLabel: '1405-01-03',
        days: 2,
        rentalFee: 20000,
        totalEstimated: 20000,
        status: 'در حال اجاره',
      });

      const result = await deleteMyAccountRecord(renter.id);
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.code, 'ACTIVE_RENTAL_REQUEST');
        assert.equal(result.status, 409);
        assert.match(result.message, /درخواست‌های فعال/);
      }

      const [afterRenter] = await db
        .select()
        .from(users)
        .where(eq(users.id, renter.id))
        .limit(1);
      assert.equal(afterRenter?.phone, renter.phone);
      assert.equal(afterRenter?.isBlacklisted, false);
      assert.equal(afterRenter?.deletedAt, null);
      const sessions = await db
        .select()
        .from(userSessions)
        .where(eq(userSessions.userId, renter.id));
      assert.ok(sessions.every((s) => s.revokedAt === null));
    });

    it('blocks with 409 while an unpaid order exists (no writes)', async () => {
      const user = await insertTestUser('کاربر بدهکار تست');
      await db.insert(paymentOrders).values({
        userId: user.id,
        orderCode: `TEST-UNPAID-${stamp}`,
        orderType: 'listing_fee',
        amount: 10000,
        status: 'pending',
      });

      const result = await deleteMyAccountRecord(user.id);
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.code, 'UNPAID_ORDER');
        assert.equal(result.status, 409);
      }

      const [afterUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);
      assert.equal(afterUser?.phone, user.phone);
      assert.equal(afterUser?.deletedAt, null);
      const deletedSessions = await db
        .select()
        .from(userSessions)
        .where(and(eq(userSessions.userId, user.id), isNotNull(userSessions.revokedAt)));
      assert.equal(deletedSessions.length, 0);
    });
  },
);
