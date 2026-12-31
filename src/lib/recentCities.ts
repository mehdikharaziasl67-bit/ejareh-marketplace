const STORAGE_KEY = 'ejareh.recentSearchCities';
const MAX_RECENT = 6;

/** City names the user applied recently on this device (newest first). */
export function readRecentCities(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string') : [];
  } catch {
    return [];
  }
}

export function pushRecentCities(cities: string[]): void {
  if (cities.length === 0) return;
  try {
    const merged = [...cities, ...readRecentCities().filter((c) => !cities.includes(c))];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged.slice(0, MAX_RECENT)));
  } catch {
    // Storage unavailable (private mode): the recent list is optional.
  }
}
