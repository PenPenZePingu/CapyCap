import type { EventCriteria } from "../events/contract";
import type { Criteria } from "../housing/contract";
import { getWorkspace } from "../personal/workspace";
import type { CareerCriteria } from "./contract";
import { normalizeText } from "./dates";
import { confirmedFacts } from "./document";
import { isWatchFrequency, watchFrequencyLabel, watchKinds, type WatchFrequency, type WatchKind, type WatchView } from "./watch-contract";

export const watchEvent = "capycap:career-watch-changed";

export class WatchRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function watchApi<T>(body?: object, query = "", signal?: AbortSignal, kind: WatchKind = "career"): Promise<T> {
  const response = await fetch("/api/" + kind + "/watch" + query, {
    cache: "no-store", signal,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const value = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401) throw new WatchRequestError(401, "Ouvre ta session propriétaire pour gérer la veille.");
    throw new WatchRequestError(response.status, typeof value?.error === "string" ? value.error : "La veille est indisponible.");
  }
  return value as T;
}

export function watchKind(question: string): WatchKind | undefined {
  const text = normalizeText(question);
  const housing = /\b(?:logements?|immobili\w+|locations?|studios?|colocations?|appartements?|loyers?|housing|apartments?|flats?|flatshares?|rentals?)\b/.test(text);
  const career = /\b(?:stages?|emplois?|jobs?|alternances?|candidatures?|postes?|professionnelle?|carriere|cv|internships?|work-study|careers?|roles?|r[eé]sum[eé])\b/.test(text);
  const events = /\b(?:evenements?|concerts?|expositions?|festivals?|spectacles?|sorties?|salons?|events?|exhibitions?|gigs?)\b/.test(text);
  if (events && !housing) return "events";
  if (housing !== career && !events) return housing ? "housing" : "career";
}

