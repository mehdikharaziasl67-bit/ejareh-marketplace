'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { fetchExistingCookieSession } from '@shared/lib/api.ts';

/**
 * Bridge between the public SSR pages and the logged-in app shell.
 * Guests and crawlers keep the server-rendered page (`fallback`); users with
 * an active phone-login session (HttpOnly OTP cookie) see the full shell.
 */
export function ShellGate({
  children,
  fallback,
  serverShell = false,
}: {
  children: ReactNode;
  fallback: ReactNode;
  /** True when the server page detected the ejareh_session cookie. */
  serverShell?: boolean;
}) {
  const [shellMode, setShellMode] = useState(serverShell);

  useEffect(() => {
    let cancelled = false;
    if (document.cookie.includes('ejareh_session=')) {
      setShellMode(true);
    }
    void fetchExistingCookieSession().then((user) => {
      if (!cancelled && user) setShellMode(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return shellMode ? <>{children}</> : <>{fallback}</>;
}
