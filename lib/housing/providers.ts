import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { choices, fields, roomOptions, readIntent, type Coordinates, type Criteria, type Lead, type Listing, type SearchResults } from "./contract";

import { accessOptions, equipmentOptions, fold, splitOptions } from "./suggestions";

export class HousingError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

async function requestJson(url: string, provider: string, init: RequestInit) {
  try {
    const response = await fetch(url, { ...init, cache: "no-store", redirect: "error" });
    if (!response.ok) {
      await response.body?.cancel();
      if ([401, 403].includes(response.status)) throw new HousingError("Accès " + provider + " refusé. Vérifie la configuration côté serveur.", 503);
      if ([429, 432, 433].includes(response.status)) throw new HousingError("Quota " + provider + " atteint. Réessaie plus tard.", 429);
      throw new HousingError(provider + " est momentanément indisponible.", 502);
    }
    return await response.json() as unknown;
  } catch (error) {
    if (error instanceof HousingError) throw error;
    throw new HousingError(provider + " ne répond pas. Réessaie dans un instant.");
  }
}

const sources = {
  "pap.fr": "PAP", "lokaviz.fr": "Lokaviz", "monlogementetudiant.gouv.fr": "Mon Logement Étudiant",
  "trouverunlogement.lescrous.fr": "Les Crous", "studapart.com": "Studapart", "immojeune.com": "Immojeune",
  "lacartedescolocs.fr": "La Carte des Colocs", "lesbellesannees.com": "Les Belles Années",
  "adele.org": "Adele", "nexity-studea.com": "Nexity Studéa",
} as const;

function readLead(value: unknown) {
  if (!isRecord(value) || typeof value.url !== "string" || typeof value.title !== "string") return null;
  try {
    const url = new URL(value.url);
    const domain = url.hostname.replace(/^www\./, "");
    if (url.protocol !== "https:" || url.port || url.username || url.password || !Object.hasOwn(sources, domain)) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|gclid$|fbclid$)/.test(key)) url.searchParams.delete(key);
    }
    const title = value.title.trim().slice(0, 180);
    return title ? { url: url.href, title, source: sources[domain as keyof typeof sources] } : null;
  } catch { return null; }
}

