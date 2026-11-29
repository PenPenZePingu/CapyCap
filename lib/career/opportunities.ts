import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { httpsUrl, type CareerCriteria, type CareerLead, type CareerResults, type Opportunity } from "./contract";
import { isoDate, normalizeText } from "./dates";
import { includesTerm, matchOpportunity, searchQuery, words } from "./matching";
import { readPostingFacts, requiredDocumentPatterns } from "./evidence";

const greenhouse = "https://boards-api.greenhouse.io/v1/boards/";
const fallbackBoards = ["mirakl", "datadog"];
const boardHost = /^(?:(?:job-boards|boards)\.greenhouse\.io|jobs\.(?:eu\.)?lever\.co)$/;

export class CareerError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}

function entityText(value: string) {
  return value.replace(/&amp;/g, "&").replace(/&(lt|gt|quot|apos|nbsp|rsquo|ndash|mdash|eacute|egrave|agrave|ccedil);/g, (value, key) => {
    const entities: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", ndash: "–", mdash: "—", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç" };
    return entities[key] ?? value;
  }).replace(/&#(x[\da-f]+|\d+);/gi, (_, number) => {
    const point = number.toLowerCase().startsWith("x") ? parseInt(number.slice(1), 16) : Number(number);
    return point >= 32 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
  });
}

function plain(value: unknown) {
  if (typeof value !== "string") return "";
  return entityText(value.slice(0, 60_000))
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?(?:p|li|ul|h[1-6]|div|br|section)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ").replace(/[^\S\n]+/g, " ").replace(/\n\s*\n/g, "\n").trim().slice(0, 9000);
}

function text(value: unknown, length = 150) {
  return typeof value === "string" ? value.trim().slice(0, length) : "";
}

function contractType(value: string) {
  const types: [RegExp, string][] = [
    [/\b(?:intern(?:ship|e)?|stag(?:e|iaire))\b/, "Stage"], [/alternance|apprenticeship|apprenti/, "Alternance"],
    [/\bcdd\b|fixed.term/, "CDD"], [/\bcdi\b|permanent contract/, "CDI"], [/freelance|independent contractor/, "Mission freelance"],
    [/job etudiant|student job/, "Job étudiant"], [/\bv\.?i\.?[ea]\b|volontariat international/, "VIE / VIA"],
    [/volontariat|volunteer/, "Volontariat"], [/graduate program/, "Graduate programme"],
  ];
  return types.find(([pattern]) => pattern.test(normalizeText(value)))?.[1];
}

async function getJson(url: string, signal: AbortSignal) {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal, headers: { Accept: "application/json" } });
  if (!response.ok) { await response.body?.cancel(); return; }
  return await response.json() as unknown;
}

