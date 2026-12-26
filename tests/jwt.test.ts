import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

// Set a valid secret before importing the module under test.
process.env['JWT_SECRET'] = 'phase3-test-secret-0123456789abcdef';
const { assertJwtSecretConfigured, hashOtpCode, verifyOtpHash } = await import(
  '../src/lib/jwt.ts'
);

function withEnv(patch: Record<string, string | undefined>, fn: () => void) {
  const saved: Record<string, string | undefined> = {};
  for (const key of Object.keys(patch)) {
    saved[key] = process.env[key];
    if (patch[key] === undefined) delete process.env[key];
    else process.env[key] = patch[key];
  }
  try {
    fn();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe('OTP code hashing', () => {
  test('hash/verify round-trip', () => {
    const hash = hashOtpCode('09120000000', '123456');
    assert.match(hash, /^[0-9a-f]{64}$/);
    assert.equal(verifyOtpHash('09120000000', '123456', hash), true);
  });

  test('wrong code or wrong phone fails verification', () => {
    const hash = hashOtpCode('09120000000', '123456');
    assert.equal(verifyOtpHash('09120000000', '654321', hash), false);
    assert.equal(verifyOtpHash('09120000001', '123456', hash), false);
  });

  test('different codes produce different hashes', () => {
    assert.notEqual(
      hashOtpCode('09120000000', '123456'),
      hashOtpCode('09120000000', '123457')
    );
  });
});

describe('production fail-fast on missing/short JWT_SECRET', () => {
  test('production without secret: assert and hashing throw', () => {
    withEnv({ NODE_ENV: 'production', JWT_SECRET: undefined }, () => {
      assert.throws(() => assertJwtSecretConfigured(), /JWT_SECRET/);
      assert.throws(() => hashOtpCode('09120000000', '123456'), /JWT_SECRET/);
    });
  });

  test('production with short secret: assert throws', () => {
    withEnv({ NODE_ENV: 'production', JWT_SECRET: 'short' }, () => {
      assert.throws(() => assertJwtSecretConfigured(), /JWT_SECRET/);
    });
  });

  test('production with a strong secret: no throw', () => {
    withEnv({ NODE_ENV: 'production', JWT_SECRET: '0123456789abcdef0123456789abcdef' }, () => {
      assert.doesNotThrow(() => assertJwtSecretConfigured());
    });
  });

  test('development without secret: assert does not throw (ephemeral fallback)', () => {
    withEnv({ NODE_ENV: 'development', JWT_SECRET: undefined }, () => {
      assert.doesNotThrow(() => assertJwtSecretConfigured());
    });
  });
});
