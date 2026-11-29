export const occupations = {
  studies: "Études", apprentice: "Alternance", internship: "Stage", employee: "Études et emploi",
} as const;
export type AidProfile = {
  city: string; postcode: string; age: string; occupation: keyof typeof occupations;
  housing: "unknown" | "tenant" | "family" | "looking"; bursary: boolean; difficulty: boolean;
  mobility: boolean; transport: boolean;
};
export const emptyAidProfile: AidProfile = {
  city: "", postcode: "", age: "", occupation: "studies", housing: "unknown",
  bursary: false, difficulty: false, mobility: false, transport: false,
};
type Aid = { id: string; title: string; organisation: string; description: string; url: string; cash: boolean;
  relevant: (profile: AidProfile) => boolean };
const studentGuide = "https://www.service-public.gouv.fr/particuliers/vosdroits/F38579";
export const aids: Aid[] = [
  { id: "caf-logement", title: "Aide au logement (APL, ALS ou ALF)", organisation: "CAF", cash: true,
    description: "Le simulateur CAF tient compte du logement, de la zone et de la situation du foyer. Le type d’aide et son montant sont à confirmer.",
    url: "https://www.caf.fr/allocataires/caf-du-rhone/offre-de-service/logement/vous-etes-etudiant-et-vous-souhaitez-beneficier-des-aides-au-logement",
    relevant: (p) => p.housing === "tenant" || p.housing === "looking" },
  { id: "bourse", title: "Bourse sur critères sociaux", organisation: "Crous", cash: true,
    description: "Vérifie les critères de formation, d’âge, de ressources et de situation, puis dépose un Dossier social étudiant.",
    url: "https://www.etudiant.gouv.fr/fr/vos-aides-financieres-1896", relevant: (p) => p.occupation === "studies" || p.bursary },
  { id: "urgence", title: "Aides spécifiques et d’urgence", organisation: "Crous", cash: true,
    description: "Le service social du Crous peut étudier une aide annuelle ou ponctuelle selon tes difficultés.",
    url: "https://www.etudiant.gouv.fr/fr/aides-specifiques-1306", relevant: (p) => p.difficulty },
  { id: "repas", title: "Repas étudiant à tarif Crous", organisation: "Crous", cash: false,
    description: "Vérifie le tarif et les modalités d’activation d’Izly pour obtenir le tarif étudiant dans les points de restauration concernés.",
    url: "https://www.etudiant.gouv.fr/fr/comment-beneficier-du-repas-crous-1-eu-3123", relevant: () => true },
  { id: "sante", title: "Complémentaire santé solidaire", organisation: "Assurance maladie", cash: false,
    description: "Peut réduire le reste à charge selon les ressources et le foyer. L’Assurance maladie détaille les règles applicables aux étudiants.",
    url: "https://www.ameli.fr/assure/droits-demarches/difficultes-acces-droits-soins/complementaire-sante/complementaire-sante-solidaire-beneficiaires",
    relevant: (p) => p.difficulty },
  { id: "visale", title: "Garantie Visale", organisation: "Action Logement", cash: false,
    description: "Une garantie locative à vérifier avant la signature du bail. Elle ne correspond pas à de l’argent versé sur ton compte.",
    url: studentGuide, relevant: (p) => p.housing === "looking" },
  { id: "mobilijeune", title: "Aide MOBILI-JEUNE", organisation: "Action Logement", cash: true,
    description: "L’organisme vérifie notamment l’âge, le type d’alternance, l’employeur et les conditions liées au logement.",
    url: "https://www.actionlogement.fr/l-aide-mobili-jeune", relevant: (p) => p.occupation === "apprentice" },
  { id: "prime-activite", title: "Prime d’activité", organisation: "CAF", cash: true,
    description: "Le droit éventuel dépend de tes revenus professionnels et de ton foyer. Utilise la simulation officielle pour ton statut.",
    url: "https://www.mesdroitssociaux.gouv.fr/accueil/", relevant: (p) => p.occupation === "apprentice" || p.occupation === "employee" },
  { id: "transport-remboursement", title: "Remboursement du transport domicile-travail", organisation: "Employeur", cash: true,
    description: "Vérifie les règles de prise en charge de ton abonnement et les justificatifs demandés.",
    url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F19846",
    relevant: (p) => p.transport && p.occupation !== "studies" },
  { id: "transport-local", title: "Réductions sur les transports", organisation: "Collectivités et réseaux de transport", cash: false,
    description: "Vérifie les tarifs jeunes et étudiants de ta région et de ton réseau local.",
    url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F34964", relevant: (p) => p.transport },
  { id: "mobilite", title: "Aides à la mobilité et à l’inscription", organisation: "Service Public", cash: true,
    description: "Selon ton parcours, vérifie les dispositifs Parcoursup, mobilité en master ou mobilité internationale.",
    url: studentGuide, relevant: (p) => p.mobility },
  { id: "merite", title: "Aide au mérite et autres bourses", organisation: "Service Public", cash: true,
    description: "Vérifie les conditions de diplôme, de mention et de bourse, ainsi que les aides propres à ton établissement.",
    url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F32456", relevant: (p) => p.bursary },
];
