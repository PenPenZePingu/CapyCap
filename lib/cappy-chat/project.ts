import { isCountryCode } from "../mobility/countries";
import { mobilityTypes, type MobilityProfile } from "../mobility/profile";
import { getMobilityProgress } from "../mobility/progress";
import type { MobilityPlan } from "../mobility/storage";
import { isRecord } from "./contract";

export type ProjectSummary = {
  destination: string;
  type: MobilityProfile["type"];
  done: number;
  total: number;
};

const names = new Intl.DisplayNames(["fr"], { type: "region" });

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
  const checklist = /\b(check[\s-]?list|taches?|cases?)\b/.test(text);
  const project = /\b(dossier|projet|mobilite)\b/.test(text);
  const progress = /\b(ou en suis|ou j.en suis|avanc\w*|progress\w*|statut|etat)\b/.test(text);
  const count = /\b(reste\w*|restant\w*|combien|accompli\w*|termine\w*)\b/.test(text);
  return (checklist && (progress || count)) || (project && progress) || /\b(ma progression|mon avancement)\b/.test(text);
}

export function projectDescription(project: ProjectSummary) {
  return mobilityTypes[project.type] + " · " + names.of(project.destination) +
    "\n" + project.done + " sur " + project.total + " tâches cochées.";
}

export function checklistReply(project: ProjectSummary | null) {
  if (!project) return "Je ne vois aucun dossier de mobilité enregistré dans ce navigateur. Tu peux en préparer un dans la rubrique Mobilité.";

  const remaining = project.total - project.done;
  const next = remaining === 0
    ? "Toutes les tâches de ta checklist sont cochées."
    : remaining === 1 ? "Il reste 1 tâche à cocher." : "Il reste " + remaining + " tâches à cocher.";
  return projectDescription(project) + " " + next;
}
