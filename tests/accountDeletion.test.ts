import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ACTIVE_RENTAL_REQUEST_STATUSES,
  ACCOUNT_DELETED_BLACKLIST_REASON,
  DELETED_USER_NAME,
  buildDeletedUserAnonymization,
  getAccountDeletionBlocker,
} from '../src/db/repository.ts';

describe('buildDeletedUserAnonymization', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');

  it('anonymizes phone-derived accounts and frees the real phone + uid for re-registration', () => {
    const patch = buildDeletedUserAnonymization({ id: 42, uid: 'phone:09123456789' }, now);
    assert.equal(patch.phone, 'deleted-42');
    assert.equal(patch.uid, 'deleted-42');
    assert.equal(patch.fullName, DELETED_USER_NAME);
    assert.equal(patch.email, '');
    assert.equal(patch.nationalCode, null);
    assert.equal(patch.bankCardLast4, null);
    assert.equal(patch.kycStatus, 'unverified');
    assert.equal(patch.verified, false);
    assert.equal(patch.verificationNote, null);
    assert.equal(patch.isBlacklisted, true);
    assert.equal(patch.blacklistReason, ACCOUNT_DELETED_BLACKLIST_REASON);
    assert.equal(patch.deletedAt, now);
  });

  it('keeps Firebase uids untouched while still anonymizing contact data', () => {
    const patch = buildDeletedUserAnonymization({ id: 7, uid: 'firebase-uid-abc' }, now);
    assert.equal(patch.uid, 'firebase-uid-abc');
    assert.equal(patch.phone, 'deleted-7');
    assert.equal(patch.fullName, DELETED_USER_NAME);
  });

  it('uses the shared deleted-user display name and owner-deletion reason', () => {
    assert.equal(DELETED_USER_NAME, 'کاربر حذف‌شده');
    assert.equal(ACCOUNT_DELETED_BLACKLIST_REASON, 'حذف حساب توسط کاربر');
  });
});

describe('getAccountDeletionBlocker', () => {
  it('returns null when there is no active rental and no unpaid order', () => {
    assert.equal(
      getAccountDeletionBlocker({ hasActiveRentalRequest: false, hasUnpaidOrder: false }),
      null,
    );
  });

  it('blocks on an active rental request', () => {
    assert.equal(
      getAccountDeletionBlocker({ hasActiveRentalRequest: true, hasUnpaidOrder: false }),
      'ACTIVE_RENTAL_REQUEST',
    );
  });

  it('blocks on an unpaid order when no rental is active', () => {
    assert.equal(
      getAccountDeletionBlocker({ hasActiveRentalRequest: false, hasUnpaidOrder: true }),
      'UNPAID_ORDER',
    );
  });

  it('reports the active rental before the unpaid order', () => {
    assert.equal(
      getAccountDeletionBlocker({ hasActiveRentalRequest: true, hasUnpaidOrder: true }),
      'ACTIVE_RENTAL_REQUEST',
    );
  });
});

describe('ACTIVE_RENTAL_REQUEST_STATUSES', () => {
  it('maps pending/approved/active to the Persian status labels stored in the DB', () => {
    assert.deepEqual([...ACTIVE_RENTAL_REQUEST_STATUSES], [
      'در انتظار تایید',
      'تایید شده',
      'در حال اجاره',
    ]);
    const statuses: readonly string[] = ACTIVE_RENTAL_REQUEST_STATUSES;
    assert.equal(statuses.includes('پایان‌یافته'), false);
    assert.equal(statuses.includes('لغو شده'), false);
  });
});
