import type { SourceKind } from "./official-sources";

export type OfficialSource = { url: string; title: string; kind: SourceKind; institutionMatch: boolean };
export type ResearchItem = { topic: "immigration" | "institution" | "other"; text: string; source: number };
export type MobilityResearch = { sources: OfficialSource[]; items: ResearchItem[]; checkedAt: string; notice?: string; suggested?: OfficialSource[] };

export const officialChecklistQuestion = "Quelles démarches officielles, pièces à préparer et conditions de séjour dois-je vérifier pour ce dossier ?";
export const sourceNames: Record<SourceKind, string> = {
  authority: "Autorité publique",
  consular: "Conseils consulaires",
  university: "Établissement",
  programme: "Programme public",
};
