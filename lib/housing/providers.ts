import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { choices, fields, roomOptions, readIntent, type Coordinates, type Criteria, type SearchResults } from "./contract";

import { accessOptions, equipmentOptions } from "./suggestions";
import { housingLeads, immojeuneDirectoryLinks, immojeuneReference, outsideArea, readCandidate, safeWebUrl, sources, type Candidate } from "./discovery";
import { propertyPhotos, readImmojeuneListing } from "./immojeune";

export class HousingError extends Error {
  constructor(message: string, readonly status = 502, readonly upstreamStatus?: number, readonly watchNotice?: string) { super(message); }
}

async function requestJson(url: string, provider: string, init: RequestInit) {
  try {
    const response = await fetch(url, { ...init, cache: "no-store", redirect: "error" });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      if ([401, 403].includes(response.status)) {
        throw new HousingError("Accès " + provider + " refusé (HTTP " + response.status + "). Vérifie la configuration côté serveur.", 503, response.status);
      }
      if ([429, 432, 433].includes(response.status)) throw new HousingError("Quota " + provider + " atteint. Réessaie plus tard.", 429, response.status);
      if (response.status >= 400 && response.status < 500 && response.status !== 408) {
        throw new HousingError(provider + " a refusé la requête (HTTP " + response.status + ").", 502, response.status);
      }
      throw new HousingError(provider + " est momentanément indisponible (HTTP " + response.status + ").", 502, response.status);
    }
    return await response.json() as unknown;
  } catch (error) {
    if (error instanceof HousingError) throw error;
    if (init.signal?.aborted) throw new HousingError(provider + " a dépassé le délai de réponse.", 504);
    if (error instanceof SyntaxError) throw new HousingError(provider + " a renvoyé une réponse illisible.");
    throw new HousingError(provider + " ne répond pas. Réessaie dans un instant.");
  }
}

export interface HousingProvider {
  search(criteria: Criteria): Promise<SearchResults>;
}

function searchQuery(criteria: Criteria, targeted = false) {
  const { city, country, district, neighborhood, area, type, furnished, budget, charges,
    deposit, surface, rooms, exactRooms, equipment, accessibility, moveIn, duration, available, verifiedAccess } = criteria;
  return [
    "fiche d’annonce individuelle location", type || "studio appartement", city, district, neighborhood, area, country,
    furnished, budget && "loyer mensuel maximum " + budget + " €", charges, surface && surface + " m² minimum",
    rooms && rooms + " pièces", exactRooms && roomOptions[exactRooms as keyof typeof roomOptions],
    targeted && "ImmoJeune description du logement référence surface m² loyer",
    deposit && "dépôt maximum " + deposit + " €", equipment, accessibility, available && "disponibilité confirmée",
    verifiedAccess && "accessibilité documentée", moveIn && "emménagement " + moveIn, duration && duration + " mois",
  ].filter(Boolean).join(" ").slice(0, 400);
}

type IndexedCandidate = { candidate: Candidate; excerpt: string };

