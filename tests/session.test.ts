import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BlacklistedUserError,
  assertNotBlacklisted,
  getBlacklistRejectionMessage,
} from '../src/lib/session.ts';

describe('getBlacklistRejectionMessage', () => {
  it('returns null for a normal user', () => {
    assert.equal(getBlacklistRejectionMessage({ isBlacklisted: false }), null);
    assert.equal(getBlacklistRejectionMessage(null), null);
    assert.equal(getBlacklistRejectionMessage(undefined), null);
  });

  it('returns the generic message when no reason is stored', () => {
    const message = getBlacklistRejectionMessage({ isBlacklisted: true, blacklistReason: '  ' });
    assert.match(message ?? '', /غیرفعال شده است/);
    assert.doesNotMatch(message ?? '', /\(.*\)/);
  });

  it('includes the trimmed blacklist reason when present', () => {
    const message = getBlacklistRejectionMessage({
      isBlacklisted: true,
      blacklistReason: '  تخلف مکرر  ',
    });
    assert.match(message ?? '', /\(تخلف مکرر\)/);
  });
});

describe('assertNotBlacklisted', () => {
  it('does not throw for a normal user', () => {
    assert.doesNotThrow(() => assertNotBlacklisted({ isBlacklisted: false }));
    assert.doesNotThrow(() => assertNotBlacklisted(null));
  });

  it('throws BlacklistedUserError carrying the rejection message', () => {
    assert.throws(
      () => assertNotBlacklisted({ isBlacklisted: true, blacklistReason: 'مسدودی آزمایشی' }),
      (error: unknown) =>
        error instanceof BlacklistedUserError &&
        error.rejectionMessage.includes('مسدودی آزمایشی'),
    );
  });
});
