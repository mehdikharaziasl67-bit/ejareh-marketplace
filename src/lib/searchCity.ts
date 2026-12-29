import { IRAN_CITIES, haversineKm } from '../constants/iranCities.ts';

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

/** Listings in neighbouring cities within this straight-line distance are shown too. */
export const NEARBY_CITY_RADIUS_KM = 100;

/** The selected city plus every known city within `radiusKm` of it (straight-line). */
export function getCityNamesWithin(city: string, radiusKm = NEARBY_CITY_RADIUS_KM): string[] {
  const origin = IRAN_CITIES.find((c) => c.name === city);
  if (!origin) return [city];
  return IRAN_CITIES.filter(
    (c) =>
      c.name === city || haversineKm(origin.lat, origin.lng, c.lat, c.lng) <= radiusKm
  ).map((c) => c.name);
}