async function discoverWithTavily(criteria: Criteria, headers: HeadersInit, signal: AbortSignal, targeted = false) {
  const data = await requestJson("https://api.tavily.com/search", "Tavily", {
    method: "POST", headers,
    body: JSON.stringify({
      query: searchQuery(criteria, targeted), search_depth: "basic", max_results: 15,
      auto_parameters: false, include_domains: targeted ? ["immojeune.com"] : Object.keys(sources),
      include_raw_content: false, include_images: false, include_answer: false,
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
  });
  if (!isRecord(data) || !Array.isArray(data.results)) throw new HousingError("Tavily a renvoyé une réponse illisible.");
  return data.results.slice(0, 15).flatMap((item: unknown): IndexedCandidate[] => {
    if (!isRecord(item)) return [];
    const candidate = readCandidate(item);
    if (!candidate || outsideArea(candidate.place, criteria)) return [];
    return [{ candidate, excerpt: typeof item.content === "string" ? item.content.slice(0, 8_000) : "" }];
  });
}

async function discoverWithRetry(criteria: Criteria, headers: HeadersInit, signal: AbortSignal) {
  try {
    return await discoverWithTavily(criteria, headers, signal);
  } catch (error) {
    if (!(error instanceof HousingError) || signal.aborted ||
        (error.upstreamStatus !== undefined && error.upstreamStatus !== 408 && error.upstreamStatus < 500)) throw error;
    return discoverWithTavily(criteria, headers, signal);
  }
}

function mergeCandidates(...groups: IndexedCandidate[][]) {
  const unique = new Map<string, IndexedCandidate>();
  for (const item of groups.flat()) {
    const id = item.candidate.detailId ? "immojeune:" + item.candidate.detailId : item.candidate.url;
    if (!unique.has(id)) unique.set(id, item);
  }
  return [...unique.values()];
}

async function probeDetail(item: IndexedCandidate, searchSignal: AbortSignal) {
  // ImmoJeune lists these paths publicly. PAP's terms reserve extraction and
  // reuse, so its search links may be shown as leads without fetching the page.
  const { candidate } = item;
  if (!candidate.detailId) return { item, status: "unchecked" } as const;
  const signal = AbortSignal.any([searchSignal, AbortSignal.timeout(3500)]);
  const url = new URL(candidate.url);
  try {
    for (let checks = 0; checks < 2; checks++) {
      const page = await fetch(url.href, { method: "HEAD", redirect: "manual", cache: "no-store", signal });
      if (page.ok && page.headers.get("content-type")?.includes("text/html") && !page.headers.has("cf-mitigated")) {
        return { item, status: "public" } as const;
      }
      if ([404, 410].includes(page.status)) return { item, status: "gone" } as const;
      const redirect = page.headers.get("location");
      if (page.status >= 300 && page.status < 400 && redirect) {
        const target = safeWebUrl(new URL(redirect, url).href);
        if (!target || immojeuneReference(target) !== candidate.detailId) return { item, status: "redirected" } as const;
        target.search = "";
        url.href = target.href;
        candidate.url = url.href;
        continue;
      }
      // Access challenges, forbidden responses and unsupported HEAD requests
      // stay unverified. They are never sent to another fetcher.
      break;
    }
  } catch { /* Leave unreachable candidates as unverified leads. */ }
  return { item, status: "unchecked" } as const;
}

async function extractPages(urls: Set<string>, headers: HeadersInit, signal: AbortSignal, includeImages: boolean) {
  const results = new Map<string, { content: string; images: string[] }>();
  if (!urls.size) return results;
  try {
    const data = await requestJson("https://api.tavily.com/extract", "Tavily Extract", {
      method: "POST", headers,
      body: JSON.stringify({ urls: [...urls], extract_depth: "basic", include_images: includeImages, format: "markdown" }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]),
    });
    if (isRecord(data) && Array.isArray(data.results)) {
      for (const item of data.results) {
        if (!isRecord(item) || typeof item.url !== "string" || typeof item.raw_content !== "string") continue;
        const canonical = safeWebUrl(item.url)?.href;
        if (!canonical || !urls.has(canonical) || !item.raw_content.trim()) continue;
        const images = Array.isArray(item.images) ? item.images.filter((image): image is string => typeof image === "string").slice(0, 150) : [];
        results.set(canonical, { content: item.raw_content, images });
      }
    }
  } catch { /* Validated search-index facts and discovery links remain usable. */ }
  return results;
}

async function discoverDirectory(batch: IndexedCandidate[], criteria: Criteria, headers: HeadersInit, signal: AbortSignal) {
  const directories = batch.map(({ candidate }) => candidate).filter((candidate) => candidate.domain === "immojeune.com" &&
    candidate.kind === "directory" && candidate.place &&
    /^\/(?:location|logement|appartement)(?:-etudiant|-studio)?\/[a-z0-9-]+-\d{2,3}\.html$/.test(new URL(candidate.url).pathname));
  const district = Number(criteria.district?.match(/\d{1,2}/)?.[0]) || undefined;
  const directory = directories.find((candidate) => district ? Number(candidate.place?.district) === district :
    !candidate.place?.district) ?? directories[0];
  if (!directory) return undefined;
  try {
    const page = await fetch(directory.url, { method: "HEAD", redirect: "error", cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]) });
    if (page.ok && page.headers.get("content-type")?.includes("text/html") && !page.headers.has("cf-mitigated")) {
      // A public catalogue can supply original URLs only. Its property facts
      // and media never flow into the individual listing records.
      const extracts = await extractPages(new Set([directory.url]), headers, signal, false);
      const document = extracts.get(directory.url);
      if (document) return immojeuneDirectoryLinks(directory, document.content, criteria).map((candidate) => ({ candidate, excerpt: "" }));
    }
  } catch { /* The original directory remains a discovery link. */ }
  return [];
}

