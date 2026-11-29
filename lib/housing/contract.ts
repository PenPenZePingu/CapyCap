import { fold, splitOptions } from "./suggestions";

export const roomOptions = { studio: "Studio", "1": "1 pièce", "2": "2 pièces", "3": "3 pièces", "4+": "4+ pièces" } as const;

export const choices = {
  type: ["Studio", "T1", "T2", "Appartement", "Colocation", "Chambre chez l’habitant", "Résidence étudiante"],
  furnished: ["Meublé", "Non meublé"],
  charges: ["Charges comprises", "Hors charges"],
  anchor: ["Ma position actuelle", "Mon université ou une adresse"],
  exactRooms: ["studio", "1", "2", "3", "4+"],
  available: ["true"],
  verifiedAccess: ["true"],
} as const;

export const fields = {
  country: "Pays", city: "Ville", district: "Arrondissement", neighborhood: "Quartier",
  area: "Zone géographique", anchor: "Point de référence", reference: "Campus ou adresse",
  radius: "Rayon maximal (km)", budget: "Loyer mensuel maximal (€)", charges: "Base du loyer",
  deposit: "Dépôt maximal (€)", type: "Type de bien", furnished: "Mobilier", surface: "Surface minimale (m²)",
  rooms: "Nombre minimal de pièces", exactRooms: "Nombre exact de pièces",
  available: "Disponibilité confirmée", verifiedAccess: "Accessibilité documentée", equipment: "Équipements souhaités", accessibility: "Accessibilité",
  moveIn: "Date d’emménagement", duration: "Durée (mois)", commute: "Trajet maximal (min)",
  preferred: "Critères flexibles",
} as const;

export type Field = keyof typeof fields;
export type Criteria = Partial<Record<Field, string>>;
const numeric: Partial<Record<Field, number>> = {
  radius: 500, budget: 100000, deposit: 100000, surface: 10000, rooms: 100, duration: 120, commute: 240,
};
export const optionalFields = ["district", "neighborhood", "area", "radius", "budget", "deposit", "type",
  "furnished", "surface", "rooms", "equipment", "accessibility", "moveIn", "duration", "commute"] as const;

export function readCriteria(input: unknown): Criteria | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const criteria: Criteria = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(fields, key) || typeof value !== "string" || value.length > (key === "equipment" || key === "accessibility" ? 300 : 160) || /[\u0000-\u001f]/.test(value)) return null;
    const field = key as Field;
    const normalized = value.trim();
    if (!normalized) continue;
    if (Object.hasOwn(choices, field) && !(choices[field as keyof typeof choices] as readonly string[]).includes(normalized)) return null;
    const max = numeric[field];
    if (max && (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) > max || (field !== "deposit" && Number(normalized) <= 0))) return null;
    if (["rooms", "duration", "commute"].includes(field) && !/^\d+$/.test(normalized)) return null;
    if (field === "moveIn") {
      const date = normalized.length === 7 ? normalized + "-01" : normalized;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date) return null;
    }
    if (field === "preferred" && !normalized.split(",").every((item) => (optionalFields as readonly string[]).includes(item))) return null;
    criteria[field] = normalized;
  }
  return criteria;
}

export type Coordinates = { lat: number; lon: number };
export type ListingPhoto = { url: string; width?: number; height?: number; };
export type Listing = {
  id?: string;
  url: string; title: string; source: string; retrieved: string; location: string;
  price?: number; charges?: string; surface?: number; type?: string; furnished?: string;
  city?: string; country?: string;
  coordinates?: Coordinates;
  deposit?: number;
  rooms?: number;
  bedrooms?: number;
  district?: string;
  neighborhood?: string;
  address?: string;
  equipment?: string[];
  accessibility?: string[];
  available?: boolean;
  leadKind?: "directory" | "unverified";
  // Only providers with display rights may supply a photo of this listing.
  photo?: ListingPhoto;
  photos?: ListingPhoto[];
};
export type Lead = {
  url: string; title: string; source: string;
  kind: "directory" | "unverified"; location?: string;
};
export type HousingWatchResult = Listing | Lead;
export type SearchResults = { listings: Listing[]; leads: Lead[] };
export type Intent = { action: "search" | "filter" | "explain" | "save" | "locate" | "help"; patch: Criteria; positions: number[] };

export function readIntent(value: unknown): Intent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { action, patch, positions, ...extra } = value as Record<string, unknown>;
  if (Object.keys(extra).length || (action !== "search" && action !== "filter" && action !== "explain" && action !== "save" && action !== "locate" && action !== "help")) return null;
  const criteria = readCriteria(patch);
  if (!criteria || !Array.isArray(positions) || positions.length > 15 ||
    !positions.every((index) => Number.isInteger(index) && index >= 1 && index <= 15)) return null;
  // Preserve explicit resets in the patch.
  return { action, patch: patch as Criteria, positions: [...new Set(positions)] };
}

