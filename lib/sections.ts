import {
  BriefcaseBusiness, CalendarDays, FileText, Globe2, GraduationCap,
  HandCoins, House, Landmark, Sparkles, type LucideIcon,
} from "lucide-react";

type Section = {
  slug: string;
  title: string;
  menuLabel: string;
  description: string;
  detail: string;
  keywords: string;
  tone: string;
  icon: LucideIcon;
  example: { title: string; detail: string };
};

export const sections: Section[] = [
  {
    slug: "logement",
    title: "Logement",
    menuLabel: "Logement",
    description: "Trouvez un studio, une colocation ou une résidence étudiante.",
    detail: "Explorez différents types de logements et comparez les options selon votre ville et votre budget.",
    keywords: "appartement chambre bail loyer louer habitat crous toit habiter",
    tone: "green",
    icon: House,
    example: { title: "Chambre en colocation", detail: "Lyon · 480 € par mois · 12 m²" },
  },
  {
    slug: "emploi",
    title: "Emploi et stages",
    menuLabel: "Emploi et stages",
    description: "Explorez les stages, alternances et jobs étudiants.",
    detail: "Retrouvez des opportunités compatibles avec vos études et repérez celles qui correspondent à votre profil.",
    keywords: "job recrutement travail alternance apprentissage contrat stage stagiaire embauche",
    tone: "blue",
    icon: BriefcaseBusiness,
    example: { title: "Stage en communication", detail: "Nantes · 4 mois · Temps plein" },
  },
  {
    slug: "formations",
    title: "Formations",
    menuLabel: "Formations",
    description: "Découvrez des formations et certifications.",
    detail: "Comparez les formats et durées des formations pour choisir les compétences que vous souhaitez développer.",
    keywords: "cours formation certification certificat diplôme mooc apprendre compétences école université",
    tone: "purple",
    icon: GraduationCap,
    example: { title: "Initiation à la gestion de projet", detail: "Cours en ligne · 6 semaines · 2 heures par semaine" },
  },
  {
    slug: "demarches",
    title: "Démarches",
    menuLabel: "Démarches",
    description: "Avancez dans vos démarches administratives.",
    detail: "Repérez les étapes, les documents et les échéances utiles pour préparer vos dossiers.",
    keywords: "administratif administrative inscription document formulaire dossier démarche papiers attestation renouvellement",
    tone: "sand",
    icon: Landmark,
    example: { title: "Préparer une inscription universitaire", detail: "Justificatif d’identité · Diplôme précédent · Photo" },
  },
  {
    slug: "aides",
    title: "Aides et droits",
    menuLabel: "Aides et droits",
    description: "Repérez les aides auxquelles vous pourriez avoir droit.",
    detail: "Identifiez les dispositifs à consulter et retrouvez les critères à vérifier avant de déposer une demande.",
    keywords: "bourse financement allocation apl caf aide droit budget ressources",
    tone: "green",
    icon: HandCoins,
    example: { title: "Aide aux frais de rentrée", detail: "Dispositif inventé · Soutien ponctuel pour le matériel" },
  },
  {
    slug: "mobilite",
    title: "Mobilité internationale",
    menuLabel: "Mobilité internationale",
    description: "Préparez vos études ou votre stage à l’étranger.",
    detail: "Anticipez les formalités, le budget et les dates clés d’un séjour universitaire à l’étranger.",
    keywords: "erasmus voyage visa échange étranger international départ mobilité semestre passeport",
    tone: "blue",
    icon: Globe2,
    example: { title: "Semestre d’échange à Valence", detail: "Espagne · 5 mois · Semestre de printemps" },
  },
  {
    slug: "candidatures",
    title: "CV et candidatures",
    menuLabel: "CV et candidatures",
    description: "Préparez et adaptez vos dossiers de candidature.",
    detail: "Organisez vos expériences et adaptez votre CV comme votre lettre de motivation à chaque offre.",
    keywords: "curriculum vitae lettre motivation candidature entretien postuler portfolio cv rédaction",
    tone: "purple",
    icon: FileText,
    example: { title: "Candidature à une alternance en design", detail: "CV d’une page · Lettre de motivation · Portfolio" },
  },
  {
    slug: "evenements",
    title: "Événements",
    menuLabel: "Événements",
    description: "Découvrez les activités et rencontres près de chez vous.",
    detail: "Explorez des ateliers, sorties, rencontres associatives et événements en lien avec la vie étudiante.",
    keywords: "sortie activité rencontre agenda atelier conférence salon événement association campus",
    tone: "sand",
    icon: CalendarDays,
    example: { title: "Atelier CV sur le campus", detail: "Lyon · 26 novembre · 16 h" },
  },
  {
    slug: "agents",
    title: "Agents IA",
    menuLabel: "Agents IA",
    description: "Créez des assistants adaptés à vos besoins.",
    detail: "Définissez le rôle d’un assistant personnalisé pour vos études, puis retrouvez vos conversations avec lui.",
    keywords: "assistant chatbot intelligence artificielle conversation agent personnalisé révision planning",
    tone: "green",
    icon: Sparkles,
    example: { title: "Coach de révision", detail: "Profil fictif · Organiser une semaine de révisions" },
  },
];
