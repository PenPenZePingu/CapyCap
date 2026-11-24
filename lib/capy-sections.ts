import { resolveCapyAsset, type CapyRole } from "./capy-assets";

type Accent = "lime" | "lavender" | "orange" | "pink" | "cream";

type SectionArtwork = {
  role: CapyRole;
  accent: Accent;
  width: "narrow" | "medium" | "wide";
  futureRole?: CapyRole;
};

const artwork: Record<string, SectionArtwork> = {
  logement: { role: "logement", accent: "pink", width: "wide" },
  emploi: { role: "professionnel", accent: "lime", width: "medium" },
  formations: { role: "studieux", accent: "lavender", width: "narrow" },
  demarches: { role: "administratif", accent: "cream", width: "narrow" },
  aides: { role: "finances", accent: "orange", width: "medium" },
  mobilite: { role: "voyageur", accent: "lavender", width: "wide" },
  candidatures: { role: "professionnel", accent: "pink", width: "medium" },
  evenements: { role: "evenements", accent: "lime", width: "wide", futureRole: "explorateur" },
  agents: { role: "classique", accent: "cream", width: "narrow", futureRole: "creatif" },
};

export function sectionArtwork(slug: string): SectionArtwork {
  const design: SectionArtwork = Object.hasOwn(artwork, slug)
    ? artwork[slug]
    : { role: "classique", accent: "cream", width: "medium" };
  const future = design.futureRole;
  return future && !resolveCapyAsset(future).fallback ? { ...design, role: future } : design;
}
