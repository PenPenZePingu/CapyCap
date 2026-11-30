import { isRecord } from "../cappy-chat/contract";
import { normalizeText, type Deadline } from "../career/dates";
import { moneyCents, today, validDate } from "../student-support/budget";

export const eventsPath = "/rubriques/evenements";
export const eventsWatchHref = eventsPath + "?mode=veille#events-search";
export const eventTypes = ["Culture", "Sport", "Vie citoyenne et politique", "Carrière", "Vie étudiante", "Sciences et technologie", "Loisirs", "Autre"] as const;
export type EventType = typeof eventTypes[number];
export type EventCriteria = { city: string; type?: EventType; from?: string; to?: string; maxPrice?: string; keywords?: string };
export type EventListing = {
  id: string; title: string; url: string; source: string; city: string; venue?: string;
  type: EventType; start: string; end?: string; cents?: number; fromPrice?: boolean; deadline?: Deadline;
  description?: string;
  availability?: { from: string; to: string };
};
export type EventResults = { criteria: EventCriteria; listings: EventListing[]; notice?: string };
export type SavedEvent = { listing: EventListing; favorite: boolean; attending: boolean };
export const eventAnchor = (id: string) => "event-" + id;

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, max) : "";
}

export function dateAfter(date: string, days: number) {
  const next = new Date(date + "T00:00:00Z");
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function readEventCriteria(input: unknown): EventCriteria | undefined {
  if (!isRecord(input)) return;
  const city = text(input.city, 100);
  const keywords = text(input.keywords, 120);
  if (!city || !/\p{L}/u.test(city) || [city, keywords].some((value) =>
    /https?:|www\.|@|\bsite\s*:|\b0[1-9](?:[ .-]?\d{2}){4}\b/i.test(value))) return;
  if (input.type && !eventTypes.includes(input.type as EventType)) return;
  const from = text(input.from, 12);
  const to = text(input.to, 12);
  const maxPrice = text(input.maxPrice, 12);
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && to < from) ||
    (maxPrice && moneyCents(maxPrice) === null)) return;
  return { city, ...(input.type ? { type: input.type as EventType } : {}),
    ...(from ? { from } : {}), ...(to ? { to } : {}), ...(maxPrice ? { maxPrice } : {}), ...(keywords ? { keywords } : {}) };
}

export function eventWindow(criteria: EventCriteria, now = today()) {
  const from = criteria.from && criteria.from > now ? criteria.from : now;
  return { from, to: criteria.to || dateAfter(from, 30) };
}

export function eventMatches(event: EventListing, criteria: EventCriteria, now = today()) {
  const { from, to } = eventWindow(criteria, now);
  const cap = criteria.maxPrice ? moneyCents(criteria.maxPrice) : null;
  return from <= to && event.start <= to && (event.end ?? event.start) >= from &&
    normalizeText(event.city) === normalizeText(criteria.city) &&
    (!criteria.type || criteria.type === event.type) &&
    (cap === null || (event.cents !== undefined && event.cents <= cap));
}

export const eventDate = (value: string, locale = "fr-FR") => new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(value));
