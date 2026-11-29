import { isRecord } from "../cappy-chat/contract";
import { placeKey, type Criteria, type Lead, type Listing } from "./contract";

export const sources = {
  "immojeune.com": "Immojeune", "pap.fr": "PAP", "studapart.com": "Studapart",
  "lokaviz.fr": "Lokaviz", "lacartedescolocs.fr": "La Carte des Colocs",
  "monlogementetudiant.gouv.fr": "Mon Logement Étudiant", "trouverunlogement.lescrous.fr": "Les Crous",
  "lesbellesannees.com": "Les Belles Années", "adele.org": "Adele", "nexity-studea.com": "Nexity Studéa",
} as const;

type Domain = keyof typeof sources;
export type Place = { city: string; country?: string; district?: string; neighborhood?: string };
export type Candidate = Lead & {
  domain: Domain; detailId?: string; place?: Place;
};

export function safeWebUrl(value: string): URL | undefined {
  if (value.length > 2048) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.port && !url.username && !url.password) {
      url.hash = "";
      return url;
    }
  } catch { /* Ignore malformed upstream URLs. */ }
}

export function parsePlace(value: string, country?: string): Place | undefined {
  const label = value.trim();
  const match = /^(?:\d{5}\s+)?([\p{L}][\p{L} '\u2019.\-]{0,69}?)(?:[-\s]+(\d{1,2})(?:er|e|eme|ème|ᵉ)?)?(?:\s*\((\d{5}|\d{2,3})\))?$/iu.exec(label);
  if (!match) return;
  const city = match[1].trim();
  if (!city || /^(france|ile de france|en france|toute la france)$/i.test(placeKey(city))) return;
  const districtPrefix: Record<string, string> = { paris: "750", lyon: "690", marseille: "130" };
  const limits: Record<string, number> = { paris: 20, lyon: 9, marseille: 16 };
  const key = placeKey(city);
  const postcode = match[3]?.length === 5 ? match[3] : label.match(/^\d{5}/)?.[0];
  const number = Number(match[2] ?? (postcode?.startsWith(districtPrefix[key]) ? postcode.slice(-2) : undefined));
  return { city, country: postcode || match[3] ? "France" : country,
    district: number >= 1 && number <= limits[key] ? String(number) : undefined };
}

function cityFromSlug(slug: string, country?: string) {
  const label = slug.replace(/-/g, " ").replace(/\b([a-z])/g, (initial) => initial.toUpperCase());
  return parsePlace(label, country);
}

export function immojeuneReference(url: URL) {
  if (!["immojeune.com", "www.immojeune.com"].includes(url.hostname)) return;
  return /^\/(?:location-etudiant|location|location-studio|appartement-etudiant|colocation)\/[a-z0-9-]+\/[a-z0-9-]+_(\d+)\.html$/i.exec(url.pathname)?.[1];
}

export function listingForLead(lead: Lead): Listing {
  const url = safeWebUrl(lead.url);
  const reference = url && immojeuneReference(url);
  return { url: lead.url, title: lead.title, source: lead.source, id: reference ? "immojeune:" + reference : undefined, retrieved: new Date().toISOString(),
    location: lead.location ?? "Localisation non confirmée", leadKind: lead.kind };
}

function urlPlace(domain: Domain, url: URL) {
  const path = url.pathname;
  const immojeune = domain === "immojeune.com" ?
    /^\/(?:location-etudiant|location|logement-etudiant|location-studio|appartement-etudiant|colocation|residence-etudiante)\/([a-z0-9-]+)-(\d{2,3}|[a-z]{2})(?:\.html$|\/)/i.exec(path) : null;
  if (immojeune) {
    const region = immojeune[2].toUpperCase();
    const country = /^\d/.test(region) ? "France" : new Intl.DisplayNames("fr", { type: "region" }).of(region);
    return cityFromSlug(immojeune[1], country);
  }
  const slug =
    domain === "studapart.com" ? /^\/fr\/(?:logement-etudiant|residence-etudiante|location-appartement|location-studio|location-chambre|colocation)-([a-z0-9-]+)\/?$/i.exec(path)?.[1] :
    domain === "lokaviz.fr" ? /^\/rechercher-un-logement\/([a-z0-9-]+)-\d{2,3}\/?$/i.exec(path)?.[1] :
    domain === "lacartedescolocs.fr" ? /^\/(?:colocations|sous-locations)\/fr\/[^/]+\/([a-z0-9-]+)(?:\/|$)/i.exec(path)?.[1] :
    domain === "pap.fr" ? /^\/annonce\/locations?-(?:(?:appartement|studio|maison|chambre)-)?([a-z0-9-]+)-g\d+\/?$/i.exec(path)?.[1] :
    undefined;
  if (slug && !/^(?:en-)?(?:france|ile-de-france)(?:-|$)|(?:-en-france|-charges|-pas-cher)$/i.test(slug)) {
    return cityFromSlug(slug, domain === "studapart.com" ? undefined : "France");
  }
}

function directoryTitlePlace(title: string) {
  const postal = /^(?:Logements? étudiants?|Locations?(?: étudiantes?| appartements?| studios?| chambres?)?|Appartements? étudiants?)\s+(?:à\s+)?([^:|]+?\(\d{2,5}\))/iu.exec(title)?.[1];
  if (postal) return parsePlace(postal);
  const place = /^(?:Logements? étudiants?|Locations?(?: étudiantes?| appartements?| studios?| chambres?)?|Appartements? étudiants?|Colocations?)\s+à\s+([^:|]+?)(?:\s+[-–|:]|$)/iu.exec(title)?.[1];
  return place ? parsePlace(place) : undefined;
}

export function readCandidate(value: unknown): Candidate | undefined {
  if (!isRecord(value) || typeof value.url !== "string" || typeof value.title !== "string") return;
  const url = safeWebUrl(value.url);
  if (!url) return;
  const domain = url.hostname.replace(/^www\./, "") as Domain;
  if (!Object.hasOwn(sources, domain)) return;
  if (/^\/(?:actualites|blog|guide)(?:\/|$)/i.test(url.pathname)) return;
  const title = value.title.trim().replace(/\s+/g, " ").slice(0, 180);
  if (!title) return;
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_|gclid$|fbclid$)/.test(key)) url.searchParams.delete(key);
  }
  const detailId = immojeuneReference(url);
  if (detailId) url.search = "";
  const place = urlPlace(domain, url) ?? (!detailId ? directoryTitlePlace(title) : undefined);
  const unverified = detailId || domain === "pap.fr" && /^\/annonces\//.test(url.pathname) ||
    domain === "studapart.com" && /\/property\//.test(url.pathname);
  return { url: url.href, title, source: sources[domain], domain, detailId, place,
    kind: unverified ? "unverified" : "directory" };
}

