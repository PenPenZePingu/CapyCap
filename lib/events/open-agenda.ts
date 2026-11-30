import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { extractDeadline } from "../career/dates";
import { officialUrl } from "../mobility/official-sources";
import { validDate } from "../student-support/budget";
import { dateAfter, eventMatches, eventWindow, type EventCriteria, type EventListing, type EventType } from "./contract";
import { currency, eventId, fold } from "./source";

const endpoint = "https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records";
const fields = "canonicalurl,title_fr,description_fr,longdescription_fr,conditions_fr,keywords_fr,daterange_fr,firstdate_begin,lastdate_end,timings,location_name,location_city,status,originagenda_title,category";
const pageSize = 100;

const topics: [EventType, RegExp][] = [
  ["Sport", /\b(?:sport\w*|tournoi\w*|football|basket|escalade|running|randonne\w*|cyclisme|athletisme|natation)\b/],
  ["Carrière", /\b(?:recrutement|job dating|carriere|entrepreneu\w*|forum des metiers|offres? d emploi|creat\w* d entreprise)\b/],
  ["Vie étudiante", /\b(?:vie etudiante|campus|bde|portes ouvertes universitaires|etudiant\w*|crous)\b/],
  ["Vie citoyenne et politique", /\b(?:citoyen\w*|conseil municipal|election\w*|debat public|politique|solidarite\w*|civiqu\w*)\b/],
  ["Sciences et technologie", /\b(?:scien\w*|astronomie|robot\w*|hackathon|numerique|informatique|technolog\w*)\b/],
  ["Culture", /\b(?:concert\w*|musiqu\w*|expo\w*|spectacle\w*|theatre|cinema|musee\w*|photogra\w*|festival\w*|patrimoine|danse|jazz|lecture\w*|choral\w*|cultu\w*|galerie\w*)\b/],
  ["Loisirs", /\b(?:jeux?|echecs|loisirs?|cuisine|brocante|vide.grenier|atelier creatif)\b/],
];

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/<[^>]*>/gu, " ").replace(/\s+/gu, " ").trim().slice(0, max) : "";
}

function decoded(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value) as unknown; } catch { return undefined; }
}

function calendarDay(value: unknown) {
  const day = typeof value === "string" ? value.slice(0, 10) : "";
  return validDate(day) ? day : undefined;
}

function schedule(record: Record<string, unknown>, from: string, to: string) {
  const timings = decoded(record.timings);
  if (Array.isArray(timings) && timings.length) {
    const slots = timings.flatMap((slot) => {
      if (!isRecord(slot)) return [];
      const start = calendarDay(slot.begin);
      const last = calendarDay(slot.end);
      const end = last && start && last >= start ? last : start;
      return start && end && start <= to && end >= from ? [{ start, end }] : [];
    });
    return slots.sort((a, b) => a.start.localeCompare(b.start))[0];
  }
  const start = calendarDay(record.firstdate_begin);
  const end = calendarDay(record.lastdate_end);
  // Without detailed sessions, a broad date range cannot confirm a particular day.
  return start && end === start && from <= start && start <= to ? { start, end } : undefined;
}

function listingPrice(conditions: string) {
  const terms = fold(conditions);
  const amounts = currency(terms);
  const freeLabel = /\b(?:gratuit(?:s|e|es)?|entree libre)\b/.test(terms) || /^(?:tarif(?: unique)?\s*:\s*)?0(?:[,.]00)?\s*(?:€|eur)$/.test(terms);
  const conditionalFree = /\b(?:payant\w*|participation libre|tarif reduit|parking|vestiaire|gratuit\w* pour|reserve\w* aux|sous conditions|moins de|enfants|adherents)\b/.test(terms);
  if (freeLabel && !conditionalFree && amounts.every((amount) => amount === 0)) return { cents: 0 };
  const fromPrice = /\b(?:a partir de|des \d|de \d+(?:[,.]\d+)?\s*€ a)\b/.test(terms);
  const minimum = Math.min(...amounts);
  if (minimum > 0 && Number.isFinite(minimum) && (fromPrice || amounts.length === 1) && !/\b(?:don|adhesion|parking|vestiaire)\b/.test(terms)) {
    return { cents: minimum, fromPrice };
  }
  return {};
}

