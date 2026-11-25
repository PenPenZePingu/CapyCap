import type { ProfileField } from "./contract";
import { normalizeText } from "./dates";

const markers: [ProfileField, RegExp][] = [
  ["education", /^(formation|education|diplomes?)\b|\b(master|licence|bts|doctorat|bachelor|etudiant en)\b/],
  ["experience", /^(experiences? professionnelles?|experiences?|experience|stages?)\b|\bj.ai travaille\b|\bstage\b/],
  ["projects", /^(projets?|associations?|volunteering)\b|\bprojet (universitaire|de recherche)\b|\bben[eé]vole\b/],
  ["skills", /^(competences|skills|technologies)\b|\b(?:je maitrise|j.utilise)\b/],
  ["languages", /^(langues|languages)\b|\b(?:je parle|fluent in)\b/],
  ["certifications", /^(certifications|realisations|achievements)\b|\b(?:certifie|certificat)\b/],
  ["links", /^liens|^links|^https?:\/\//],
];

export function localProfileProposals(source: string) {
  const lines = source.split(/\n+|(?<=[.!?])\s+/).map((line) => line.trim()).filter(Boolean);
  const found: { field: ProfileField; quote: string }[] = [];
  let section: ProfileField | undefined;
  for (const line of lines) {
    const normalized = normalizeText(line);
    const field = markers.find(([, pattern]) => pattern.test(normalized))?.[0];
    const heading = /^(formation|education|diplomes?|experiences?( professionnelles?)?|stages?|projets?( et associations)?|associations?|competences|skills|langues|languages|certifications|realisations|liens|links)\s*:?$/.test(normalized);
    if (heading) { section = field; continue; }
    const category = field ?? section;
    if (category && line.length <= 350) found.push({ field: category, quote: line });
    if (found.length >= 25) break;
  }
  return found;
}
