import { IRAN_CITIES, haversineKm } from '../constants/iranCities.ts';

/** Label of the "all cities" option; an empty city selection means the same thing. */
export const ALL_CITIES_LABEL = 'همه شهرها';

/** Listings in neighbouring cities within this straight-line distance are shown too. */
export const NEARBY_CITY_RADIUS_KM = 100;

const KNOWN_CITIES = new Set(IRAN_CITIES.map((c) => c.name));
const CITY_ORDER = new Map(IRAN_CITIES.map((c, i) => [c.name, i]));

/**
 * Splits a city value ("مشهد,دهدشت") into names. "همه شهرها" or an empty value
 * yields []. Used by the marketplace API, so unknown names are kept as-is.
 */
export function splitCityList(value?: string | null): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== ALL_CITIES_LABEL);
}

/** Known Iranian city names only, in canonical order, without duplicates. */
export function parseCityList(value?: string | null): string[] {
  const unique = new Set(splitCityList(value).filter((c) => KNOWN_CITIES.has(c)));
  return [...unique].sort((a, b) => (CITY_ORDER.get(a) ?? 0) - (CITY_ORDER.get(b) ?? 0));
}

/** Short label for a city selection: "همه شهرها", the city name, or "N شهر". */
export function cityButtonLabel(cities: string[]): string {
  if (cities.length === 0) return ALL_CITIES_LABEL;
  if (cities.length === 1) return cities[0];
  return `${cities.length} شهر`;
}

/** Serialises a selection for URLs/API/DB: names joined by ",", or the "all" label when empty. */
export function formatCityList(cities: string[]): string {
  return cities.length ? cities.join(',') : ALL_CITIES_LABEL;
}

/**
 * Default selection for a signed-in user:
 * 1) the selection they last saved (an "all cities" choice is respected),
 * 2) otherwise their profile city (first login),
 * 3) otherwise all cities ([]).
 */
export function resolveDefaultSearchCities(user: {
  lastSearchCity?: string | null;
  city?: string | null;
}): string[] {
  if (user.lastSearchCity === ALL_CITIES_LABEL) return [];
  const parsed = parseCityList(user.lastSearchCity);
  if (parsed.length) return parsed;
  if (user.city && KNOWN_CITIES.has(user.city)) return [user.city];
  return [];
}

/** The selected city plus every known city within `radiusKm` of it (straight-line). */
export function getCityNamesWithin(city: string, radiusKm = NEARBY_CITY_RADIUS_KM): string[] {
  const origin = IRAN_CITIES.find((c) => c.name === city);
  if (!origin) return [city];
  return IRAN_CITIES.filter(
    (c) => c.name === city || haversineKm(origin.lat, origin.lng, c.lat, c.lng) <= radiusKm
  ).map((c) => c.name);
}
