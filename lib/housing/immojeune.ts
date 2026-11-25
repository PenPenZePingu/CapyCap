import { placeKey, type Listing, type ListingPhoto } from "./contract";
import { parsePlace, placeLabel, safeWebUrl, type Candidate, type Place } from "./discovery";
import { accessOptions, equipmentOptions, fold, splitOptions } from "./suggestions";

const amount = "(\\d{1,3}(?:[ .]\\d{3})+|\\d{1,6})(?:[,.](\\d{1,2}))?";
const surfaceValue = "(\\d{1,4}(?:[,.]\\d{1,2})?)";
const summary = new RegExp(
  "^(Studio|Appartement|T[1-6]|Maison|Chambre|Colocation)\\b([^€]{0,65}?)" +
  surfaceValue + "\\s*m[²2]\\s*(?:à|[-–])\\s*" + amount + "\\s*€\\s*(.{2,90}?)(?:\\s*[-|]\\s*ImmoJeune)?$", "iu",
);

function text(value: string) {
  return value.replace(/[\u00a0\u202f]/g, " ").replace(/\\([€*_])/g, "$1").replace(/\*\*|__/g, "");
}

function money(value: string, cents?: string) {
  const price = Number(value.replace(/[ .]/g, "") + "." + (cents ?? "0"));
  return price > 0 && price <= 100000 ? price : undefined;
}

function cleanField(value: string | undefined) {
  return value?.trim().replace(/\s+/g, " ");
}

