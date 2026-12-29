import { IRAN_CITIES } from '../constants/iranCities.ts';

/** Label of the "all cities" option in the search/home city selector. */
export const ALL_CITIES_LABEL = 'همه شهرها';

const KNOWN_CITIES = new Set(IRAN_CITIES.map((c) => c.name));

export function isSelectableSearchCity(city: string | null | undefined): city is string {
  return Boolean(city) && (city === ALL_CITIES_LABEL || KNOWN_CITIES.has(city as string));
}

/**
 * Default city for the home/search selector when a user signs in:
 * 1) the city they last chose in search (including "all cities"),
 * 2) otherwise the city from their profile (first login),
 * 3) otherwise all cities.
 */
export function resolveDefaultSearchCity(user: {
  lastSearchCity?: string | null;
  city?: string | null;
}): string {
  if (isSelectableSearchCity(user.lastSearchCity)) return user.lastSearchCity;
  if (user.city && KNOWN_CITIES.has(user.city)) return user.city;
  return ALL_CITIES_LABEL;
}
