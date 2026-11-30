import { dateAfter, eventTypes, type EventListing } from "../events/contract";
import { validDate } from "../student-support/budget";

export const planningCategories = ["Cours", "Travail", "Révisions", "Rendez-vous", "Personnel", ...eventTypes] as const;
export type PlanningCategory = typeof planningCategories[number];
export type DateRange = { from: string; to: string };
export type PlanningDraft = {
  title: string; category: PlanningCategory; startDate: string; endDate: string;
  startTime: string; endTime: string; remind: boolean;
};
export type PlanningItem = PlanningDraft & { id: string; event?: { id: string; dates: DateRange } };
export const planningId = (eventId: string) => "event:" + eventId;
export const planningHref = (date: string) => "/?planning=" + date + "#planning";

export function eventDates(event: EventListing): DateRange {
  return event.availability ?? { from: event.start, to: event.end ?? event.start };
}

export function timeMinutes(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export function minuteLabel(value: number) {
  return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
}

export function localToday(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

export function weekStart(day: string) {
  const weekday = new Date(day + "T00:00:00Z").getUTCDay();
  return dateAfter(day, -(weekday + 6) % 7);
}

export function validPlanningDraft(item: PlanningDraft, dates?: DateRange) {
  return Boolean(item.title.trim() && item.title.length <= 160 &&
    planningCategories.includes(item.category) && validDate(item.startDate) && validDate(item.endDate) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(item.startTime) && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.endTime) &&
    item.startDate + "T" + item.startTime < item.endDate + "T" + item.endTime &&
    (!dates || (item.startDate >= dates.from && item.endDate <= dates.to)));
}

export function newPlanningDraft(day: string, hour = 9): PlanningDraft {
  const start = Math.min(23, Math.max(0, hour));
  return { title: "", category: "Autre", startDate: day, endDate: day,
    startTime: minuteLabel(start * 60), endTime: start === 23 ? "23:59" : minuteLabel((start + 1) * 60), remind: false };
}

export function eventDraft(event: EventListing): PlanningDraft {
  return { ...newPlanningDraft(event.start), title: event.title, category: event.type, startTime: "", endTime: "" };
}

export function intervalsForDay(items: PlanningItem[], day: string) {
  const intervals = items.filter((item) => item.startDate <= day && day <= item.endDate)
    .map((item) => ({ item, start: item.startDate === day ? timeMinutes(item.startTime) : 0,
      end: item.endDate === day ? timeMinutes(item.endTime) : 24 * 60 }))
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const result: { item: PlanningItem; start: number; end: number; column: number; width: number }[] = [];
  let columns: number[] = [];
  let groupStart = 0;
  let groupEnd = 0;
  function finishGroup() {
    for (let i = groupStart; i < result.length; i++) result[i].width = columns.length;
  }
  for (const segment of intervals) {
    if (segment.start >= groupEnd) {
      finishGroup();
      columns = [];
      groupStart = result.length;
      groupEnd = 0;
    }
    const available = columns.findIndex((end) => end <= segment.start);
    const column = available < 0 ? columns.length : available;
    columns[column] = segment.end;
    groupEnd = Math.max(groupEnd, segment.end);
    result.push({ ...segment, column, width: 1 });
  }
  finishGroup();
  return result;
}
