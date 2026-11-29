import { isoDate, normalizeText, type Deadline } from "./dates";

export const careerOptions = {
  types: ["Stage", "Alternance", "Job étudiant", "CDD", "CDI", "Mission freelance", "VIE / VIA", "Volontariat", "Graduate programme", "Autre"],
  sector: ["Santé", "Environnement", "Agriculture et alimentation", "Biotechnologies", "Sciences et recherche", "Intelligence artificielle", "Informatique", "Data et statistiques", "Économie", "Finance", "Conseil", "Politiques publiques", "Relations internationales", "Développement international", "Communication", "Éducation", "Ingénierie", "Associations et ONG", "Institutions publiques", "Organisations internationales", "Autre"],
  mode: ["Télétravail intégral", "Hybride", "Présentiel"],
  workTime: ["Temps plein", "Temps partiel"],
} as const;

export const careerFields = {
  employer: "Employeur", country: "Pays", region: "Région", city: "Ville", area: "Zone géographique",
  radius: "Rayon maximal (km)", sector: "Secteur", mode: "Mode de travail", salary: "Rémunération minimale (€ / mois)",
  months: "Durée (mois)", start: "Date de début", published: "Publiée à partir du",
  education: "Niveau d’études", experience: "Expérience demandée", languages: "Langues",
  workTime: "Temps de travail", hours: "Heures par semaine", exclude: "Secteurs ou employeurs à exclure",
} as const;
export type CareerField = keyof typeof careerFields;
export type Keyword = { text: string; required: boolean };
export type CareerCriteria = Partial<Record<CareerField, string>> & {
  types?: string[]; keywords?: Keyword[]; strict?: CareerField[]; international?: boolean; mobility?: boolean;
};

export const profileFields = {
  name: "Nom", contact: "Coordonnées", education: "Formation et diplômes", experience: "Expériences et stages",
  projects: "Projets et associations", skills: "Compétences", languages: "Langues", certifications: "Certifications et réalisations", links: "Liens professionnels",
} as const;
export type ProfileField = keyof typeof profileFields;
export type CareerProfile = Partial<Record<ProfileField, string>>;

export type Opportunity = {
  id: string; title: string; employer: string; url: string; source: string; retrieved: string;
  description: string; missions: string[]; skills: string[]; requirements: { title: string; evidence: string }[];
  location?: string; city?: string; country?: string; region?: string; distanceKm?: number; type?: string; mode?: string;
  salary?: { min: number; max?: number; currency: string; period: "month" | "year" | "hour" };
  coordinates?: { lat: number; lon: number };
  duration?: number; start?: string; published?: string; deadline?: Deadline;
  sector?: string; education?: string; experience?: string; languages?: string[]; workTime?: string; hours?: number;
  instructions?: string;
};
export type CareerLead = { title: string; url: string; source: string };
export type CareerResults = { offers: Opportunity[]; leads: CareerLead[]; notice?: string };

export const careerStatuses = ["Offre enregistrée", "Candidature en préparation", "Prête à envoyer", "Envoyée",
  "Entretien", "En attente de réponse", "Acceptée", "Refusée", "Abandonnée"] as const;
export const ongoingCareerStatuses = new Set<string>(careerStatuses.slice(1, 6));

export function httpsUrl(input: unknown) {
  if (typeof input !== "string" || input.length > 2200) return;
  try {
    const url = new URL(input);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port) return url;
  } catch { /* Ignore invalid URLs. */ }
}

export function readCareerCriteria(input: unknown): CareerCriteria | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const result: CareerCriteria = {};
  for (const [key, value] of Object.entries(input)) {
    if (Object.hasOwn(careerFields, key) && typeof value === "string" && value.length <= 160) {
      if (value.trim()) result[key as CareerField] = value.trim();
    } else if (key === "types" && Array.isArray(value) && value.length <= 10 &&
      value.every((item) => typeof item === "string" && (careerOptions.types as readonly string[]).includes(item))) {
      result.types = [...new Set(value)];
    } else if (key === "keywords" && Array.isArray(value) && value.length <= 12 && value.every((item) =>
      item && typeof item.text === "string" && item.text.trim() && item.text.length <= 75 && typeof item.required === "boolean")) {
      result.keywords = [...new Map(value.map((item) => [normalizeText(item.text.trim()), { text: item.text.trim(), required: item.required }])).values()];
    } else if (key === "strict" && Array.isArray(value) && value.every((item) => typeof item === "string" && Object.hasOwn(careerFields, item))) {
      result.strict = [...new Set(value)];
    } else if ((key === "international" || key === "mobility") && typeof value === "boolean") result[key] = value;
    else return;
  }
  for (const field of ["radius", "salary", "months", "hours"] as const) {
    if (result[field] && (!/^\d+(?:\.\d{1,2})?$/.test(result[field]) || Number(result[field]) <= 0)) return;
  }
  if ([result.start, result.published].some((value) => value && !isoDate(value))) return;
  return result;
}

export const keywordGroups: [string[], string[]][] = [
  [["politiques publiques", "public policy", "gouvernance"], ["Public policy", "Policy analysis", "Policy officer", "Impact evaluation", "Governance", "Public affairs", "Programme evaluation", "Development economics", "Research assistant"]],
  [["biologie", "biotechnology", "biotechnologies", "laboratoire"], ["Biotechnology", "Life sciences", "Laboratory", "Microbiology", "Research internship", "Molecular biology", "Health research"]],
  [["développement international", "international development", "ong", "relations internationales"], ["International development", "Programme assistant", "Development cooperation", "International organizations", "Project management", "Monitoring and evaluation", "Food security", "Sustainable development"]],
  [["analyse de données", "data analysis", "data et statistiques", "data analyst"], ["Data analysis", "Analyse de données", "Data analyst", "Data science", "SQL", "Python", "Statistics", "Data visualization"]],
  [["environnement", "climate", "agriculture"], ["Climate policy", "Ecology", "Environmental science", "Agroecology", "Sustainable development", "Food systems"]],
  [["finance", "économie", "conseil"], ["Economics", "Financial analysis", "Research analyst", "Risk management", "Consulting", "Development economics"]],
  [["informatique", "intelligence artificielle", "engineering", "ingénierie"], ["Software engineering", "Machine learning", "Engineering internship", "Python", "Full stack", "Cybersecurity"]],
];

export function keywordSuggestions(query: string, sector?: string) {
  const q = normalizeText(query.trim());
  const active = normalizeText(sector ?? "");
  return [...new Set(keywordGroups.flatMap(([keys, values]) => keys.some((key) => {
    const term = normalizeText(key);
    return (q && (term.includes(q) || q.includes(term))) || (active && term === active);
  }) ? values : values.filter((word) => q && normalizeText(word).includes(q))))].slice(0, 12);
}