function identity(url: URL) {
  if (!boardHost.test(url.hostname)) return;
  if (url.hostname.includes("greenhouse")) {
    const match = /^\/([a-z0-9._-]+)\/jobs\/(\d+)\/?$/i.exec(url.pathname);
    if (match) return { kind: "greenhouse" as const, board: match[1], id: match[2], host: "" };
  } else {
    const match = /^\/([a-z0-9._-]+)\/([a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})\/?$/i.exec(url.pathname);
    if (match) return { kind: "lever" as const, board: match[1], id: match[2], host: url.hostname === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co" };
  }
}

function publication(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return;
  const date = new Date(value);
  if (Number.isFinite(date.getTime()) && date.getUTCFullYear() >= 2000) return date.toISOString();
}

function locationFields(location: string, countryCode?: string): Partial<Opportunity> {
  const first = location.split(/\s*[;,|/]\s*/)[0]?.trim();
  const city = first && !/remote|teletravail|hybrid|europe|france|worldwide|united states/i.test(normalizeText(first)) &&
    /^[\p{L} ’'-]+$/u.test(first) ? first : undefined;
  const explicitFrance = /\bfrance\b/i.test(location);
  const cc = countryCode && /^[a-z]{2}$/i.test(countryCode) ? countryCode.toUpperCase() : undefined;
  const country = cc ? new Intl.DisplayNames("fr", { type: "region" }).of(cc) : explicitFrance || /[,;/]\s*FR\b/.test(location) ? "France" : undefined;
  const region = text(/\b(Île-de-France|Ile-de-France|Europe|EMEA|Occitanie|Bretagne)\b/i.exec(location)?.[1]);
  return { location: location || undefined, city, country, region: region || undefined };
}

async function verify(url: URL, signal: AbortSignal, employerHint?: string): Promise<Opportunity | undefined> {
  const ref = identity(url);
  if (!ref) return;
  try {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(4500)]);
    const data = await getJson(ref.kind === "greenhouse" ? greenhouse + ref.board + "/jobs/" + ref.id + "?questions=true" :
      "https://" + ref.host + "/v0/postings/" + ref.board + "/" + ref.id, requestSignal);
    if (!isRecord(data) || String(data.id) !== ref.id) return;
    const employer = text(data.company_name) || employerHint || ({ mirakl: "Mirakl", datadog: "Datadog" } as Record<string, string>)[ref.board] || "Organisation non renseignée";
    const title = text(data.title || data.text, 180);
    const original = httpsUrl(data.absolute_url || data.hostedUrl) ?? url;
    if (!title) return;
    original.hash = "";
    original.searchParams.delete("gh_src");
    original.searchParams.delete("utm_source");
    const categories = isRecord(data.categories) ? data.categories : {};
    const location = text(isRecord(data.location) ? data.location.name : categories.location);
    const description = plain(data.content || data.descriptionPlain || data.description);
    if (!description) return;
    const outcome = readPostingFacts(description, original.href);
    const deadline = text(data.application_deadline, 60);
    const structured = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(deadline);
    const structuredDate = structured && isoDate(structured[1]) ? structured[1] : undefined;
    const requirements = [...outcome.requirements];
    if (Array.isArray(data.questions)) {
      for (const question of data.questions) {
        if (!isRecord(question) || question.required !== true || !Array.isArray(question.fields) ||
            !question.fields.some((field: unknown) => isRecord(field) && field.type === "input_file")) continue;
        const label = text(question.label);
        if (label && !requirements.some(({ evidence }) => includesTerm(evidence, label))) {
          const known = requiredDocumentPatterns.find(([pattern]) => pattern.test(label))?.[1];
          if (!known || !requirements.some(({ title }) => title === known)) requirements.push({ title: known ?? "Joindre " + label, evidence: label });
        }
      }
    }
    const partnerSalary = isRecord(data.salaryRange) ? data.salaryRange : {};
    const unit = text(partnerSalary.interval);
    const period = /year/i.test(unit) ? "year" : /month/i.test(unit) ? "month" : /hour/i.test(unit) ? "hour" : undefined;
    const mode = { remote: "Télétravail intégral", hybrid: "Hybride", "on-site": "Présentiel" }[text(data.workplaceType)] ??
      (/\bhybride?|\bhybrid\b/i.test(location) ? "Hybride" : /\bfully remote\b|\b100 ?% remote\b/i.test(location) ? "Télétravail intégral" : undefined);
    const commitment = text(categories.commitment);
    return {
      ...outcome, requirements: requirements.slice(0, 12), id: ref.kind + ":" + ref.board + ":" + ref.id, title,
      employer, url: original.href, source: ref.kind === "greenhouse" ? "Greenhouse" : "Lever", description,
      ...locationFields(location, text(data.country)), type: contractType(title + " " + commitment), mode,
      workTime: /full.time|temps plein/i.test(commitment) ? "Temps plein" : /part.time|temps partiel/i.test(commitment) ? "Temps partiel" : undefined,
      sector: text(categories.department || categories.team) || undefined,
      retrieved: new Date().toISOString(), published: publication(data.first_published ?? data.createdAt),
      deadline: structuredDate ? { date: structuredDate, time: structured?.[2],
        zone: structured?.[3] ? structured[3] === "Z" ? "UTC" : "UTC" + structured[3] : undefined,
        origin: "source", evidence: "Échéance publiée par le site de recrutement · " + deadline, url: original.href } : outcome.deadline,
      salary: period && typeof partnerSalary.min === "number" && partnerSalary.min > 0 && typeof partnerSalary.currency === "string" ?
        { min: partnerSalary.min, max: typeof partnerSalary.max === "number" ? partnerSalary.max : undefined,
          currency: partnerSalary.currency, period } : outcome.salary,
    };
  } catch { /* Never present an inaccessible candidate as a verified offer. */ }
}

async function tavily(criteria: CareerCriteria, signal: AbortSignal) {
  const keys = [...new Set([process.env.TAVILY_API_KEY?.trim(), process.env.TAVILY_API_CAPPYCAP?.trim()].filter(Boolean))];
  for (const key of keys) {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ query: searchQuery(criteria), search_depth: "basic", max_results: 15,
        auto_parameters: false, include_answer: false, include_raw_content: false }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 401) continue;
      throw new CareerError([429, 432, 433].includes(response.status) ? "Quota Tavily épuisé." : "Tavily est momentanément indisponible.");
    }
    const data: unknown = await response.json();
    if (isRecord(data) && Array.isArray(data.results)) return data.results.slice(0, 15) as unknown[];
    throw new CareerError("Réponse Tavily invalide.");
  }
  throw new CareerError("Accès Tavily indisponible pour cet environnement.");
}

async function boardCandidates(criteria: CareerCriteria, signal: AbortSignal) {
  const results = await Promise.all(fallbackBoards.map(async (board) => {
    try {
      const data = await getJson(greenhouse + board + "/jobs", AbortSignal.any([signal, AbortSignal.timeout(3300)]));
      if (!isRecord(data) || !Array.isArray(data.jobs)) return [];
      return data.jobs.filter(isRecord).flatMap((job) => {
        if (!Number.isInteger(job.id) || !job.internal_job_id) return [];
        const title = text(job.title), location = text(isRecord(job.location) ? job.location.name : "");
        if (criteria.types?.length && !criteria.types.includes(contractType(title) ?? "")) return [];
        if (criteria.city && !criteria.radius && !criteria.mobility && location && !includesTerm(location, criteria.city)) return [];
        const score = (criteria.keywords ?? []).reduce((score, keyword) => score + Number(includesTerm(title, keyword.text)), 0);
        return [{ url: new URL("https://job-boards.greenhouse.io/" + board + "/jobs/" + job.id), score }];
      }).sort((a, b) => b.score - a.score).slice(0, 4);
    } catch { return []; }
  }));
  return results.flat().sort((a, b) => b.score - a.score).slice(0, 7).map(({ url }) => url);
}

