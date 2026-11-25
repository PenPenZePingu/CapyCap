import { profileFields, type CareerProfile, type Opportunity, type ProfileField } from "./contract";
import type { DocumentKind, Draft } from "../personal/workspace";

const cvSections: Record<ProfileField, string> = {
  name: "Name", contact: "Contact", education: "Education", experience: "Experience", projects: "Projects",
  skills: "Skills", languages: "Languages", certifications: "Certifications", links: "Links",
};

export function confirmedFacts(profile: CareerProfile) {
  return (Object.keys(profileFields) as ProfileField[]).filter((field) => field !== "name" && field !== "contact" && field !== "links")
    .flatMap((field) => (profile[field] ?? "").split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 8)
      .map((line) => ({ field, text: line.slice(0, 280) }))).slice(0, 35);
}

export function composeDocument(kind: DocumentKind, profile: CareerProfile, offer: Opportunity,
  layout: Pick<Draft, "language" | "template" | "tone" | "motivation">, selection: { facts: number[]; missions: number[] }): Draft {
  const en = layout.language === "en";
  const facts = confirmedFacts(profile), sections: Draft["sections"] = [];
  const picked = selection.facts.map((index) => facts[index]).filter(Boolean);
  const title = kind === "cv" ? profile.name || "CV" : (en ? "Application · " : "Candidature · ") + offer.title;
  if (kind === "cv") {
    sections.push({ title: "", body: [offer.title, profile.contact, profile.links].filter(Boolean).join("\n") });
    for (const field of [...new Set(picked.map(({ field }) => field))]) {
      sections.push({ title: en ? cvSections[field] : profileFields[field],
        body: picked.filter((item) => item.field === field).map(({ text }) => "• " + text).join("\n") });
    }
  } else {
    const missions = selection.missions.map((index) => offer.missions[index]).filter(Boolean);
    const formal = layout.tone === "formal";
    const salutation = en ? (formal ? "Dear Hiring Team," : "Hello,") : (formal ? "Madame, Monsieur," : "Bonjour,");
    const introduction = en ? "I am applying for " + offer.title + " at " + offer.employer + "." :
      "Je vous adresse ma candidature au poste « " + offer.title + " » au sein de " + offer.employer + ".";
    const commitments = missions.length ? (en ? "The responsibilities described in the posting include " : "Parmi les missions indiquées dans l’offre figurent ") +
      missions.map((mission) => "« " + mission.replace(/[.!?]$/, "") + " »").join(en ? " and " : " et ") + "." : "";
    const experience = picked.slice(0, formal ? 4 : 2).map(({ text }) => "• " + text).join("\n");
    const closing = en ? (formal ? "Thank you for considering my application.\nKind regards," : "Thank you for your time.") :
      (formal ? "Je vous remercie pour l’attention portée à ma candidature.\nCordialement," : "Merci pour le temps consacré à ma candidature.");
    sections.push({ title: offer.employer, body: [salutation, introduction, commitments, layout.motivation.trim(),
      experience ? (en ? "Relevant parts of my background" : "Éléments de mon parcours en lien avec le poste") + "\n" + experience : "",
      closing, profile.name].filter(Boolean).join("\n\n") });
  }
  return { ...layout, title, sections };
}

export function shortenLetter(draft: Draft) {
  const sentences = new Intl.Segmenter(draft.language, { granularity: "sentence" });
  const standardClosings = new Map([
    ["Thank you for considering my application.\nKind regards,", "Thank you for your time."],
    ["Je vous remercie pour l’attention portée à ma candidature.\nCordialement,", "Merci pour votre temps.\nCordialement,"],
  ]);
  const sections = draft.sections.map((section) => ({ ...section, body: section.body.split(/\n{2,}/).map((paragraph) => {
    const closing = standardClosings.get(paragraph);
    if (closing) return closing;
    let bullets = 0;
    // Keep the author's wording and order. In long lists retain the first two entries.
    return paragraph.split("\n").filter((line) => !/^\s*[•-]\s/.test(line) || ++bullets <= 2).map((line) => {
      if (/^\s*[•-]\s/.test(line)) return line;
      const parts = Array.from(sentences.segment(line));
      return parts.length <= 2 ? line : parts.slice(0, 2).map(({ segment }) => segment).join("").trimEnd();
    }).join("\n");
  }).join("\n\n") }));
  return sections.some((section, index) => section.body.length < draft.sections[index].body.length) ?
    { ...draft, tone: "direct" as const, sections } : undefined;
}
