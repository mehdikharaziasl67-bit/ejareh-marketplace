'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@shared/lib/firebase.ts';
import { fetchExistingCookieSession } from '@shared/lib/api.ts';

/**
 * Phase 3 bridge between the Phase 1 public SSR pages and the logged-in
 * app shell. Guests and crawlers keep the server-rendered page
 * (`fallback`); users with an active session — the HttpOnly OTP cookie,
 * a Firebase session, or a stored bearer session — see the full app
 * shell instead. Phase 5 replaces this gate with a unified (shell)
 * layout plus server-initialised data.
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
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!cancelled && user) setShellMode(true);
    });
    void fetchExistingCookieSession().then((user) => {
      if (!cancelled && user) setShellMode(true);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return shellMode ? <>{children}</> : <>{fallback}</>;
}
