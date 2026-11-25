import { careerFields, keywordGroups, type CareerCriteria, type CareerField, type CareerProfile, type Opportunity } from "./contract";
import { normalizeText } from "./dates";

export function words(text: string) {
  return " " + normalizeText(text).replace(/[^\p{L}\p{N}+#]+/gu, " ").trim() + " ";
}

export function includesTerm(text: string, term: string) {
  return !!term.trim() && words(text).includes(words(term));
}

function hasKeyword(text: string, keyword: string) {
  if (includesTerm(text, keyword)) return true;
  const group = keywordGroups.find(([keys]) => keys.some((key) => words(key) === words(keyword)));
  // Only the aliases of the expression are interchangeable, not its suggestions.
  return group?.[0].slice(0, 2).some((alias) => includesTerm(text, alias)) ?? false;
}

const countryNames = new Intl.DisplayNames("fr", { type: "region" });
const europe = new Set("AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA".split(" ")
  .map((code) => words(countryNames.of(code) ?? code)));

export type Match = { score: number; excluded: boolean; yes: string[]; unknown: string[]; no: string[]; profile: string[] };

export function matchOpportunity(offer: Opportunity, criteria: CareerCriteria, profile: CareerProfile = {}, local = false): Match {
  const match: Match = { score: 0, excluded: false, yes: [], unknown: [], no: [], profile: [] };
  const description = [offer.title, offer.description, offer.sector].join(" ");
  const strict = new Set(criteria.strict ?? []);
  function check(label: string, value: boolean | undefined, required: boolean, weight = 2) {
    if (value === true) { match.yes.push(label); match.score += weight; }
    if (value === false) match.no.push(label);
    if (value === undefined) match.unknown.push(label);
    if ((required && value !== true) || (value === false && ["Ville", "Pays", "Contrat", "Exclusions"].includes(label))) match.excluded = true;
  }
  const consider = (field: CareerField, value: boolean | undefined) => {
    if (criteria[field]) check(careerFields[field], value, local || strict.has(field));
  };
  if (criteria.types?.length) check("Contrat", offer.type ? criteria.types.includes(offer.type) : undefined, local);
  if ((!criteria.mobility && !criteria.radius) || local || strict.has("city")) {
    consider("city", offer.city ? words(offer.city) === words(criteria.city ?? "") :
      offer.location && includesTerm(offer.location, criteria.city ?? "") ? true : undefined);
  }
  consider("employer", (criteria.employer ?? "").split(/[,|]/).some((needle) =>
    includesTerm(offer.employer, needle) || includesTerm(offer.sector ?? "", needle) || includesTerm(offer.description, needle)));
  consider("country", offer.country ? words(offer.country) === words(criteria.country ?? "") : undefined);
  consider("region", words(criteria.region ?? "") === words("Europe") && offer.country ? europe.has(words(offer.country)) : offer.region ? includesTerm(offer.region, criteria.region ?? "") : undefined);
  consider("area", offer.location && includesTerm(offer.location, criteria.area ?? "") ? true : undefined);
  consider("radius", offer.distanceKm === undefined ? undefined : offer.distanceKm <= Number(criteria.radius));
  consider("mode", offer.mode ? offer.mode === criteria.mode : undefined);
  consider("sector", hasKeyword(description, criteria.sector ?? "") ? true : undefined);
  const monthly = offer.salary?.currency === "EUR" && offer.salary.period !== "hour" ?
    offer.salary.min / (offer.salary.period === "year" ? 12 : 1) : undefined;
  consider("salary", monthly === undefined ? undefined : monthly >= Number(criteria.salary));
  consider("months", offer.duration === undefined ? undefined : offer.duration === Number(criteria.months));
  consider("start", offer.start ? offer.start === criteria.start : undefined);
  consider("published", offer.published ? offer.published.slice(0, 10) >= (criteria.published ?? "") : undefined);
  consider("education", offer.education ? includesTerm(offer.education, criteria.education ?? "") : undefined);
  consider("experience", offer.experience ? includesTerm(offer.experience, criteria.experience ?? "") : undefined);
  consider("languages", offer.languages?.length ? (criteria.languages ?? "").split(",").every((language) =>
    offer.languages!.some((known) => words(known) === words(language))) : undefined);
  consider("workTime", offer.workTime ? offer.workTime === criteria.workTime : undefined);
  consider("hours", offer.hours === undefined ? undefined : offer.hours === Number(criteria.hours));
  if (criteria.exclude) check("Exclusions", !criteria.exclude.split(",").some((item) =>
    includesTerm(offer.employer + " " + (offer.sector ?? ""), item)), true);
  for (const keyword of criteria.keywords ?? []) check(keyword.text,
    hasKeyword(description, keyword.text) ? true : undefined, keyword.required, 3);

  const profileTerms = [profile.skills, profile.languages, profile.education, profile.experience, profile.projects]
    .filter(Boolean).join("\n").split(/[,;\n]/).map((item) => item.trim()).filter((item) => item.length >= 2 && item.length <= 70);
  match.profile = [...new Set(profileTerms)].filter((term) => includesTerm(description, term)).slice(0, 8);
  match.score += match.profile.length;
  return match;
}

export function searchQuery(criteria: CareerCriteria) {
  return ["offre individuelle open job application", criteria.types?.join(" ou "), criteria.keywords?.map(({ text }) => text).join(" "),
    criteria.sector, criteria.employer, criteria.city, criteria.region, criteria.country, criteria.area, criteria.mode,
    criteria.international && "international international organizations", criteria.languages, criteria.education,
    criteria.experience, criteria.workTime, criteria.hours && criteria.hours + " heures par semaine",
    criteria.salary && criteria.salary + " EUR par mois", criteria.months && criteria.months + " mois",
    criteria.start && "début " + criteria.start, criteria.published && "publiée après " + criteria.published,
    criteria.radius && "dans un rayon de " + criteria.radius + " km",
  ].filter(Boolean).join(" ").slice(0, 400);
}