async function resolveLocations(offers: Opportunity[], criteria: CareerCriteria, signal: AbortSignal) {
  const inFrance = !criteria.country || words(criteria.country) === words("France");
  const center = criteria.radius && inFrance ? criteria.city : undefined;
  const cities = [...new Set([center, ...offers.filter(({ country }) =>
    country === "France" || (center && !country)).map(({ city }) => city).filter(Boolean)])].slice(0, 12);
  const points = new Map<string, [number, number]>();
  await Promise.all(cities.map(async (city) => {
    if (!city) return;
    try {
      const data = await getJson("https://geo.api.gouv.fr/communes?" + new URLSearchParams({ nom: city, fields: "nom,centre", limit: "8" }),
        AbortSignal.any([signal, AbortSignal.timeout(2200)]));
      const exact = Array.isArray(data) ? data.filter((item) => isRecord(item) && words(text(item.nom)) === words(city)) : [];
      const point = exact.length === 1 ? exact[0]?.centre?.coordinates : undefined;
      if (Array.isArray(point) && point.length === 2 && point.every(Number.isFinite)) points.set(words(city), [point[0], point[1]]);
    } catch { /* A distance without two confirmed municipalities stays unknown. */ }
  }));
  const start = center && points.get(words(center));
  const rad = Math.PI / 180;
  for (const offer of offers) {
    if (offer.country && offer.country !== "France") continue;
    const end = offer.city && points.get(words(offer.city));
    if (!end) continue;
    if (offer.country === "France") offer.coordinates = { lon: end[0], lat: end[1] };
    if (!start) continue;
    const a = Math.sin((end[1] - start[1]) * rad / 2) ** 2 + Math.cos(start[1] * rad) *
      Math.cos(end[1] * rad) * Math.sin((end[0] - start[0]) * rad / 2) ** 2;
    offer.distanceKm = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  }
}

async function search(criteria: CareerCriteria): Promise<CareerResults> {
  const signal = AbortSignal.timeout(19_000);
  let notice: string | undefined;
  const found = await tavily(criteria, signal).catch((error: unknown) => {
    notice = error instanceof CareerError ? error.message : "Tavily ne répond pas.";
    return [];
  });
  const leads: CareerLead[] = [];
  const targets = new Map<string, URL>();
  for (const item of found) {
    if (!isRecord(item)) continue;
    const url = httpsUrl(item.url), title = text(item.title, 180);
    if (!url || !title) continue;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (key.startsWith("utm_")) url.searchParams.delete(key);
    const ref = identity(url);
    if (ref) {
      const key = ref.kind + ":" + ref.board + ":" + ref.id;
      if (!targets.has(key) && targets.size < 8) targets.set(key, url);
    }
    if (!leads.some((lead) => lead.url === url.href)) leads.push({ title, url: url.href, source: url.hostname });
  }
  const validated = await Promise.all([...targets.values()].map((url) => verify(url, signal)));
  if (!validated.some((offer) => offer && !matchOpportunity(offer, { ...criteria, radius: undefined }).excluded)) {
    const direct = await boardCandidates(criteria, signal);
    for (const offer of await Promise.all(direct.map((url) => verify(url, signal)))) validated.push(offer);
  }
  const offers = [...new Map(validated.filter((offer): offer is Opportunity => !!offer).map((offer) => [offer.id, offer])).values()];
  await resolveLocations(offers, criteria, signal);
  const ranked = offers.map((offer) => ({ offer, match: matchOpportunity(offer, criteria) }))
    .filter(({ match }) => !match.excluded).sort((a, b) => b.match.score - a.match.score).map(({ offer }) => offer);
  const foundIds = new Set(offers.map(({ id }) => id));
  return { offers: ranked, leads: leads.filter(({ url }) => {
    const ref = identity(new URL(url));
    return !ref || !foundIds.has(ref.kind + ":" + ref.board + ":" + ref.id);
  }).slice(0, 10), notice: notice && notice + " Les tableaux publics accessibles ont aussi été consultés." };
}

const cache = new Map<string, { result: Promise<CareerResults>; expires: number }>();
export function searchCareerOpportunities(criteria: CareerCriteria) {
  const key = JSON.stringify(Object.entries(criteria).sort(([a], [b]) => a.localeCompare(b)));
  const existing = cache.get(key);
  if (existing && existing.expires > Date.now()) return existing.result;
  if (cache.size >= 80) cache.delete(cache.keys().next().value!);
  const result = search(criteria);
  cache.set(key, { result, expires: Date.now() + 5 * 60_000 });
  void result.catch(() => { if (cache.get(key)?.result === result) cache.delete(key); });
  return result;
}
