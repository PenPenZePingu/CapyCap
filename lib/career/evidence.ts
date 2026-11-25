import type { Opportunity } from "./contract";
import { extractDeadline, isoDate } from "./dates";

function amount(value: string) {
  const number = Number(value.replace(/[ .](?=\d{3}(?:\D|$))/g, "").replace(",", "."));
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

function salaryFrom(body: string): Opportunity["salary"] {
  const match = /(?:rémunération|gratification|salaire|salary|compensation)\s*:\s*(\d[\d ,.]*?)(?:\s*(?:à|–|-)\s*(\d[\d ,.]*?))?\s*(€|EUR|USD|GBP)\s*(?:\/\s*|par\s+|per\s+)(mois|month|an|year|heure|hour)\b/iu.exec(body);
  if (!match) return;
  const min = amount(match[1]), max = match[2] ? amount(match[2]) : undefined;
  if (!min || (max && max < min)) return;
  const period = /an|year/i.test(match[4]) ? "year" : /heure|hour/i.test(match[4]) ? "hour" : "month";
  return { min, max, currency: match[3] === "€" ? "EUR" : match[3].toUpperCase(), period };
}

export const requiredDocumentPatterns: [RegExp, string][] = [
  [/portfolio|book de travaux/i, "Préparer mon portfolio"], [/language certificate|certificat de langue|language proficiency certificate|certification linguistique/i, "Joindre un certificat de langue"],
  [/relevé de notes|(?:academic )?transcript/i, "Joindre mon relevé de notes"], [/letter of recommendation|lettre de recommandation/i, "Joindre une lettre de recommandation"],
  [/copie du diplôme|copy of (?:your )?degree/i, "Joindre une copie du diplôme"], [/attestation/i, "Joindre l’attestation demandée"],
  [/application form|formulaire/i, "Remplir le formulaire demandé"], [/online (?:assessment|test)|test en ligne/i, "Passer le test en ligne"],
  [/professional references|références professionnelles/i, "Réunir mes références"], [/cover letter|lettre de motivation/i, "Joindre une lettre de motivation"],
  [/\b(?:cv|résumé|resume)\b/i, "Joindre mon CV"],
];

export function readPostingFacts(description: string, url: string) {
  const lines = description.split("\n").map((line) => line.trim()).filter(Boolean);
  let section: "missions" | "skills" | undefined;
  const missions: string[] = [], skills: string[] = [];
  for (const line of lines) {
    const heading = line.replace(/^\d+[.)]\s+/, "").replace(/[:.]$/, "").trim();
    if (/^(missions|responsabilités|responsibilities|what you.ll do|what you will do|your role|your impact)$/i.test(heading)) { section = "missions"; continue; }
    if (/^(profil(?: recherché)?|qualifications|requirements|compétences|skills|what you.ll need|what you.ll bring to the role|about you)$/i.test(heading)) { section = "skills"; continue; }
    if (/^\d+[.)]\s+/.test(line) || /^(benefits|avantages|how to apply|candidature|about us|lieu|tools used)$/i.test(heading)) section = undefined;
    if (section) (section === "missions" ? missions : skills).push(line.slice(0, 220));
  }
  const requirements = requiredDocumentPatterns.flatMap(([pattern, title]) => {
    const evidence = lines.find((line, index) => pattern.test(line) &&
      (/\b(?:exigé|obligatoire|requi[st]|required|must|joindre|fournir|inclure|submit|provide|attach|include|upload|documents? demandés)\b/i.test(line) ||
       /^(documents demandés|pièces à fournir|required documents|documents to submit)\s*:?$/i.test(lines[index - 1] ?? "")) &&
      !/\b(?:optional|facultatif|not required|non requi[st]|atout)\b/i.test(line));
    return evidence ? [{ title, evidence: evidence.slice(0, 240) }] : [];
  });
  const findLabel = (pattern: RegExp) => lines.map((line) => pattern.exec(line)?.[1]).find(Boolean)?.slice(0, 150);
  const languageLine = findLabel(/^(?:langues?(?: requises?)?|(?:required )?languages?)\s*:\s*(.+)/i);
  const labeledLanguages = languageLine?.split(/[,;\/]/).map((language) => {
    if (/\b(anglais|english)\b/i.test(language)) return "Anglais";
    if (/\b(français|french)\b/i.test(language)) return "Français";
    return language.trim();
  }).filter(Boolean);
  const languages = [...new Set([...(labeledLanguages ?? []),
    /\b(?:fluen(?:t|cy) in English|English proficiency|maîtrise de l[’']anglais|anglais (?:courant|indispensable|requis))\b/i.test(description) ? "Anglais" : "",
    /\b(?:fluen(?:t|cy) in French|French proficiency|maîtrise du français|français (?:courant|indispensable|requis))\b/i.test(description) ? "Français" : "",
  ].filter(Boolean))];
  const duration = /\b(?:durée(?: du stage)?|duration)\s*:\s*(\d{1,2})\s*(?:mois|months?)\b/i.exec(description)?.[1] ??
    /\b(\d{1,2})[- ]month internship\b|\bstage de (\d{1,2}) mois\b/i.exec(description)?.filter(Boolean)[1];
  const start = findLabel(/^(?:date de début|start date)\s*:\s*(\d{4}-\d{2}-\d{2})\b/i);
  return {
    missions: missions.slice(0, 5), skills: skills.slice(0, 6), requirements, salary: salaryFrom(description),
    duration: duration ? Number(duration) : undefined, start: start && isoDate(start) ? start : undefined,
    deadline: extractDeadline(description, url), languages: languages.length ? languages : undefined,
    education: findLabel(/^(?:niveau d’études|formation requise|education|degree required)\s*:\s*(.+)/i),
    experience: findLabel(/^(?:expérience requise|experience required)\s*:\s*(.+)/i),
    instructions: findLabel(/^(?:pour candidater|comment postuler|how to apply|instructions de candidature)\s*:\s*(.+)/i),
    hours: Number(findLabel(/^(?:heures par semaine|hours per week)\s*:\s*(\d{1,2})\b/i)) || undefined,
  };
}
