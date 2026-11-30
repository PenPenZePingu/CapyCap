import { dateAfter } from "../events/contract";
import { normalizeText } from "../career/dates";
import { planningCategories, type PlanningDraft } from "./contract";
import { validDate } from "../student-support/budget";
import { isRecord } from "../cappy-chat/contract";

export const maxPlanningTurns = 4;
export const maxPlanningItems = 8;
const calendarWords = /\b(?:planning|agenda|calendrier|empl(?:oi|ois) du temps|calendar|schedule|diary)\b/;
const actionWords = /\b(?:ajout\w*|inscri\w*|enregistr\w*|noter?|mets?|mettre|bloqu\w*|planifi\w*|program\w*|rappel(?:le|ler)|add|put|save|schedule|book|remind)\b/;
const otherAction = /\b(?:trouv\w*|cherch\w*|recherch\w*|recommande\w*|suggestions?|propos\w*|combien|est.ce que|peux.tu expliquer|quels?|quelles?|ou en suis.je|find|look for|search|recommend|suggest|where|why|what|how)\b/;
const weekdays = /\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|aujourd.hui|demain|apres.demain|ce (?:soir|matin|week.end)|cet apres.midi|sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow|tonight|this (?:morning|afternoon|weekend))\b/;
const months = /\b(?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|january|february|march|april|may|june|july|august|september|october|november|december)\b/;
const numericDate = /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?\b/;
const activities = /\b(?:boxe|resto|restaurant|sport|cours|entrainement|dentiste|medecin|reservation|anniversaire|entretien|rendez.vous|revisions?|rdv|diner|dejeuner|reunion|concert|cinema|match|fitness|yoga|piscine|travail|examen|boxing|dinner|lunch|meeting|appointment|gym|class|lecture|training|dentist|exam|concert|work)\b/;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

function folded(text: string) { return normalizeText(text).replace(/[’']/g, " "); }
function hasDate(text: string) {
  return weekdays.test(text) || numericDate.test(text) || months.test(text) ||
    /\bdans \w+ (?:jour|jours|semaine|semaines)\b|\b(?:le|du|au) \d{1,2}(?:er)?\b/.test(text);
}

export function explicitPlanning(text: string) {
  const value = folded(text).trim();
  return (calendarWords.test(value) && actionWords.test(value)) ||
    /^(?:cappy[ ,!]+)?(?:peux.tu |tu peux )?(?:planifie|programme|bloque|rappelle.moi|schedule|book|remind me)\b/.test(value);
}

export function looksLikePlanning(text: string) {
  const value = folded(text).trim();
  if (explicitPlanning(value)) return true;
  if (otherAction.test(value)) return false;
  const statedPlan = /\b(?:j ai|je vais|je dois|je serai|j irai|on a|on va|i have|i am going|i m going|i ll|we have|we are going)\b/.test(value);
  return (hasDate(value) && (statedPlan || activities.test(value) || statedTimes([value]).size >= 2)) ||
    (activities.test(value) && statedTimes([value]).size >= 2);
}

export function planningFollowUp(text: string) {
  const value = folded(text).trim();
  return !otherAction.test(value) && (hasDate(value) || statedTimes([value]).size > 0 ||
    /^(?:oui|non|pour|c est|le premier|le deuxieme|yes|no|for|it s|the first|the second)\b/.test(value));
}

export function cancelledPlanning(text: string) {
  return /^(?:annule(?: le planning| l ajout)?|laisse tomber|non merci|stop|cancel(?: the appointment)?|never mind|no thanks)[.!\s]*$/.test(folded(text).trim());
}

function statedTimes(messages: string[]) {
  const times = new Set<string>();
  function add(hour: string | undefined, minute = "00") {
    if (hour === undefined) return;
    const value = hour.padStart(2, "0") + ":" + minute;
    if (clock.test(value)) times.add(value);
  }
  for (const message of messages) {
    const text = folded(message).replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?\b/g, " ");
    for (const match of text.matchAll(/(?<!\d)(\d{1,2})\s*(?::\s*([0-5]\d)|h\s*([0-5]\d)?)(?!\d)/gu)) add(match[1], match[2] ?? match[3]);
    for (const match of text.matchAll(/(?<!\d)(\d{1,2})(?:\s*(?:h|:)\s*([0-5]\d)?)?\s*(?:[-–—]|\ba\b|\bau\b|\bto\b)\s*(\d{1,2})(?:\s*(?:h|:)\s*([0-5]\d)?)?(?!\d)/gu)) {
      add(match[1], match[2]);
      add(match[3], match[4]);
    }
    add(/^(?:(?:a|vers|jusqu a|debut(?: a)?|fin(?: a)?|until|at|ends? at)\s+)?(\d{1,2})[.!\s]*$/.exec(text.trim())?.[1]);
    for (const match of text.matchAll(/(?<!\d)(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\.?\b/g)) {
      add(String(Number(match[1]) % 12 + (match[3] === "p" ? 12 : 0)), match[2]);
    }
    if (/\b(?:midi|noon)\b/.test(text)) add("12");
    if (/\b(?:minuit|midnight)\b/.test(text)) add("0");
  }
  return times;
}

function fixedDay(messages: string[], today: string) {
  const days = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const dates = new Set<string>();
  const dayOfWeek = new Date(today + "T00:00:00Z").getUTCDay();
  for (const message of messages) {
    const text = folded(message);
    if (numericDate.test(text) || months.test(text) || /\b(?:prochain|prochaine|dernier|derniere|lendemain|semaine|week.end|next|last|day after tomorrow|dans \w+ jours?|(?:le|du|au) \d{1,2}(?:er)?)\b/.test(text)) return;
    for (const [word] of text.matchAll(/\b(?:dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi|aujourd.hui|apres.demain|demain|ce soir|ce matin|cet apres.midi|sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow|tonight|this (?:morning|afternoon|weekend))\b/g)) {
      const weekday = days.indexOf(word);
      const offset = weekday >= 0 ? (weekday - dayOfWeek + 7) % 7 : /^(?:demain|tomorrow)$/.test(word) ? 1 : word.startsWith("apres") ? 2 : 0;
      dates.add(dateAfter(today, offset));
    }
  }
  if (dates.size === 1) return dates.values().next().value;
}

export function checkedPlanningDrafts(value: unknown, messages: string[], today: string): PlanningDraft[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > maxPlanningItems || !value.every(isRecord)) return;
  const certainDay = fixedDay(messages, today);
  const times = statedTimes(messages);
  const dateGiven = messages.some((message) => hasDate(folded(message)));
  const reminderAsked = messages.some((message) => /\b(?:rappelle|rappeler|rappels?|rappelle.moi|remind|reminder)\b/.test(folded(message)));
  return value.map((raw): PlanningDraft => {
    const title = typeof raw.title === "string" ? raw.title.replace(/\s+/g, " ").trim().slice(0, 160) : "";
    const category = planningCategories.find((option) => option === raw.category) ?? "Autre";
    const startDate = dateGiven && typeof raw.startDate === "string" && validDate(raw.startDate) ? certainDay ?? raw.startDate : "";
    const endDate = startDate && typeof raw.endDate === "string" && validDate(raw.endDate) ? certainDay ?? raw.endDate : startDate;
    const startTime = typeof raw.startTime === "string" && times.has(raw.startTime) ? raw.startTime : "";
    const endTime = typeof raw.endTime === "string" && times.has(raw.endTime) ? raw.endTime : "";
    return { title, category, startDate, endDate, startTime, endTime, remind: reminderAsked && raw.remind === true };
  });
}
