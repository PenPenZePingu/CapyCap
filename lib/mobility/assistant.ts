import { getCopy } from "../i18n/translate";
import type { Locale } from "../i18n/locale";
import { formatDuration, type MobilityContext } from "./profile";

export type MobilityAssistant = {
  reply(question: string, context: MobilityContext | null, locale?: Locale): Promise<string>;
};

export const sampleQuestions = [
  "Comment vérifier le visa ?",
  "Quels documents préparer ?",
  "Où chercher une bourse ?",
];

const answers: { match: RegExp; answer: (context: MobilityContext | null) => string }[] = [
  {
    match: /\b(transit|escales?|layovers?)\b/,
    answer: () => "Pour une escale, demandez à l’autorité du pays de transit quels documents et quelles formalités s’appliquent à votre itinéraire. Précisez votre nationalité, les aéroports et si vous prévoyez de quitter la zone de transit.",
  },
  {
    match: /\b(visas?|passeports?|permis de sejour|titre de sejour|autorisation de stage|formalites? d.entree|conditions? d.entree|entry requirements?|residence permits?)\b/,
    answer: (context) => {
      if (!context) return "Consultez le service d’immigration ou le consulat de votre destination. Communiquez votre nationalité, votre pays de résidence, le motif et la durée du séjour pour vérifier si une démarche s’applique.";
      const { profile, countryNames } = context;
      return "Pour votre destination (" + countryNames[profile.destination] + "), présentez votre nationalité (" + countryNames[profile.nationality] + "), votre pays de résidence (" + countryNames[profile.residence] + ") et la durée (" + formatDuration(profile) + ") à l’autorité compétente. Demandez si votre type de séjour nécessite une démarche et quels délais vérifier.";
    },
  },
  {
    match: /\b(bourses?|financements?|financer|subventions?|aides?|budget|couts?|grants?|scholarships?|funding|aid|costs?)\b/,
    answer: () => "Demandez à votre établissement et à l’organisme d’accueil quelles aides vérifier. Consultez ensuite les critères d’éligibilité, les dates et les règles de cumul sur le site officiel de chaque financeur.",
  },
  {
    match: /\b(assurances?|sante|soins|couverture|ceam|vaccins?|insurance|health|coverage|vaccines?)\b/,
    answer: () => "Demandez à votre assureur ou à votre organisme de santé de vérifier la couverture à destination, sa durée et les frais pris en charge. Confirmez avec l’établissement d’accueil les garanties qu’il s’attend à voir.",
  },
  {
    match: /\b(logements?|residences?|louer|loyers?|bail|colocation|hebergement|housing|accommodation|rent|lease|flatshares?)\b/,
    answer: () => "Contactez d’abord le service logement de l’organisme d’accueil. Comparez le trajet, le coût total, la durée du bail et les garanties demandées. Vérifiez le bailleur avant tout paiement.",
  },
  {
    match: /\b(arrivee|arriver|installer|enregistrement|accueil|arrivals?|registration)\b/,
    answer: () => "Vérifiez les dates d’accueil et la manière de confirmer votre arrivée. Demandez à l’autorité locale si une démarche de séjour s’applique à votre situation et sous quel délai.",
  },
  {
    match: /\b(transports?|trains?|avions?|billets?|trajets?|flights?|tickets?|travel)\b/,
    answer: () => "Comparez les possibilités de trajet et leurs conditions de modification. Prévoyez aussi le trajet entre votre point d’arrivée et votre hébergement.",
  },
  {
    match: /\b(documents?|pieces?|dossier|convention|inscription|contrat|justificatifs?|admission|paperwork|agreements?|enrolment)\b/,
    answer: (context) => {
      const general = "Demandez à l’organisme d’accueil une liste écrite des pièces et des dates.";
      switch (context?.profile.type) {
        case "exchange": return general + " Vérifiez notamment la confirmation d’accueil, le contrat pédagogique et la reconnaissance des crédits.";
        case "internship": return general + " Vérifiez surtout la convention de stage, les signatures et les éventuels justificatifs.";
        case "degree": return general + " Vérifiez les pièces d’admission et d’inscription, notamment les diplômes, relevés de notes et preuves de langue.";
        default: return general + " Selon la mobilité, vérifiez la confirmation d’admission, le contrat pédagogique ou la convention de stage.";
      }
    },
  },
];

export const localMobilityAssistant: MobilityAssistant = {
  async reply(question, context, locale = "fr") {
    const t = getCopy(locale);
    const normalized = question.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const response = answers.find(({ match }) => match.test(normalized));
    const reply = response?.answer(context) ??
      "Je n’ai pas de réponse prédéfinie pour cette question. Essayez une question sur le visa, les documents, l’assurance, le logement, le transport, les bourses ou l’arrivée.";
    const translated = t(reply);
    return translated !== reply || locale === "fr" ? translated : reply.split(/(?<=\.) (?=[A-ZÉV])/).map(t).join(" ");
  },
};