function readPapListing(lead: Lead, value: Record<string, unknown>, retrieved: string): Listing | null {
  if (lead.source !== "PAP" || !/^\/annonces\/[a-z0-9-]+-r\d+\/?$/.test(new URL(lead.url).pathname)) return null;
  const title = lead.title.replace(/\s*[|–-]\s*Particulier à Particulier.*$/i, "").replace(/[\u00a0\u202f]/g, " ");
  if (!/^location\b/i.test(title)) return null;
  const headline = title.split(/\s+-\s+/)[0];
  const content = typeof value.content === "string" ? value.content.slice(0, 3000).replace(/[\u00a0\u202f]/g, " ") : "";
  if (/annonce (?:désactivée|expirée|supprimée)|ce bien (?:a été loué|n’est plus disponible)/i.test(content)) return null;
  const surfaceMatch = /(?:\s|^)(\d{1,4}(?:[,.]\d{1,2})?)\s*m[²2](?=\s)/i.exec(headline);
  const location = surfaceMatch && headline.slice(surfaceMatch.index + surfaceMatch[0].length)
    .replace(/\s+\d[\d ,.]*\s*€.*$/, "").trim();
  if (!location || !/\p{L}{2}/u.test(location)) return null;
  const money = /(?:^|\s)(\d{1,3}(?:[ .]\d{3})+|\d{1,6})(?:,(\d{2}))?\s*€/.exec(title);
  const amount = money ? Number(money[1].replace(/[ .]/g, "") + "." + (money[2] ?? "0")) : undefined;
  let charges: string | undefined;
  if (amount) {
    const display = amount.toLocaleString("fr-FR").replace(/[\u00a0\u202f]/g, " ");
    const variants = new Set([display, display.replaceAll(" ", "."), String(amount).replace(".", ",")]);
    for (const variant of variants) {
      const escaped = variant.replace(/[.]/g, "\\.");
      for (const base of choices.charges) {
        if (new RegExp("(?:^|[^\\d.,])" + escaped + "\\s*€\\s*" + base + "|" + base + "\\s*[:–-]?\\s*" + escaped + "\\s*€", "i").test(content)) charges = base;
      }
    }
  }
  const type = /\bstudio\b/i.test(headline) ? "Studio" :
    choices.type.find((item) => new RegExp("\\b" + item + "\\b", "i").test(headline));
  const furnished = /^location non meublée\b|^location vide\b/i.test(headline) ? "Non meublé" :
    /^location meublée\b/i.test(headline) ? "Meublé" : undefined;
  const deposit = /dépôt de garantie\s*[:–-]?\s*(\d{1,3}(?:[ .]\d{3})+|\d{1,6})(?:,(\d{2}))?\s*€/i.exec(content);
  const rooms = /\b(\d{1,2})\s*pièces?\b/i.exec(headline) ??
    /(?:^|[\n.!?•]\s*)(\d{1,2})\s*pièces?\b/i.exec(content);
  const explicitRooms = /(?:^|[\n.!?]\s*)Pièces\s*:\s*(\d{1,2})\b/i.exec(content);
  const bedrooms = /(?:^|[\s•])(\d{1,2})\s*chambres?\b/i.exec(content);
  const facts = (label: string, options: readonly string[]) => {
    const line = new RegExp("(?:^|[\\n.!?]\\s*)" + label + "\\s*:\\s*([^\\n.!?]+)", "i").exec(content)?.[1];
    if (!line) return undefined;
    const parts = splitOptions(line).map(fold);
    const known = options.filter((option) => parts.includes(fold(option)));
    return known.length ? known : undefined;
  };
  const city = /^([\p{L}][\p{L} ’'–-]*?)(?:\s+\d{1,2}(?:e|er|ème))?\s*\((\d{5})\)$/iu.exec(location)?.[1].trim();
  const district = /\b(?:Paris|Lyon|Marseille) (\d{1,2}(?:er|e|ème))\b/i.exec(location)?.[1].toLowerCase();
  const neighborhood = /(?:^|[\n.!?]\s*)Quartier\s*:\s*([\p{L} ’'–-]{2,65})(?=$|[\n.;])/iu.exec(content)?.[1].trim();
  return { ...lead, title, retrieved, location, city, country: city ? "France" : undefined, district, neighborhood,
    bedrooms: bedrooms ? Number(bedrooms[1]) : undefined,
    equipment: facts("Équipements", equipmentOptions), accessibility: facts("Accessibilité", accessOptions),
    deposit: deposit ? Number(deposit[1].replace(/[ .]/g, "") + "." + (deposit[2] ?? "0")) : undefined,
    rooms: rooms || explicitRooms ? Number((rooms ?? explicitRooms)?.[1]) : undefined,
    surface: Number(surfaceMatch[1].replace(",", ".")), price: amount || undefined, charges, type, furnished };
}

export interface HousingProvider {
  search(criteria: Criteria): Promise<SearchResults>;
}

function searchQuery(criteria: Criteria) {
  const { city, country, district, neighborhood, area, type, furnished, budget, charges,
    deposit, surface, rooms, exactRooms, equipment, accessibility, moveIn, duration, available, verifiedAccess } = criteria;
  return ["annonce location logement étudiant", city, district, neighborhood, area, country, type, furnished,
    budget && "loyer maximum " + budget + " €", charges, deposit && "dépôt maximum " + deposit + " €",
    surface && surface + " m² minimum", rooms && rooms + " pièces", exactRooms && roomOptions[exactRooms as keyof typeof roomOptions], equipment, accessibility, available && "disponibilité confirmée", verifiedAccess && "accessibilité documentée",
    moveIn && "emménagement " + moveIn, duration && duration + " mois"].filter(Boolean).join(" ").slice(0, 400);
}

const tavily: HousingProvider = {
  async search(criteria) {
    const key = process.env.TAVILY_API_KEY?.trim() || process.env.TAVILY_API_CAPPYCAP?.trim();
    if (!key) throw new HousingError("La recherche nécessite TAVILY_API_KEY côté serveur.", 503);
    const data = await requestJson("https://api.tavily.com/search", "Tavily", {
      method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ query: searchQuery(criteria), search_depth: "basic", max_results: 15,
        auto_parameters: false, include_domains: Object.keys(sources), include_raw_content: false,
        include_images: false, include_answer: false }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!isRecord(data) || !Array.isArray(data.results)) throw new HousingError("Tavily a renvoyé une réponse illisible.");
    const seen = new Set<string>();
    const listings: Listing[] = [];
    const leads: Lead[] = [];
    const retrieved = new Date().toISOString();
    const candidates = data.results.slice(0, 15).flatMap((value: unknown) => {
      const lead = readLead(value);
      if (!lead || !isRecord(value)) return [];
      const listing = readPapListing(lead, value, retrieved);
      // Only a source-labelled, complete property address can produce a map marker.
      const address = typeof value.content === "string" ?
        /(?:^|[\n.!?]\s*)Adresse (?:du bien|du logement)\s*:\s*(\d{1,4}[a-z]?\s+[^\n.;<>]{4,85}?\s+\d{5}\s+[\p{L} -]{2,40})(?=$|[\n.;])/iu.exec(value.content)?.[1] : undefined;
      const url = new URL(lead.url);
      const id = listing ? url.pathname.match(/-r\d+/)?.[0] ?? url.pathname : url.href;
      if (seen.has(id)) return [];
      seen.add(id);
      return [{ lead, listing, address }];
    });
    // A bounded HEAD request confirms that the original detail URL still responds.
    // Redirects and blocked requests remain leads, and no source page is scraped.
    const checked = await Promise.all(candidates.map(async ({ lead, listing, address }, index) => {
      if (!listing || index >= 10) return { lead };
      try {
        const page = await fetch(lead.url, { method: "HEAD", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3500) });
        if (page.ok && page.headers.get("content-type")?.includes("text/html")) {
          if (address) listing.address = address;
          if (address && index < 3) {
            try { listing.coordinates = await geocodeHousingReference(address, AbortSignal.timeout(3500)); }
            catch { /* Keep the sourced listing without a marker. */ }
          }
          return { listing };
        }
        if (page.status === 404 || page.status === 410) return {};
      } catch { /* Unconfirmed links are leads. */ }
      return { lead };
    }));
    for (const item of checked) {
      if (item.listing) listings.push(item.listing);
      if (item.lead) leads.push(item.lead);
    }
    return { listings, leads };
  },
};

const cache = new Map<string, { expires: number; result: Promise<SearchResults> }>();
export function searchHousingListings(criteria: Criteria) {
  const key = searchQuery(criteria).normalize().toLowerCase();
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.result;
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  const result = tavily.search(criteria);
  cache.set(key, { expires: Date.now() + 5 * 60_000, result });
  void result.catch(() => { if (cache.get(key)?.result === result) cache.delete(key); });
  return result;
}

export async function interpretHousing(question: string, criteria: Criteria, signal: AbortSignal) {
  const key = process.env.GROQ_API_KEY?.trim() || process.env.GROQ_API_CAPPYCAP?.trim();
  if (!key) throw new HousingError("Le chat logement nécessite GROQ_API_KEY côté serveur.", 503);
  const context = { ...criteria };
  delete context.reference;
  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";
  const data = await requestJson("https://api.groq.com/openai/v1/chat/completions", "Groq", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    body: JSON.stringify({ model, response_format: { type: "json_object" }, max_completion_tokens: 600,
      ...(model.startsWith("openai/gpt-oss-") ? { reasoning_effort: "low" } : {}),
      messages: [
        { role: "system", content: [
          "Parse une commande de recherche logement. Réponds uniquement avec un JSON {action,patch,positions}.",
          "action vaut search, filter, explain, save, locate ou help. Utilise filter pour affiner des résultats existants (budget, surface, mobilier, quartier, arrondissement, équipements, accessibilité, disponibilité, pièces exactes) sans nouvelle recherche explicite. Utilise search pour une nouvelle recherche ou un changement de ville, de pays ou de zone. Utilise locate si l’utilisateur demande d’utiliser sa position actuelle. patch est un objet des seuls critères explicitement modifiés; valeurs chaînes. Une suppression explicite utilise la chaîne vide.",
          "Ne déduis pas de critère absent. Tous types signifie effacer type. Un prix sans mention de charges ne change pas charges. positions contient les numéros des résultats visibles (1 à 15).",
          "Exemples: Passe à 850 € → {\"action\":\"filter\",\"patch\":{\"budget\":\"850\"},\"positions\":[]}. Garde les trois premières → {\"action\":\"save\",\"patch\":{},\"positions\":[1,2,3]}.",
          "Pour un ordre comme « uniquement des trois pièces », utilise exactRooms égal à 3 (chaîne) et non rooms, lequel exprime un minimum. Pour equipment et accessibility, renvoie des libellés séparés par des virgules. Les dates utilisent YYYY-MM-DD, ou YYYY-MM lorsqu’un mois seul est donné. Sans année, prends la prochaine occurrence du mois, en incluant le mois courant.",
          "Clés possibles: " + JSON.stringify(fields), "Valeurs autorisées: " + JSON.stringify(choices),
          "preferred contient les clés des seuls critères flexibles, séparées par des virgules, si l’utilisateur change explicitement cette liste.",
          "Date du jour: " + new Date().toISOString().slice(0, 10),
          "Équipements et accessibilité canoniques: " + JSON.stringify([equipmentOptions, accessOptions]),
        ].join("\n") },
        { role: "user", content: JSON.stringify({ criteria: context, question }) },
      ] }),
  });
  const content = isRecord(data) && Array.isArray(data.choices) ? data.choices[0]?.message?.content : null;
  if (typeof content === "string") {
    try {
      const intent = readIntent(JSON.parse(content));
      if (intent) return intent;
    } catch { /* Send a user-readable error below. */ }
  }
  throw new HousingError("Cappy n’a pas pu valider cette commande. Reformule-la ou utilise le formulaire.");
}

export async function reverseHousingLocation(lat: number, lon: number, signal: AbortSignal) {
  const query = new URLSearchParams({ lat: lat.toFixed(2), lon: lon.toFixed(2), limit: "1" });
  const data = await requestJson("https://data.geopf.fr/geocodage/reverse?" + query, "IGN", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  const properties = isRecord(data) && Array.isArray(data.features) ? data.features[0]?.properties : null;
  const city = isRecord(properties) && typeof properties.city === "string" ? properties.city.trim().slice(0, 100) : "";
  if (!city) throw new HousingError("L’IGN n’a pas trouvé de ville. Saisis-la manuellement.");
  return { city, country: "France" };
}

export async function geocodeHousingReference(address: string, signal: AbortSignal): Promise<Coordinates> {
  const postcode = address.match(/\b\d{5}\b/)?.[0];
  const number = address.match(/^\s*(\d{1,4}[a-z]?)\b/i)?.[1];
  if (!postcode || !number) throw new HousingError("Indique une adresse avec numéro et code postal pour vérifier le rayon.", 400);
  const query = new URLSearchParams({ q: address, limit: "1", postcode, type: "housenumber" });
  const data = await requestJson("https://data.geopf.fr/geocodage/search?" + query, "IGN", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
  });
  const feature = isRecord(data) && Array.isArray(data.features) ? data.features[0] : null;
  const properties = feature?.properties;
  const point = feature?.geometry;
  if (isRecord(properties) && properties.postcode === postcode && properties.type === "housenumber" &&
      properties.housenumber === number && typeof properties.score === "number" && properties.score >= 0.85 &&
      isRecord(point) && point.type === "Point" && Array.isArray(point.coordinates)) {
    const [lon, lat] = point.coordinates;
    if (typeof lon === "number" && typeof lat === "number" && Math.abs(lon) <= 180 && Math.abs(lat) <= 90) return { lon, lat };
  }
  throw new HousingError("L’IGN n’a pas pu confirmer cette adresse. Vérifie le numéro, la rue et le code postal.", 422);
}