function listingDeadline(source: string, link: string, end: string) {
  const published = /\b(?:inscriptions?|r[ée]servation[s]?|billetterie)\b[^.!?]{0,40}?\b(?:jusqu['’]au|au plus tard le|avant le|cl[ôo]ture le)\s+([^.!?]{4,75})/iu.exec(source);
  if (!published) return;
  const parsed = extractDeadline("Date limite : " + published[1], link);
  if (parsed?.date && parsed.date <= end) return { ...parsed, evidence: published[0] };
}

function readListing(raw: unknown, criteria: EventCriteria, now: string): EventListing | undefined {
  if (!isRecord(raw)) return;
  const url = officialUrl(raw.canonicalurl);
  const title = text(raw.title_fr, 160);
  const city = text(raw.location_city, 100);
  const status = decoded(raw.status);
  if (!url || url.hostname !== "openagenda.com" || !title || fold(city) !== fold(criteria.city) ||
    (isRecord(status) && status.id !== 1)) return;
  const { from, to } = eventWindow(criteria, now);
  const dates = schedule(raw, from, to);
  if (!dates) return;
  const { start, end } = dates;
  const firstDate = calendarDay(raw.firstdate_begin);
  const lastDate = calendarDay(raw.lastdate_end);
  const availableFrom = firstDate && firstDate > now ? firstDate : now;
  const availability = lastDate && lastDate > availableFrom && availableFrom <= start && lastDate >= end
    ? { from: availableFrom, to: lastDate } : undefined;
  const description = text(raw.description_fr, 300);
  const longDescription = text(raw.longdescription_fr, 4000);
  const conditions = text(raw.conditions_fr, 700);
  const source = text(raw.originagenda_title, 75);
  const keywords = Array.isArray(raw.keywords_fr) ? raw.keywords_fr.filter((item) => typeof item === "string").join(" ") : "";
  const details = fold([title, description, keywords, text(raw.category, 120), text(raw.location_name, 100), source].join(" "));
  const type = topics.find(([, pattern]) => pattern.test(details))?.[0] ?? "Autre";
  const words = fold(criteria.keywords ?? "").match(/[\p{L}\p{N}]+/gu)?.filter((word) => word.length >= 3) ?? [];
  if (!words.every((word) => details.includes(word) || fold(longDescription).includes(word))) return;
  const listing: EventListing = {
    id: eventId(title, city, firstDate ?? start), title, city, start, end, type, url: url.href, availability,
    source: source ? "OpenAgenda · " + source : "OpenAgenda", venue: text(raw.location_name, 130) || undefined,
    description: description || undefined, ...listingPrice(conditions),
    deadline: listingDeadline(conditions + " " + longDescription, url.href, availability?.to ?? end),
  };
  return eventMatches(listing, criteria, now) ? listing : undefined;
}

export async function searchOpenAgenda(criteria: EventCriteria, now: string, signal: AbortSignal) {
  // Keep the city inside a single ODSQL string literal.
  if (!/^[\p{L}\p{M}\p{N} .’'()-]+$/u.test(criteria.city)) return [];
  const { from, to } = eventWindow(criteria, now);
  const window = `lastdate_end >= date'${dateAfter(from, -1)}' AND firstdate_begin < date'${dateAfter(to, 1)}'`;
  const query = new URLSearchParams({
    select: fields, where: `search(location_city, ${JSON.stringify(criteria.city)}) AND ${window}`,
    order_by: "lastdate_end ASC", limit: String(pageSize),
  });
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(8000)]);
  async function fetchPage(offset: number) {
    query.set("offset", String(offset));
    const response = await fetch(endpoint + "?" + query, {
      cache: "no-store", signal: AbortSignal.any([deadline, AbortSignal.timeout(3800)]), redirect: "error",
    });
    if (!response.ok) throw new Error("OpenAgenda est indisponible.");
    const page: unknown = await response.json();
    if (!isRecord(page) || !Array.isArray(page.results)) throw new Error("Réponse OpenAgenda invalide.");
    return { rows: page.results, total: typeof page.total_count === "number" ? page.total_count : 0 };
  }
  const first = await fetchPage(0).catch((error: unknown) => {
    if (deadline.aborted) throw error;
    return fetchPage(0);
  });
  const matches = new Map<string, EventListing>();
  function collect(rows: unknown[]) {
    for (const row of rows) {
      const event = readListing(row, criteria, now);
      if (event) matches.set(event.id, event);
    }
  }
  collect(first.rows);
  if (matches.size < 12 && first.total > pageSize) {
    const second = await fetchPage(pageSize).catch(() => undefined);
    if (second) collect(second.rows);
  }
  return [...matches.values()].sort((a, b) => a.start.localeCompare(b.start)).slice(0, 24);
}