export function watchCommand(question: string) {
  const text = normalizeText(question.trim()).replace(/[’']/g, " ");
  if (/\b(?:je ne veux plus|je veux arreter)\s+(?:de\s+|la\s+)veille\b/.test(text)) return "stop";
  if (/\b(?:ne|n)\s+(?:la\s+)?(?:desactive|arrete|coupe|suspends)\s+pas\b|\b(?:ne|n)\s+(?:veux|faut)\s+pas\b|\b(?:comment|pourquoi)\s+(?:la\s+)?(?:desactiver|arreter|stopper|activer|lancer)\b/.test(text)) return;
  if (/\bsans\s+(?:activer|lancer|demarrer)\b|\b(?:j ai|tu as|on a)\s+(?:lance|active|arrete|desactive)\b/.test(text)) return;
  if (/\b(?:don t|do not|how (?:do|can) i|how to|why)\b/.test(text)) return;
  const watch = /\b(?:veilles?|(?:search|housing|job|internship|event) alerts?|monitoring)\b|\ben (?:continu|arriere.plan)\b/.test(text) || Boolean(watchKind(text) && /\bsurveille[rz]?\b/.test(text));
  if (watch && /\b(?:desactive[rz]?|arrete[rz]?|suspends?|suspendre|stoppe[rz]?|coupe[rz]?|pause|disable|turn off|stop)\b/.test(text) ||
      /\b(?:arrete|stoppe)\s+de\s+chercher\s+(?:des?|les|un)\s+(?:stages?|emplois?|logements?|studios?|appartements?|evenements?|concerts?|sorties?)\b/.test(text)) return "stop";
  if (watch && /\b(?:active[rz]?|lance[rz]?|demarre[rz]?|configure[rz]?|programm\w*|cherche[rz]?|surveille[rz]?|enable|start|turn on|set up|create|fais|faire|cree[rz]?|mets?|veux|voudrais|souhaite)\b/.test(text)) return "setup";
}

export type WatchChatState = { pending?: { kind?: WatchKind; text: string; command: "setup" | "stop" } };
type Context = { kind?: WatchKind; housing?: Criteria; career?: CareerCriteria; events?: Partial<EventCriteria>; signal?: AbortSignal };
const names = { career: "stages et emplois", housing: "logement", events: "événements" };

function requestedFrequency(text: string): WatchFrequency | null | undefined {
  const normalized = normalizeText(text);
  if (/\b(?:toutes les heures|every hour)\b/.test(normalized)) return 60;
  const match = /(?:^|\b(?:toutes? les?|each|every|chaque|frequence(?: de)?)\s+)(\d+)\s*(min(?:ute)?s?|h(?:eure|our)?s?|jours?|days?)\b/.exec(normalized);
  if (!match) return;
  const minutes = Number(match[1]) * (match[2].startsWith("h") ? 60 : /^[jd]/.test(match[2]) ? 1440 : 1);
  return isWatchFrequency(minutes) ? minutes : null;
}

async function stop(kind: WatchKind, signal?: AbortSignal) {
  await watchApi({ action: "stop" }, "", signal, kind);
  window.dispatchEvent(new Event(watchEvent));
  return `Veille ${names[kind]} désactivée. Les annonces déjà trouvées restent consultables.`;
}

export async function answerWatchChat(question: string, state: WatchChatState, context: Context = {}) {
  const explicit = watchCommand(question);
  const pending = explicit ? undefined : state.pending;
  if (explicit) state.pending = undefined;
  if (!explicit && !pending) return;
  if (!explicit && /^(?:annule|laisse tomber|annuler|non merci|cancel|never mind|no thanks)[.!\s]*$/i.test(question.trim())) {
    state.pending = undefined;
    return "D’accord, je laisse la veille telle quelle.";
  }
  const command = explicit ?? pending!.command;
  const text = [pending?.text, question].filter(Boolean).join(". ").slice(-1500);
  let kind = watchKind(question) ?? pending?.kind ?? watchKind(text) ?? context.kind;
  if (command === "stop") {
    if (/\b(?:toutes? (?:les|mes) veilles|les deux veilles|both (?:search )?alerts|all (?:my )?(?:search )?alerts)\b/.test(normalizeText(question))) {
      const kinds = /les deux veilles|both (?:search )?alerts/.test(normalizeText(question)) ? ["career", "housing"] as const : watchKinds;
      await Promise.all(kinds.map((candidate) => stop(candidate, context.signal)));
      state.pending = undefined;
      return "Les veilles demandées sont désactivées. Les résultats restent consultables.";
    }
    if (!kind && !pending) {
      const statuses = await Promise.all(watchKinds.map(async (candidate) =>
        (await watchApi<WatchView>(undefined, "?summary=1", context.signal, candidate)).active ? candidate : undefined));
      const active = statuses.filter(Boolean);
      if (!active.length) return "Tes veilles sont déjà arrêtées. Les annonces restent consultables.";
      if (active.length === 1) kind = active[0];
    }
    if (kind) {
      const reply = await stop(kind, context.signal);
      state.pending = undefined;
      return reply;
    }
  }
  if (!kind) {
    state.pending = { text, command };
    return command === "stop" ? "Quelle veille veux-tu arrêter, logement, stages et emplois ou événements ?" :
      "Tu veux une veille logement, stages et emplois ou événements ?";
  }
  const statedFrequency = requestedFrequency(question);
  const frequency = statedFrequency === undefined ? requestedFrequency(text) : statedFrequency;
  if (frequency === null) {
    state.pending = { kind, text, command };
    return "Quelle fréquence veux-tu ? Je peux chercher toutes les 10 ou 30 minutes, ou toutes les 1, 2, 3, 6, 12 ou 24 heures.";
  }
  const mode = kind === "career" && /\b(?:mon|mes|my)\s+(?:profil(?:e)?|cv|parcours|competences|skills|resume)\b/i.test(normalizeText(text)) ? "profile" : "criteria";
  const workspace = mode === "profile" ? getWorkspace() : undefined;
  const cv = workspace && /\b(?:mon cv|my (?:cv|resume))\b/.test(normalizeText(text)) ? Object.values(workspace.documents)
    .filter((document) => document.kind === "cv").sort((a, b) => b.updated.localeCompare(a.updated))[0] : undefined;
  const evidence = workspace ? [
    ...confirmedFacts(workspace.profile).map(({ text }) => text),
    ...(cv?.draft.sections.filter(({ title }) => title.trim() && !/contact|coordonn|identit/i.test(title)).map(({ body }) => body) ?? []),
  ].join("\n").replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\+?\d[\d .()-]{8,}\d/gi, "").slice(0, 6500) : "";
  let started: WatchView;
  try {
    started = await watchApi<WatchView>({
      action: "chat-start", text, frequency, mode, evidence, criteria: context[kind],
    }, "", context.signal, kind);
  } catch (error) {
    if (!(error instanceof WatchRequestError) || error.status !== 400) throw error;
    state.pending = { kind, text, command };
    return error.message + " Tu peux me répondre ici.";
  }
  state.pending = undefined;
  window.dispatchEvent(new Event(watchEvent));
  let firstSearch = "";
  try {
    const result = await watchApi<WatchView & { outcome?: string }>({ action: "run" }, "", context.signal, kind);
    if (result.outcome === "done") {
      const added = result.runs[0]?.added ?? 0;
      firstSearch = result.runs[0]?.notice ? " " + result.runs[0].notice :
        kind !== "career" ? ` Première recherche terminée, ${added} résultat${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""}.` :
          ` Première recherche terminée, ${added} nouvelle${added > 1 ? "s" : ""} annonce${added > 1 ? "s" : ""}.`;
    }
    window.dispatchEvent(new Event(watchEvent));
  } catch { firstSearch = " La première recherche n’a pas pu se terminer."; }
  return `Veille ${names[kind]} activée, fréquence ${watchFrequencyLabel(started.frequency)}.` +
    firstSearch + (started.configured ? "" :
      " Le déclencheur automatique reste à configurer pour cet environnement.");
}