export function placeKey(text: string) {
  return fold(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function normalize(text: string) {
  return fold(text).trim();
}

export function matchListing(listing: Listing, criteria: Criteria, anchor?: Coordinates) {
  const point = listing.coordinates;
  const radians = Math.PI / 180;
  const haversine = anchor && point ? Math.sin((point.lat - anchor.lat) * radians / 2) ** 2 +
    Math.cos(anchor.lat * radians) * Math.cos(point.lat * radians) * Math.sin((point.lon - anchor.lon) * radians / 2) ** 2 : undefined;
  const distance = haversine === undefined ? undefined : 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, haversine)));
  const margin = criteria.anchor === choices.anchor[0] ? 1 : 0;
  const flexible = new Set(criteria.preferred?.split(",") ?? []);
  const checks: { field: Field; result: "yes" | "no" | "unknown"; flexible: boolean }[] = [];
  function check(field: Field, result: boolean | undefined) {
    if (!criteria[field]) return;
    checks.push({ field, result: result === undefined ? "unknown" : result ? "yes" : "no", flexible: flexible.has(field) });
  }
  const location = normalize(listing.location);
  const tokens = (text: string) => " " + normalize(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const contains = (part: string) => tokens(location).includes(tokens(part));
  check("city", criteria.city && listing.city ? placeKey(listing.city) === placeKey(criteria.city) :
    criteria.city && contains(criteria.city) ? true : undefined);
  const district = criteria.district?.match(/\d{1,2}/)?.[0];
  const knownDistrict = listing.district?.match(/\d{1,2}/)?.[0] ??
    (/paris/.test(location) ? /\b750(0[1-9]|1[0-9]|20)\b/.exec(location)?.[1] : undefined);
  check("district", knownDistrict && district ? Number(knownDistrict) === Number(district) :
    criteria.district && (contains(criteria.district) || (listing.district &&
      normalize(listing.district) === normalize(criteria.district))) ? true : undefined);
  check("country", listing.country && criteria.country ? normalize(listing.country) === normalize(criteria.country) : undefined);
  check("neighborhood", criteria.neighborhood && listing.neighborhood ?
    normalize(listing.neighborhood) === normalize(criteria.neighborhood) :
    criteria.neighborhood && contains(criteria.neighborhood) ? true : undefined);
  check("area", criteria.area && contains(criteria.area) ? true : undefined);
  check("type", listing.type ? listing.type === criteria.type || (criteria.type === "Appartement" && ["Studio", "T1", "T2"].includes(listing.type)) : undefined);
  check("furnished", listing.furnished ? listing.furnished === criteria.furnished : undefined);
  check("charges", listing.charges ? listing.charges === criteria.charges : undefined);
  check("budget", listing.price !== undefined && (!criteria.charges || listing.charges === criteria.charges) ? listing.price <= Number(criteria.budget) : undefined);
  check("surface", listing.surface !== undefined ? listing.surface >= Number(criteria.surface) : undefined);
  const radius = Number(criteria.radius);
  check("radius", distance === undefined || (margin && Math.abs(distance - radius) <= margin) ? undefined : distance <= radius);
  check("deposit", listing.deposit === undefined ? undefined : listing.deposit <= Number(criteria.deposit));
  check("rooms", listing.rooms === undefined ? undefined : listing.rooms >= Number(criteria.rooms));
  check("exactRooms", criteria.exactRooms === "studio" ? (listing.type ? listing.type === "Studio" : undefined) :
    listing.rooms === undefined ? undefined : criteria.exactRooms === "4+" ? listing.rooms >= 4 : listing.rooms === Number(criteria.exactRooms));
  check("available", listing.available);
  check("verifiedAccess", listing.accessibility?.length ? true : undefined);
  for (const field of ["equipment", "accessibility"] as const) {
    check(field, splitOptions(criteria[field]).every((item) => listing[field]?.some((option) =>
      normalize(option) === normalize(item))) ? true : undefined);
  }
  for (const field of ["moveIn", "duration", "commute"] as const) check(field, undefined);
  const rejected = checks.some((item) => !item.flexible && item.result === "no");
  const unknown = checks.some((item) => item.result === "unknown");
  const mandatoryMatched = checks.filter((item) => !item.flexible && item.result === "yes").length;
  const preferredMatched = checks.filter((item) => item.flexible && item.result === "yes").length;
  const score = mandatoryMatched * (optionalFields.length + 1) + preferredMatched;
  return { checks, rejected, unknown, score };
}

export const localFields = ["exactRooms", "budget", "surface", "furnished", "district", "neighborhood",
  "equipment", "accessibility", "available", "verifiedAccess"] as const;

export function refineListings(listings: Listing[], criteria: Criteria, local: Criteria, anchor?: Coordinates) {
  // An unapplied or unparseable numeric input doesn't suppress the results.
  const strict = Object.fromEntries(localFields.filter((field) => local[field] && readCriteria({ [field]: local[field] }))
    .map((field) => [field, local[field]])) as Criteria;
  const effective = { ...criteria, ...strict };
  if (strict.district && local.neighborhood === "" && strict.district !== criteria.district) delete effective.neighborhood;
  if (strict.budget && criteria.charges) strict.charges = criteria.charges;
  return listings.flatMap((item) => {
    const strictMatch = matchListing(item, strict, anchor);
    if (strictMatch.checks.some(({ result }) => result !== "yes")) return [];
    const match = matchListing(item, effective, anchor);
    return match.rejected ? [] : [{ item, match }];
  });
}
