"use client";

import { normalizeText } from "../career/dates";
import { eventDate } from "../events/contract";
import { updateSupport } from "../student-support/store";
import { cancelledPlanning, explicitPlanning, looksLikePlanning, maxPlanningTurns, planningFollowUp } from "./chat-contract";
import { localToday, validPlanningDraft, type PlanningDraft, type PlanningItem } from "./contract";

type Pending = { messages: string[]; at: number };
type PlanningResponse = { intent: "other" } | { intent: "add"; items: PlanningDraft[] };
export type PlanningReply = { text: string; date?: string; saved?: boolean };
const pendingKey = "capycap:planning-chat:v1";
let fallback: Pending | undefined;
let running = false;

function readPending(): Pending | undefined {
  try {
    const value = sessionStorage.getItem(pendingKey);
    if (value) {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed?.messages) && parsed.messages.every((item: unknown) => typeof item === "string") &&
        typeof parsed.at === "number" && Date.now() - parsed.at < 30 * 60_000) return parsed as Pending;
    }
  } catch { /* A page-local conversation still works without session storage. */ }
  if (fallback && Date.now() - fallback.at < 30 * 60_000) return fallback;
}

function setPending(current: Pending | undefined) {
  fallback = current;
  try {
    if (current) sessionStorage.setItem(pendingKey, JSON.stringify(current));
    else sessionStorage.removeItem(pendingKey);
  } catch { /* Keep the current conversation while the page stays open. */ }
}

function fingerprint(item: PlanningDraft) {
  return [normalizeText(item.title).replace(/[^\p{L}\p{N}]+/gu, " ").trim(), item.startDate, item.startTime, item.endDate, item.endTime].join("\n");
}

function saveSlots(items: PlanningDraft[]) {
  let added = 0;
  const saved = updateSupport((state) => {
    const planning = { ...state.planning };
    const keys = new Set(Object.values(planning).map(fingerprint));
    for (const draft of items) {
      const key = fingerprint(draft);
      if (keys.has(key)) continue;
      const item: PlanningItem = { ...draft, id: crypto.randomUUID() };
      planning[item.id] = item;
      keys.add(key);
      added++;
    }
    return { ...state, planning };
  });
  return { saved, added };
}

function missingInformation(item: PlanningDraft) {
  const fields = [
    !item.title && "le nom de l’activité",
    !item.startDate && "le jour",
    !item.startTime && "l’heure de début",
    !item.endTime && "l’heure de fin",
  ].filter(Boolean);
  const title = item.title || "ce créneau";
  if (fields.length) return title + " · " + fields.join(", ");
  return title + " · une fin après le début, avec le jour de fin si le créneau passe minuit";
}

export async function answerPlanningChat(text: string, { direct = false, signal }: { direct?: boolean; signal?: AbortSignal } = {}): Promise<PlanningReply | undefined> {
  const question = text.trim();
  if (!question) return;
  const pending = readPending();
  if (pending && cancelledPlanning(question)) {
    setPending(undefined);
    return { text: "D’accord, j’annule cet ajout au planning." };
  }
  const continuing = Boolean(pending && (direct || planningFollowUp(question)) && !explicitPlanning(question));
  if (!continuing && !direct && !looksLikePlanning(question)) return;
  if (running) return { text: "Cappy termine déjà une demande de planning. Réessaie dans un instant." };
  running = true;
  try {
    const messages = [...(continuing ? pending?.messages ?? [] : []), question];
    if (messages.length > maxPlanningTurns) {
      setPending(undefined);
      return { text: "Redonne-moi les créneaux en un seul message, avec le jour et les heures de début et de fin." };
    }
    const response = await fetch("/api/planning", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ today: localToday(), messages }), signal,
    });
    const value = await response.json().catch(() => undefined) as PlanningResponse & { error?: string } | undefined;
    if (!response.ok || !value) throw new Error(value?.error ?? "Le chat du planning est indisponible.");
    if (value.intent === "other") {
      return direct || explicitPlanning(question)
        ? { text: "Donne-moi l’activité, son jour et ses heures de début et de fin. Par exemple « Boxe mardi de 10 h à 12 h »." } : undefined;
    }
    if (!Array.isArray(value.items) || !value.items.length) throw new Error("Cappy n’a pas pu lire ces créneaux.");
    const incomplete = value.items.filter((item) => !validPlanningDraft(item));
    if (incomplete.length) {
      setPending({ messages, at: Date.now() });
      return { text: "Il me manque ces informations pour compléter ton planning\n\n" +
        incomplete.map((item) => "- " + missingInformation(item)).join("\n") };
    }
    signal?.throwIfAborted();
    const { added, saved } = saveSlots(value.items);
    if (!saved) throw new Error("Le navigateur n’a pas pu enregistrer les créneaux du planning.");
    setPending(undefined);
    const ordered = [...value.items].sort((a, b) => (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime));
    const range = (item: PlanningDraft) => item.startDate === item.endDate
      ? eventDate(item.startDate) + ", de " + item.startTime + " à " + item.endTime
      : "du " + eventDate(item.startDate) + " à " + item.startTime + " au " + eventDate(item.endDate) + " à " + item.endTime;
    const details = ordered.map((item) => "- " + item.title + " · " + range(item) + (item.remind ? " · rappel" : "")).join("\n");
    const summary = added ? `${added} créneau${added > 1 ? "x ajoutés" : " ajouté"} au planning.` :
      "Ces créneaux figurent déjà dans ton planning.";
    return { text: summary + "\n\n" + details, date: ordered[0].startDate, saved: true };
  } finally { running = false; }
}
