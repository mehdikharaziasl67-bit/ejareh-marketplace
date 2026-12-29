/**
 * New-login risk signals (pure helpers, no I/O).
 *
 * Users commonly reach the site through shared VPN exit IPs, so a new IP
 * alone is a weak signal and must not trigger alerts (alert fatigue) or
 * blocks. The stable device signal is the (version-normalized) user agent:
 * the same browser on the same device keeps matching even behind a VPN,
 * while a genuinely new device/browser does not.
 */

export interface KnownSessionFingerprint {
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Collapse browser/OS version numbers so routine updates don't look like new devices. */
export function normalizeUserAgent(userAgent: string | null | undefined): string {
  if (!userAgent) return '';
  return userAgent
    .toLowerCase()
    .replace(/\d+(?:[._/-]\d+)*/g, '#')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Short human-readable device label for session lists and security alerts. */
export function describeUserAgent(userAgent: string | null | undefined): string {
  const ua = userAgent ?? '';
  if (!ua.trim()) return 'دستگاه ناشناس';

  const os = /windows/i.test(ua)
    ? 'Windows'
    : /ipad/i.test(ua)
      ? 'iPad'
      : /iphone|ipod/i.test(ua)
        ? 'iPhone'
        : /android/i.test(ua)
          ? 'Android'
          : /macintosh|mac os/i.test(ua)
            ? 'macOS'
            : /linux/i.test(ua)
              ? 'Linux'
              : '';

  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /chrome|crios/i.test(ua)
      ? 'Chrome'
      : /firefox|fxios/i.test(ua)
        ? 'Firefox'
        : /opera|opr\//i.test(ua)
          ? 'Opera'
          : /safari/i.test(ua)
            ? 'Safari'
            : '';

  const parts = [browser, os].filter(Boolean);
  return parts.length > 0 ? parts.join(' روی ') : 'دستگاه ناشناس';
}

/**
 * Decide whether a fresh login looks like a new device worth alerting about.
 * - No history at all → first login, nothing to compare (no alert).
 * - Same normalized user agent → same device/browser (IP may differ via VPN) → no alert.
 * - New user agent → alert (even from the same/shared IP).
 * - Missing user agent → fall back to the IP: alert only for an unseen IP.
 */
export function shouldAlertNewLogin(input: {
  ipAddress?: string | null;
  userAgent?: string | null;
  known: KnownSessionFingerprint[];
}): boolean {
  const known = input.known ?? [];
  if (known.length === 0) return false;

  const uaNorm = normalizeUserAgent(input.userAgent);
  if (uaNorm) {
    return !known.some((k) => normalizeUserAgent(k.userAgent) === uaNorm);
  }

  const ip = (input.ipAddress ?? '').trim();
  if (!ip) return false;
  return !known.some((k) => (k.ipAddress ?? '').trim() === ip);
}