export function outsideArea(place: Place | undefined, criteria: Criteria) {
  const flexible = new Set(criteria.preferred?.split(",") ?? []);
  if (!place) return false;
  const district = criteria.district?.match(/\d{1,2}/)?.[0];
  return Boolean(
    criteria.city && placeKey(place.city) !== placeKey(criteria.city) ||
    place.country && criteria.country && placeKey(place.country) !== placeKey(criteria.country) ||
    place.district && district && !flexible.has("district") && Number(place.district) !== Number(district) ||
    place.neighborhood && criteria.neighborhood && !flexible.has("neighborhood") &&
      placeKey(place.neighborhood) !== placeKey(criteria.neighborhood));
}

export function placeLabel(place: Place) {
  return [place.city, place.district && (place.district === "1" ? "1er" : place.district + "e") + " arrondissement", place.neighborhood]
    .filter(Boolean).join(" · ");
}

export function housingLeads(candidates: Candidate[], criteria: Criteria) {
  const seen = new Set<string>();
  const leads: Lead[] = [];
  const ordered = [...candidates].sort((a, b) =>
    Number(Boolean(b.place)) - Number(Boolean(a.place)) ||
    Number(b.kind === "unverified") - Number(a.kind === "unverified"));
  for (const candidate of ordered) {
    const { source, title, url, kind, place } = candidate;
    if (outsideArea(place, criteria)) continue;
    // Several category URLs from the same platform add little when they cover the same area.
    const key = kind === "directory" ? [source, place ? placeKey(place.city) : "", criteria.district && place?.district].join(":") : url;
    if (seen.has(key)) continue;
    seen.add(key);
    leads.push({ source, title, url, kind, location: place && placeLabel(place) });
    if (leads.length === 12) break;
  }
  return leads;
}

export function immojeuneDirectoryLinks(directory: Candidate, document: string, criteria: Criteria) {
  const found = new Map<string, Candidate>();
  for (const link of document.slice(0, 95_000).matchAll(/(?<!!)\[([^\]\n]{1,180})\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g)) {
    let url: URL;
    try { url = new URL(link[2], directory.url); }
    catch { continue; }
    const candidate = readCandidate({ url: url.href, title: link[1] });
    if (!candidate?.detailId || !candidate.place || outsideArea(candidate.place, criteria)) continue;
    if (!found.has(candidate.detailId)) found.set(candidate.detailId, candidate);
    if (found.size >= 12) break;
  }
  return [...found.values()];
}
