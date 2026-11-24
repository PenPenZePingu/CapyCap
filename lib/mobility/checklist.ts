import { formatDeparture, formatDuration, mobilityTypes, type MobilityContext } from "./profile";

type Task = { id: string; title: string; detail: string };
type TaskGroup = { id: string; title: string; tasks: Task[] };

const academicDocuments = {
  exchange: {
    title: "Vérifier le contrat pédagogique",
    detail: "Demandez quels cours sont accessibles, comment faire approuver vos choix et comment vos crédits seront reconnus.",
  },
  internship: {
    title: "Préparer la convention de stage",
    detail: "Vérifiez avec les parties concernées la convention, les missions, les dates, les signatures et les éventuels justificatifs.",
  },
  degree: {
    title: "Vérifier les pièces d’admission et d’inscription",
    detail: "Confirmez les diplômes, relevés de notes, justificatifs de langue et éventuelles traductions à fournir.",
  },
};

export function buildChecklist({ profile, countryNames }: MobilityContext): TaskGroup[] {
  const nationality = countryNames[profile.nationality];
  const residence = countryNames[profile.residence];
  const destination = countryNames[profile.destination];
  const duration = formatDuration(profile);
  const departure = formatDeparture(profile.departure);
  const activity = mobilityTypes[profile.type].toLowerCase();
  const host = profile.host ? "« " + profile.host + " »" : "votre organisme d’accueil";
  const entryDetail = profile.residence === profile.destination
    ? "Le pays de résidence et la destination sont identiques (" + destination + "). Demandez à l’autorité locale si votre statut actuel couvre cette activité (" + activity + ") pour " + duration + "."
    : "Consultez l’autorité de la destination (" + destination + ") et indiquez votre nationalité (" + nationality + "), votre pays de résidence (" + residence + "), le motif (" + activity + ") et la durée (" + duration + "). Demandez si un visa, un titre de séjour ou une autre autorisation s’applique.";
  const entryTasks = [
    { id: "entry", title: "Confirmer les règles d’entrée et de séjour", detail: entryDetail },
    { id: "travel-document", title: "Vérifier votre document de voyage", detail: "Confirmez le type de document accepté, sa validité et les délais de renouvellement pour votre itinéraire." },
  ];
  if (profile.type === "internship") {
    entryTasks.push({ id: "internship-status", title: "Vérifier le statut du stage", detail: "Demandez si une autorisation spécifique s’applique à vos missions ou à une éventuelle rémunération." });
  }

  return [
    {
      id: "formalities",
      title: "Formalités d’entrée et de séjour",
      tasks: entryTasks,
    },
    {
      id: "documents",
      title: "Documents universitaires",
      tasks: [
        { id: "host-confirmation", title: "Confirmer les documents d’accueil", detail: "Demandez à " + host + " la confirmation d’accueil, les dates et la liste des pièces utiles pour votre dossier." },
        { id: "academic-" + profile.type, ...academicDocuments[profile.type] },
      ],
    },
    {
      id: "health",
      title: "Assurance et santé",
      tasks: [
        { id: "coverage", title: "Vérifier la couverture pendant le séjour", detail: "Demandez à votre organisme d’assurance si les soins et l’assistance sont couverts à destination pendant " + duration + ". Vérifiez aussi les garanties attendues par l’organisme d’accueil." },
        { id: "health-preparation", title: "Préparer vos documents de santé", detail: "Repérez les contacts d’assistance et demandez à un professionnel de santé quelles précautions sont pertinentes pour votre séjour." },
      ],
    },
    {
      id: "housing",
      title: "Logement",
      tasks: [
        { id: "housing-options", title: "Comparer les options de logement", detail: "Interrogez " + host + " sur les résidences ou services logement. Comparez le coût, la durée du bail et le trajet jusqu’au lieu d’activité." },
        { id: "housing-details", title: "Vérifier le logement avant de payer", detail: "Confirmez l’identité du bailleur, les conditions de réservation, le dépôt éventuel et les modalités de remise des clés." },
      ],
    },
    {
      id: "transport",
      title: "Transports",
      tasks: [
        { id: "journey", title: "Planifier le trajet du " + departure, detail: "Comparez les itinéraires et leurs conditions de modification. Si vous transitez par un autre pays, vérifiez ses règles auprès de son autorité compétente." },
        { id: "local-transport", title: "Préparer le trajet à l’arrivée", detail: "Repérez le trajet vers le logement ou le lieu d’accueil, ainsi que les horaires, tarifs et solutions de secours." },
      ],
    },
    {
      id: "financing",
      title: "Financements et bourses",
      tasks: [
        { id: "budget", title: "Estimer le budget pour " + duration, detail: "Prévoyez le transport, le logement, les dépenses courantes, l’assurance et les éventuels frais liés à votre activité." },
        { id: "scholarships", title: "Vérifier les aides possibles", detail: "Demandez aux établissements et aux organismes financeurs quels dispositifs examiner. Confirmez leurs critères, délais, justificatifs et règles de cumul." },
      ],
    },
    {
      id: "before",
      title: "Avant le départ",
      tasks: [
        { id: "departure-files", title: "Préparer vos copies et vos contacts", detail: "Avant le " + departure + ", regroupez confirmations, copies des documents utiles, adresse du logement et contacts d’accueil." },
      ],
    },
    {
      id: "after",
      title: "Après l’arrivée",
      tasks: [
        { id: "arrival-host", title: "Prendre contact avec l’organisme d’accueil", detail: "Demandez à " + host + " comment confirmer votre arrivée et quelles dates retenir pour l’accueil ou l’inscription." },
        { id: "arrival-local", title: "Vérifier les démarches locales", detail: "Demandez à l’autorité compétente si un enregistrement, une formalité de séjour ou une démarche liée à votre statut s’applique après l’arrivée." },
      ],
    },
  ];
}
