import { getCopy } from "../i18n/translate";
import type { Locale } from "../i18n/locale";
import { normalizeText } from "../career/dates";
import { eventDate, eventsPath, type EventCriteria, type EventResults } from "./contract";

const snapshotKey = "capycap:events-search";

export function readEventResults(): EventResults | undefined {
  try {
    const saved = sessionStorage.getItem(snapshotKey);
    if (saved) return JSON.parse(saved) as EventResults;
  } catch { /* The search still runs when browser storage is unavailable. */ }
}

export async function eventApi<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/events", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  });
  const data = await response.json().catch(() => undefined);
  if (!response.ok) throw new EventRequestError(response.status, data?.error || "La recherche d’événements est indisponible.");
  return data as T;
}

export class EventRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function searchEventList(criteria: EventCriteria, signal?: AbortSignal) {
  const result = await eventApi<EventResults>({ action: "search", criteria }, signal);
  try { sessionStorage.setItem(snapshotKey, JSON.stringify(result)); } catch { /* Keep the current results visible. */ }
  return result;
}

export async function eventCriteriaFromChat(question: string, criteria?: Partial<EventCriteria>, signal?: AbortSignal) {
  const answer = await eventApi<{ criteria: EventCriteria }>({ action: "interpret", question, criteria }, signal);
  return answer.criteria;
}

export function eventSearchQuestion(question: string) {
  const text = normalizeText(question);
  return /\b(?:cherche\w*|trouv\w*|propos\w*|recherche\w*|y a.t.il|quels?|quelles?|montre\w*|je veux|je voudrais|j.aimerais|find|look for|search|suggest|show)\b/.test(text) &&
    /\b(?:evenements?|sorties?|concerts?|expositions?|festivals?|conferences?|spectacles?|tournois?|debats? publics?|events?|exhibitions?|gigs?)\b/.test(text);
}

export function eventSearchReply(result: EventResults, locale: Locale = "fr") {
  const t = getCopy(locale);
  const items = result.listings.slice(0, 4).map((event) => "- " + event.title + " · " + eventDate(event.start, t.formatLocale));
  const unit = t(result.listings.length === 1 ? "événement" : "événements");
  const summary = items.length
    ? t(`J’ai trouvé ${result.listings.length} ${unit} à ${result.criteria.city}.`) + "\n\n" + items.join("\n")
    : t(`Je n’ai pas pu confirmer d’événement à ${result.criteria.city} avec ces critères.`);
  return t("Recherche d’événements") + "\n\n" + summary + (result.notice ? "\n\n" + t(result.notice) : "");
}

export const eventResultsHref = eventsPath + "#events-results";
