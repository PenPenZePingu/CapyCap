import { isCountryCode } from "../mobility/countries";
import { mobilityTypes, type MobilityProfile } from "../mobility/profile";
import { getMobilityProgress } from "../mobility/progress";
import type { MobilityPlan } from "../mobility/storage";
import { getCopy } from "../i18n/translate";
import type { Locale } from "../i18n/locale";
import { isRecord } from "./contract";

export type ProjectSummary = {
  destination: string;
  type: MobilityProfile["type"];
  done: number;
  total: number;
};

const names = { fr: new Intl.DisplayNames("fr", { type: "region" }), en: new Intl.DisplayNames("en", { type: "region" }) };

export function summarizeProject(plan: MobilityPlan | null): ProjectSummary | null {
  if (!plan) return null;
  const { done, total } = getMobilityProgress(plan);
  return { destination: plan.profile.destination, type: plan.profile.type, done, total };
}

export function readProjectSummary(value: unknown): ProjectSummary | null {
  if (!isRecord(value)) return null;
  const { destination, type, done, total } = value;
  if (
    !isCountryCode(destination) || typeof type !== "string" || !Object.hasOwn(mobilityTypes, type) ||
    typeof done !== "number" || !Number.isInteger(done) ||
    typeof total !== "number" || !Number.isInteger(total) || total < 1 || total > 100 ||
    done < 0 || done > total
  ) return null;

  return { destination, type: type as MobilityProfile["type"], done, total };
}

export function isChecklistProgressQuestion(question: string) {
  const text = question.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const checklist = /\b(check[\s-]?list|taches?|cases?|tasks?|items?)\b/.test(text);
  const project = /\b(dossier|projet|mobilite|project|mobility)\b/.test(text);
  const progress = /\b(ou en suis|ou j.en suis|avanc\w*|progress\w*|statut|etat|status|how am i doing|how far)\b/.test(text);
  const count = /\b(reste\w*|restant\w*|combien|accompli\w*|termine\w*|remaining|left|how many|completed)\b/.test(text);
  return (checklist && (progress || count)) || (project && progress) || /\b(ma progression|mon avancement|my progress)\b/.test(text);
}

export function projectDescription(project: ProjectSummary, locale: Locale = "fr") {
  const name = names[locale].of(project.destination);
  if (locale === "en") return getCopy(locale)(mobilityTypes[project.type]) + " · " + name +
    "\n" + project.done + " of " + project.total + " tasks checked off.";
  return mobilityTypes[project.type] + " · " + name +
    "\n" + project.done + " sur " + project.total + " tâches cochées.";
}

export function checklistReply(project: ProjectSummary | null, locale: Locale = "fr") {
  if (locale === "en") {
    if (!project) return "I can’t see a mobility plan saved in this browser. You can start one in International Mobility.";
    const left = project.total - project.done;
    const next = left === 0 ? "You’ve checked off every task!" : left === 1 ? "One task left to check off." : left + " tasks left to check off.";
    return projectDescription(project, locale) + " " + next;
  }
  if (!project) return "Je ne vois aucun dossier de mobilité enregistré dans ce navigateur. Tu peux en préparer un dans la rubrique Mobilité.";

  const remaining = project.total - project.done;
  const next = remaining === 0
    ? "Toutes les tâches de ta checklist sont cochées."
    : remaining === 1 ? "Il reste 1 tâche à cocher." : "Il reste " + remaining + " tâches à cocher.";
  return projectDescription(project) + " " + next;
}
