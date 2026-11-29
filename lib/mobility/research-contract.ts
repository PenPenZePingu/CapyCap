import type { SourceKind } from "./official-sources";

export type OfficialSource = { url: string; title: string; kind: SourceKind; institutionMatch: boolean };
export type ResearchItem = { topic: "immigration" | "institution" | "other"; text: string; source: number };
export type MobilityContact = { service: string; source: number; email?: string; phone?: string; address?: string };
export type MobilityResearch = {
  sources: OfficialSource[]; items: ResearchItem[]; contacts?: MobilityContact[]; checkedAt: string;
  notice?: string; suggested?: OfficialSource[];
};

export const officialChecklistQuestion = "Quelles démarches officielles, pièces, conditions de séjour et contacts dois-je vérifier pour ce dossier ?";
export const officialContactsQuestion = "Qui contacter pour mon dossier ? Cherche le service des visas ou le consulat et le service international de mon établissement, avec leurs coordonnées publiques.";
export const sourceNames: Record<SourceKind, string> = {
  authority: "Autorité publique",
  consular: "Conseils consulaires",
  university: "Établissement",
  programme: "Programme public",
};
