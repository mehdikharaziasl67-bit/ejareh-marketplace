import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sortNotificationsForDisplay } from '../src/lib/notificationsSort.ts';

const at = (iso: string) => iso;

describe('sortNotificationsForDisplay', () => {
  it('puts unread first (newest on top) and read below (newest first)', () => {
    const items = [
      { id: '1', read: true, createdAt: at('2026-01-03T00:00:00Z') },
      { id: '2', read: false, createdAt: at('2026-01-01T00:00:00Z') },
      { id: '3', read: false, createdAt: at('2026-01-05T00:00:00Z') },
      { id: '4', read: true, createdAt: at('2026-01-04T00:00:00Z') },
    ];
    assert.deepEqual(
      sortNotificationsForDisplay(items).map((n) => n.id),
      ['3', '2', '4', '1'],
    );
  });

  it('a notification that just became read drops below the unread group', () => {
    const items = [
      { id: '3', read: false, createdAt: at('2026-01-05T00:00:00Z') },
      { id: '2', read: false, createdAt: at('2026-01-01T00:00:00Z') },
    ];
    const afterRead = items.map((n) => (n.id === '3' ? { ...n, read: true } : n));
    assert.deepEqual(
      sortNotificationsForDisplay(afterRead).map((n) => n.id),
      ['2', '3'],
    );
  });

  it('falls back to the numeric id suffix when createdAt is missing (local items)', () => {
    const items = [
      { id: 'nt-1000', read: false },
      { id: 'nt-3000', read: false },
      { id: 'nt-2000', read: true },
    ];
    assert.deepEqual(
      sortNotificationsForDisplay(items).map((n) => n.id),
      ['nt-3000', 'nt-1000', 'nt-2000'],
    );
  });

  it('does not mutate the input array', () => {
    const items = [
      { id: '1', read: true, createdAt: at('2026-01-01T00:00:00Z') },
      { id: '2', read: false, createdAt: at('2026-01-02T00:00:00Z') },
    ];
    const sorted = sortNotificationsForDisplay(items);
    assert.notEqual(sorted, items);
    assert.deepEqual(items.map((n) => n.id), ['1', '2']);
  });
});
