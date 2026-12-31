import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  describeUserAgent,
  normalizeUserAgent,
  shouldAlertNewLogin,
} from '../src/lib/sessionRisk.ts';

const CHROME_WIN_120 =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.71 Safari/537.36';
const CHROME_WIN_131 =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.86 Safari/537.36';
const FIREFOX_WIN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1';

describe('normalizeUserAgent', () => {
  test('ignores version numbers so browser updates look like the same device', () => {
    assert.equal(normalizeUserAgent(CHROME_WIN_120), normalizeUserAgent(CHROME_WIN_131));
    assert.notEqual(normalizeUserAgent(CHROME_WIN_120), normalizeUserAgent(FIREFOX_WIN));
  });

  test('handles empty input', () => {
    assert.equal(normalizeUserAgent(null), '');
    assert.equal(normalizeUserAgent(undefined), '');
    assert.equal(normalizeUserAgent(''), '');
  });
});

describe('describeUserAgent', () => {
  test('labels common browsers and operating systems', () => {
    assert.equal(describeUserAgent(CHROME_WIN_120), 'Chrome روی Windows');
    assert.equal(describeUserAgent(FIREFOX_WIN), 'Firefox روی Windows');
    assert.equal(describeUserAgent(SAFARI_IPHONE), 'Safari روی iPhone');
  });

  test('falls back to a generic label for unknown or missing agents', () => {
    assert.equal(describeUserAgent(null), 'دستگاه ناشناس');
    assert.equal(describeUserAgent(''), 'دستگاه ناشناس');
    assert.equal(describeUserAgent('smoke-test'), 'دستگاه ناشناس');
  });
});

describe('shouldAlertNewLogin', () => {
  const known = [{ ipAddress: '85.1.2.3', userAgent: CHROME_WIN_120 }];

  test('no alert for the first-ever login (no history)', () => {
    assert.equal(shouldAlertNewLogin({ ipAddress: '1.2.3.4', userAgent: CHROME_WIN_120, known: [] }), false);
  });

  test('no alert for the same device behind a new VPN IP', () => {
    assert.equal(
      shouldAlertNewLogin({ ipAddress: '203.0.113.9', userAgent: CHROME_WIN_131, known }),
      false,
    );
  });

  test('alerts for a new browser/device even from the same IP', () => {
    assert.equal(
      shouldAlertNewLogin({ ipAddress: '85.1.2.3', userAgent: FIREFOX_WIN, known }),
      true,
    );
  });

  test('alerts for a new device from a new IP', () => {
    assert.equal(
      shouldAlertNewLogin({ ipAddress: '203.0.113.9', userAgent: SAFARI_IPHONE, known }),
      true,
    );
  });

  test('without a user agent it falls back to unseen-IP detection', () => {
    assert.equal(shouldAlertNewLogin({ ipAddress: '85.1.2.3', userAgent: null, known }), false);
    assert.equal(shouldAlertNewLogin({ ipAddress: '198.51.100.4', userAgent: '', known }), true);
    assert.equal(shouldAlertNewLogin({ ipAddress: null, userAgent: null, known }), false);
  });

  test('tolerates null fields in known sessions', () => {
    assert.equal(
      shouldAlertNewLogin({
        ipAddress: '1.1.1.1',
        userAgent: CHROME_WIN_120,
        known: [{ ipAddress: null, userAgent: null }],
      }),
      true,
    );
  });
});
