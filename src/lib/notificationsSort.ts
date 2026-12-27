/**
 * Display order for the notifications panel:
 *   1) Unread notifications first, read ones below them.
 *   2) Within each group, newest first (by createdAt when available,
 *      otherwise by the numeric suffix of locally-created ids).
 * The server applies the same ordering in getUserNotifications; applying it
 * again on the client makes a just-read notification drop below the unread
 * group immediately, without waiting for a refetch.
 */
export interface SortableNotification {
  id: string;
  read: boolean;
  createdAt?: string;
}

function notificationTime(item: SortableNotification): number {
  if (item.createdAt) {
    const parsed = Date.parse(item.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const match = /(\d+)$/.exec(item.id);
  return match ? Number(match[1]) : 0;
}

export function sortNotificationsForDisplay<T extends SortableNotification>(
  items: readonly T[],
): T[] {
  return [...items].sort((a, b) => {
    if (a.read !== b.read) return a.read ? 1 : -1;
    const byTime = notificationTime(b) - notificationTime(a);
    if (byTime !== 0) return byTime;
    return String(b.id).localeCompare(String(a.id));
  });
}
