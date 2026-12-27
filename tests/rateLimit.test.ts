import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildRateLimitKey } from '../src/server/rateLimit.ts';

describe('buildRateLimitKey', () => {
  it('keys IP buckets by limiter name and address', () => {
    assert.equal(buildRateLimitKey('otp-request', '203.0.113.7'), 'otp-request:203.0.113.7');
  });

  it('keys per-phone buckets by the provided suffix', () => {
    assert.equal(
      buildRateLimitKey('otp-request-phone', 'phone:09123456789'),
      'otp-request-phone:phone:09123456789',
    );
  });
});
