import { cookies, headers } from 'next/headers';
import { resolveSessionUserId } from '@shared/db/repository.ts';
import { SESSION_COOKIE_NAME } from '@shared/lib/session.ts';
import { buildAnonViewerKey } from '@shared/lib/listingStats.ts';

/**
 * Resolve the signed-in viewer's numeric user id from the session cookie
 * on the server (SSR public pages). Returns null for guests/blacklisted.
 */
export async function getServerViewerId(): Promise<number | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return resolveSessionUserId(token);
}

/** Anonymous viewer key (IP + UA hash) for guest view tracking on SSR pages. */
export async function getServerAnonViewerKey(): Promise<string> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  return buildAnonViewerKey(ip, h.get('user-agent') ?? '');
}
