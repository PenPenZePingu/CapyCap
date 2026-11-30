export type Deadline = {
  date?: string;
  time?: string;
  zone?: string;
  origin: "source" | "manual";
  evidence?: string;
  url?: string;
};

const months = [
  "janvier january jan", "fevrier february feb", "mars march mar", "avril april apr",
  "mai may", "juin june jun", "juillet july jul", "aout august aug",
  "septembre september sep", "octobre october oct", "novembre november nov", "decembre december dec",
];
const monthNames = new Map(months.flatMap((names, index) => names.split(" ").map((name) => [name, index + 1] as const)));

export function isoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

export function normalizeText(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function day(year: string, month: number | undefined, date: string) {
  if (!month) return;
  const value = [year, String(month).padStart(2, "0"), date.padStart(2, "0")].join("-");
  return isoDate(value) ? value : undefined;
}

const deadlineLabel = /date limite(?: de (?:candidature|d[ée]p[ôo]t))?|cl[ôo]ture des candidatures|postul(?:er|ez) (?:avant|au plus tard)|candidatures? (?:\S+ ){0,3}(?:avant le|au plus tard le)|closing date|application deadline|applications? (?:must be )?(?:submitted |received )?by|apply (?:by|before)|deadline (?:to apply|for applications)|\bdeadline\s*:/gi;

export function extractDeadline(text: string, url: string): Deadline | undefined {
  const candidates = [...text.matchAll(deadlineLabel)].flatMap((label) => {
    const tail = text.slice(label.index! + label[0].length, label.index! + label[0].length + 95)
      .replace(/^(?:\s|:|–|—|le\b|by\b)+/i, "");
    const signature = /^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}(?:[/.\-]\d{2,4})?|\d{1,2}(?:er|st|nd|rd|th)?\s+[\p{L}]+(?:\s+\d{4})?|[\p{L}]+\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)/iu.exec(tail)?.[0];
    if (!signature) return [];
    const canonical = normalizeText(signature);
    const fr = /^(\d{1,2})(?:er|st|nd|rd|th)? ([a-z]+) (\d{4})$/.exec(canonical);
    const en = /^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})$/.exec(canonical);
    const candidate = isoDate(canonical) ? canonical : fr ? day(fr[3], monthNames.get(fr[2]), fr[1]) :
      en ? day(en[3], monthNames.get(en[1]), en[2]) : undefined;
    const monthWord = /[a-z]+/.exec(canonical)?.[0];
    if (monthWord && !monthNames.has(monthWord) && !fr && !en && !isoDate(canonical)) return [];
    const timeText = /^\s*(?:[àa]|at|,)?\s*(\d{1,2})[:h](\d{2})\s*(AM|PM)?\s*(UTC(?:[+-]\d{1,2}(?::\d{2})?)?|GMT(?:[+-]\d{1,2}(?::\d{2})?)?|CEST|CET|EDT|EST|PDT|PST|CDT|CST|MDT|MST|BST|JST|Europe\/Paris|[A-Za-z]+\/[A-Za-z_]+)?/i.exec(tail.slice(signature.length));
    const suffix = timeText?.[3]?.toUpperCase();
    const hour = timeText ? (suffix ? Number(timeText[1]) % 12 + (suffix === "PM" ? 12 : 0) : Number(timeText[1])) : -1;
    const time = timeText && hour >= 0 && hour < 24 && Number(timeText[2]) < 60 ? String(hour).padStart(2, "0") + ":" + timeText[2] : undefined;
    const evidence = (label[0] + " " + signature + (timeText?.[0] ?? "")).replace(/\s+/g, " ").slice(0, 180);
    return [{ date: candidate, time, zone: time ? timeText?.[4]?.trim() : undefined, origin: "source" as const, evidence, url }];
  });
  if (!candidates.length) return;
  const first = candidates[0];
  if (candidates.some((value) => value.date !== first.date || (value.time && first.time && value.time !== first.time))) {
    return { origin: "source", evidence: candidates.map(({ evidence }) => evidence).slice(0, 3).join(" · "), url };
  }
  return candidates.find((value) => value.time) ?? first;
}

function zoneClock(now: Date, zone?: string) {
  const fixed = /^(?:UTC|GMT)([+-])(\d{1,2})(?::(\d{2}))?$/i.exec(zone ?? "");
  const abbreviations: Record<string, number> = { CET: 60, CEST: 120, UTC: 0, GMT: 0, EDT: -240, EST: -300, PDT: -420, PST: -480, CDT: -300, CST: -360, MDT: -360, MST: -420, BST: 60, JST: 540 };
  const offset = fixed ? (fixed[1] === "-" ? -1 : 1) * (Number(fixed[2]) * 60 + Number(fixed[3] ?? 0)) :
    abbreviations[zone?.toUpperCase() ?? ""];
  if (offset !== undefined) return new Date(now.getTime() + offset * 60_000).toISOString().slice(0, 16);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(now);
    const value = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return value.year + "-" + value.month + "-" + value.day + "T" + value.hour + ":" + value.minute;
  } catch { return zoneClock(now); }
}

export const dueGroups = ["En retard", "Aujourd’hui", "Demain", "Cette semaine", "Plus tard", "Sans deadline"] as const;

export function dueGroup(deadline?: Deadline, now = new Date()) {
  if (!deadline?.date || !isoDate(deadline.date)) return 5;
  const clock = zoneClock(now, deadline.zone);
  const today = clock.slice(0, 10);
  const delta = (Date.parse(deadline.date) - Date.parse(today)) / 86_400_000;
  if (delta < 0 || (delta === 0 && deadline.time && deadline.time < clock.slice(11))) return 0;
  if (delta === 0) return 1;
  if (delta === 1) return 2;
  const weekday = new Date(today).getUTCDay() || 7;
  return delta <= 7 - weekday ? 3 : 4;
}

export function describeDeadline(deadline?: Deadline, locale = "fr-FR") {
  if (!deadline) return "Date limite non renseignée";
  if (!deadline.date) return "Date à confirmer";
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(deadline.date)) +
    (deadline.time ? " · " + deadline.time : "") + (deadline.zone ? " " + deadline.zone : "");
}