const tavily: HousingProvider = {
  async search(criteria) {
    const names = ["TAVILY_API_KEY", "TAVILY_API_CAPPYCAP"] as const;
    const checked = new Map<string, string>();
    const diagnostics: string[] = [];
    const signal = AbortSignal.timeout(26_000);
    let headers: HeadersInit | undefined;
    let batch: IndexedCandidate[] | undefined;
    let failure: HousingError | undefined;
    for (const name of names) {
      const key = process.env[name]?.trim();
      if (!key) { diagnostics.push(name + " absente"); continue; }
      const previous = checked.get(key);
      if (previous) { diagnostics.push(name + " identique à " + previous); continue; }
      checked.set(key, name);
      if (!/^[A-Za-z0-9._~+/=-]+$/.test(key)) {
        diagnostics.push(name + " mal formatée");
        continue;
      }
      headers = { Authorization: "Bearer " + key, "Content-Type": "application/json" };
      try {
        batch = await discoverWithRetry(criteria, headers, signal);
        break;
      } catch (error) {
        if (!(error instanceof HousingError) || ![401, 403].includes(error.upstreamStatus ?? 0)) throw error;
        failure = error;
        diagnostics.push(name + " refusée par Tavily (HTTP " + error.upstreamStatus + ")");
      }
    }
    if (!headers || !batch) {
      throw new HousingError(failure?.message ?? "Vérifie la clé TAVILY_API_KEY côté serveur.", 503, failure?.upstreamStatus,
        diagnostics.join(" · ") + ". Dans Vercel → Environment Variables, vérifie la valeur Preview pour cette branche. Colle la clé Tavily seule, sans guillemets ni préfixe Bearer, puis redéploie.");
    }
    if (!batch.some(({ candidate }) => candidate.detailId)) {
      try {
        const links = await discoverDirectory(batch, criteria, headers, signal);
        batch = mergeCandidates(batch, links ?? await discoverWithTavily(criteria, headers, signal, true));
      } catch { /* Keep discovery results if the targeted request fails. */ }
    } else {
      batch = mergeCandidates(batch);
    }

    const detailBatch = batch.filter(({ candidate }) => candidate.detailId).slice(0, 5);
    const probes = await Promise.all(detailBatch.map((item) => probeDetail(item, signal)));
    const accepted = probes.filter(({ status }) => status === "public").map(({ item }) => item);
    const discarded = new Set(probes.filter(({ status }) => status === "gone" || status === "redirected").map(({ item }) => item));
    const extracted = await extractPages(new Set(accepted.map(({ candidate }) => candidate.url)), headers, signal, true);
    const retrieved = new Date().toISOString();
    const listings: SearchResults["listings"] = [];

    // Populate only after a distribution agreement explicitly authorizes the
    // use of the ImmoJeune listing photos from these exact CDN hosts.
    const licensedHosts = new Set((process.env.HOUSING_IMMOJEUNE_PHOTO_HOSTS ?? "").split(",")
      .map((host) => host.trim().toLowerCase()).filter((host) => /^[a-z0-9.-]+$/.test(host)));
    for (const item of accepted) {
      const { candidate, excerpt } = item;
      const document = extracted.get(candidate.url);
      const parsed = readImmojeuneListing(candidate, excerpt, document, retrieved);
      if (!parsed) continue;
      const { listing, place } = parsed;
      if (!outsideArea(place, criteria)) {
        const photos = document ? propertyPhotos(document, licensedHosts) : [];
        if (photos.length) {
          listing.photo = photos[0];
          listing.photos = photos;
        }
        listings.push(listing);
      }
      discarded.add(item);
    }
    await Promise.all(listings.filter(({ address }) => address).slice(0, 3).map(async (listing) => {
      try { listing.coordinates = await geocodeHousingReference(listing.address!, AbortSignal.any([signal, AbortSignal.timeout(2500)])); }
      catch { /* An unconfirmed address has no map marker. */ }
    }));
    return { listings, leads: housingLeads(batch.filter((item) => !discarded.has(item)).map(({ candidate }) => candidate), criteria) };
  },
};

const cache = new Map<string, { expires: number; result: Promise<SearchResults> }>();
export function searchHousingListings(criteria: Criteria) {
  const key = JSON.stringify([searchQuery(criteria), criteria.city, criteria.country, criteria.district,
    criteria.neighborhood, criteria.preferred]).normalize().toLowerCase();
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
          "Parse une commande de recherche logement, en français ou en anglais. Réponds uniquement avec un JSON {action,patch,positions}.",
          "Exemple: I’m looking for a studio apartment in Lyon for less than €650 per month → action search, city Lyon, type Studio, budget 650. Ne change pas le marché ni les noms des lieux.",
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
