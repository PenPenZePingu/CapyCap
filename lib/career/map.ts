import type { Opportunity } from "./contract";
import { normalizeText } from "./dates";

type PlaceRow = readonly [string, number, number, readonly string[]];
type City = { country: string; x: number; y: number };
export type MapGroup = { key: string; city: string; x: number; y: number; offers: Opportunity[] };

const names = ["fr", "en"].map((locale) => new Intl.DisplayNames(locale, { type: "region" }));
const cityKey = (name: string) => normalizeText(name).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const countryKey = (name: string) => cityKey(name)
  .replace(/^(?:uk|royaume uni de .+)$/, "royaume uni")
  .replace(/^(?:usa|etats unis d amerique)$/, "etats unis");

export function mapGroups(offers: Opportunity[], records: readonly PlaceRow[]) {
  const cities = new Map<string, City[]>();
  for (const [country, lon, lat, aliases] of records) {
    for (const alias of new Set(aliases.map(cityKey))) {
      const list = cities.get(alias) ?? [];
      list.push({ country, x: lon + 180, y: 90 - lat });
      cities.set(alias, list);
    }
  }
  const countryCodes = new Map<string, string>();
  for (const code of new Set(records.map(([country]) => country))) {
    for (const label of [code, ...names.map((name) => name.of(code) ?? "")]) {
      if (label) countryCodes.set(countryKey(label), code);
    }
  }
  const groups = new Map<string, MapGroup>();
  const unlocated: Opportunity[] = [];
  for (const offer of offers) {
    const [publishedCity, ...labels] = (offer.location ?? "").split(/[,;|()]|\s+[–—-]\s+/u).map((part) => part.trim()).filter(Boolean);
    const city = offer.city || publishedCity;
    const country = offer.country ? countryCodes.get(countryKey(offer.country)) :
      labels.map((label) => countryCodes.get(countryKey(label))).find(Boolean);
    const candidates = city ? (cities.get(cityKey(city)) ?? []).filter((place) => (country || offer.country) ? place.country === country : true) : [];
    const exact = candidates.length === 1 ? candidates[0] : undefined;
    const point = offer.coordinates;
    const location = point && Number.isFinite(point.lon) && Number.isFinite(point.lat) &&
      Math.abs(point.lon) <= 180 && Math.abs(point.lat) <= 90 ? { x: point.lon + 180, y: 90 - point.lat } : exact;
    if (!city || !location) { unlocated.push(offer); continue; }
    const key = cityKey(city) + ":" + location.x.toFixed(2) + ":" + location.y.toFixed(2);
    const group = groups.get(key) ?? { ...location, key, city, offers: [] };
    group.offers.push(offer);
    groups.set(key, group);
  }
  return { groups: [...groups.values()], unlocated };
}