function numericField(value: string | undefined) {
  const number = Number(value?.replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function listingSection(document: string) {
  return text(document).slice(0, 45_000).split(/^#{1,5}\s+(?:annonces? similaires?|logements? similaires?|à découvrir aussi|vous (?:pourriez|aimerez))/im)[0];
}

function labeledValue(body: string, label: string) {
  return cleanField(new RegExp("(?:^|[\\n.!?]\\s*)(?:[-*]\\s*)?(?:" + label + ")\\s*:\\s*([^\\n]{1,160})", "iu").exec(body)?.[1]);
}

function monthlyRent(body: string) {
  // Deposits, agency fees, ranges and nightly prices cannot supply the rent.
  const lines = [
    ["[Ll]oyer (?:mensuel )?charges comprises|[Ll]oyer mensuel total", "Charges comprises"],
    ["[Ll]oyer (?:mensuel )?hors charges", "Hors charges"],
    ["[Ll]oyer mensuel", undefined],
  ] as const;
  for (const [label, charges] of lines) {
    const match = new RegExp("(?:^|\\n)\\s*[-*]?\\s*(?:" + label + ")\\s*:\\s*" +
      amount + "\\s*€(?:\\s*(?:/\\s*mois|par mois))?\\s*$", "im").exec(body);
    if (match) return { price: money(match[1], match[2]), charges };
  }
  const summary = new RegExp("^\\s*" + amount + "\\s*€\\s*(?:\\^?\\{?\\s*(CC|HC)\\s*\\}?)(?:\\s*/\\s*mois)?\\s*$", "im").exec(body);
  if (summary) return { price: money(summary[1], summary[2]), charges: summary[3].toUpperCase() === "CC" ? "Charges comprises" : "Hors charges" };
  return {};
}

function sourceFacts(body: string, label: string, options: readonly string[]) {
  const value = labeledValue(body, label)?.replace(/[.!?]$/, "");
  const found = value && splitOptions(value).map(fold);
  const facts = found ? options.filter((option) => found.includes(fold(option))) : [];
  return facts.length ? facts : undefined;
}

type Extract = { content: string; images: string[] };

export function readImmojeuneListing(candidate: Candidate, indexText: string, extract: Extract | undefined, retrieved: string):
  { listing: Listing; place: Place } | undefined {
  if (candidate.domain !== "immojeune.com" || !candidate.detailId) return;
  const indexed = summary.exec(text(candidate.title));
  const excerpt = listingSection(indexText);
  const body = extract ? listingSection(extract.content) : excerpt;
  const unavailable = /(?:cette annonce (?:n['’]est plus disponible|a (?:expiré|été retirée))|annonce introuvable|ce logement (?:n['’]est plus disponible|a été loué))/i;
  if (unavailable.test(body) || (extract && !/description du logement|équipements et services du logement/i.test(body))) return;
  const indexedPlace = indexed && parsePlace(indexed[6], "France");
  const explicitLocation = labeledValue(body, "Localisation(?: du logement)?|Ville du bien") ??
    /^(?:Image:\s*)?Localisation\s*(?:-\s*)?(\d{5}\s+[\p{L}][\p{L} '’.-]*(?:\s+\d{1,2})?)\s*$/imu.exec(body)?.[1];
  const place = parsePlace(explicitLocation ?? "", "France") ?? indexedPlace ?? (extract && candidate.place);
  if (!place || (indexedPlace && placeKey(indexedPlace.city) !== placeKey(place.city)) ||
      (candidate.place && placeKey(candidate.place.city) !== placeKey(place.city))) return;
  const rent = monthlyRent(body);
  const indexedRent = indexed ? money(indexed[4], indexed[5]) : undefined;
  const price = rent.price ?? indexedRent;
  const surfaceLabel = labeledValue(body, "Surface(?: habitable| du logement)?");
  const statedArea = surfaceLabel && new RegExp("^" + surfaceValue + "\\s*m[²2]$", "i").exec(surfaceLabel)?.[1];
  const areaHeading = new RegExp("^#{2,4}\\s+" + surfaceValue + "\\s*m[²2]\\s*$", "im").exec(body)?.[1];
  const surface = numericField(statedArea || areaHeading || indexed?.[3]);
  if (!price || !surface) return;

  const heading = /^#\s+([^\n]+)$/m.exec(body)?.[1];
  const headline = indexed ? indexed[1] + indexed[2] : candidate.title;
  const neighborhoodText = labeledValue(body, "Quartier")?.replace(/[.]$/, "");
  const neighborhood = neighborhoodText && /^[\p{L}\s'’\-]{2,50}$/u.test(neighborhoodText) ? neighborhoodText : undefined;
  const addressProvided = labeledValue(body, "Adresse(?: du bien| du logement)")?.replace(/[.]$/, "");
  const address = addressProvided && /^\d{1,4}[a-z]?\s+[^;<>]{4,100}\s+\d{5}\s+[\p{L}’' -]{2,40}$/iu.test(addressProvided) ? addressProvided : undefined;
  const rooms = numericField(/\b(\d{1,2})\s*pièces?\b/i.exec(headline)?.[1] ?? labeledValue(body, "(?:Nombre de )?Pièces"));
  const bedrooms = numericField(labeledValue(body, "(?:Nombre de )?Chambres"));
  const type = /\bstudio\b/i.test((heading ?? "") + " " + headline) ? "Studio" :
    /^t[12]$/i.test(indexed?.[1] ?? "") ? indexed?.[1].toUpperCase() :
    /\bappartement\b/i.test(headline) ? "Appartement" :
    /\bcolocation\b/i.test(headline) ? "Colocation" : undefined;
  const furniture = labeledValue(body, "Mobilier") ?? (/(?:^|\n)(?:[-*]\s*)?(?:Image:\s*|!\[[^\]]*\](?:\([^\n]*\))?\s*)?((?:Non )?Meublé)(?:\s+Meublé)?\s*$/im.exec(body)?.[1]);
  const furnished = /^(non meublé|vide)$/i.test(furniture ?? "") ? "Non meublé" :
    /^meublé$/i.test(furniture ?? "") ? "Meublé" : undefined;
  const deposit = new RegExp("^(?:\\s*)?(?:" + amount + ")\\s*€\\s*$").exec(labeledValue(body, "Dépôt de garantie") ?? "");
  const location = { ...place, neighborhood };
  const district = location.district && (location.district === "1" ? "1er" : location.district + "e");

  return { place: location, listing: {
    id: "immojeune:" + candidate.detailId, url: candidate.url, source: candidate.source,
    title: [type ?? "Location", rooms && rooms + (rooms === 1 ? " pièce" : " pièces"), place.city, district].filter(Boolean).join(" · "),
    location: placeLabel(location), city: place.city, country: place.country, district, neighborhood, address,
    price, surface, rooms, bedrooms, type, furnished, retrieved, charges: rent.price === price ? rent.charges : undefined,
    deposit: deposit ? money(deposit[1], deposit[2]) : undefined,
    equipment: sourceFacts(body, "Équipements", equipmentOptions),
    accessibility: sourceFacts(body, "Accessibilité", accessOptions),
  } };
}

export function propertyPhotos(extract: Extract, hosts: ReadonlySet<string>): ListingPhoto[] {
  if (hosts.size === 0) return [];
  const body = listingSection(extract.content);
  // The extractor's image list also includes icons and suggestions. Require a
  // match in a property-gallery section of the very same verified detail page.
  const gallery = /^#{1,5}\s+(?:photos (?:du logement|de l['’]annonce)|galerie (?:photos|du logement))\s*$([\s\S]*?)(?=^#{1,5}\s|(?![\s\S]))/im.exec(body)?.[1];
  if (!gallery) return [];
  const extractedUrls = new Set(extract.images.map((value) => safeWebUrl(value)?.href));
  const photos: ListingPhoto[] = [];
  for (const match of gallery.matchAll(/!\[[^\]]*\]\(<?(https:\/\/[^\s)>]+)>?(?:\s+"[^"]*")?\)/gi)) {
    const url = safeWebUrl(match[1]);
    if (!url || !hosts.has(url.hostname) || !extractedUrls.has(url.href) || photos.some((photo) => photo.url === url.href)) continue;
    if (!/\.(?:jpe?g|png|webp|avif)$/i.test(url.pathname)) continue;
    photos.push({ url: url.href });
    if (photos.length === 6) break;
  }
  return photos;
}
