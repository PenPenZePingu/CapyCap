import { getT } from "../../../lib/i18n/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowDown, ArrowLeft, Clock3, FlaskConical } from "lucide-react";
import { AnimatedLink } from "../../../components/animated-link";
import { PaintedLandscape } from "../../../components/botanical-artwork";
import { CapyHero } from "../../../components/capy-hero";
import { CareerWorkspace } from "../../../components/career/career-workspace";
import { EventsWorkspace } from "../../../components/events/events-workspace";
import { HousingSearch } from "../../../components/housing/housing-search";
import { StudentSupport } from "../../../components/student-support/student-support";
import { sectionArtwork } from "../../../lib/capy-sections";
import { sections } from "../../../lib/sections";

type SectionPageProps = { params: Promise<{ rubrique: string }> };

const moduleHeadlines: Record<string, { first: string; second: string }> = {
  logement: { first: "Trouve ton", second: "logement" },
  formations: { first: "Trace ton", second: "parcours!" },
  demarches: { first: "Fais simple", second: "et avance!" },
  aides: { first: "Aides, droits", second: "et budget" },
  evenements: { first: "Sors des", second: "sentiers!" },
  agents: { first: "Imagine", second: "ton agent!" },
};

export const dynamicParams = false;

export function generateStaticParams() {
  return sections.filter((section) => section.slug !== "mobilite").map((section) => ({ rubrique: section.slug }));
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const { rubrique } = await params;
  const section = sections.find((item) => item.slug === rubrique);
  const t = await getT();
  return section ? { title: t(section.title), description: t(section.description) } : {};
}

export default async function SectionPage({ params }: SectionPageProps) {
  const t = await getT();
  const { rubrique } = await params;
  const section = sections.find((item) => item.slug === rubrique);
  if (!section) notFound();
  const { role, accent } = sectionArtwork(section.slug);
  const Icon = section.icon;
  const career = section.slug === "emploi" || section.slug === "candidatures";
  const headline = career
    ? rubrique === "candidatures" ? { first: "CV et", second: "candidatures" } : { first: "Stages", second: "et emplois" }
    : moduleHeadlines[section.slug] ?? { first: "Ton cap", second: section.title };
  const activeWorld = rubrique === "logement" || rubrique === "aides" || rubrique === "evenements" || career;

  return (
    <div className="module-page painted-world" data-world={rubrique}>
      <PaintedLandscape scene={rubrique} />
      <CapyHero page={career ? "career" : "module"} scene={rubrique} accent={career ? "orange" : accent}
        id="section-title" first={t(headline.first)} second={t(headline.second)}
        accessibleTitle={rubrique === "logement" ? undefined : t(section.title) + " — " + t(headline.first) + " " + t(headline.second)}
        kicker={t(career ? "Carrière" : section.title)}
        description={t(section.detail)}
        role={role} showCharacter={rubrique !== "evenements"} ornament={<Icon size={37} strokeWidth={2.2} />}>
        {activeWorld ? <a href="#espace-rubrique" className="sticker-button launch-button">
          {t(rubrique === "logement" ? "Chercher un logement" : rubrique === "aides" ? "Ouvrir mes aides et mon budget" : rubrique === "evenements" ? "Explorer les événements" : rubrique === "candidatures" ? "Ouvrir mes documents" : "Explorer les offres")}
          <ArrowDown size={17} aria-hidden="true" />
        </a> : <span className="module-status"><Clock3 size={16} aria-hidden="true" />{t(" À venir")}</span>}
        <AnimatedLink className="scene-return" href="/" aria-label={t("Retour au tableau de bord")}><ArrowLeft size={19} aria-hidden="true" /></AnimatedLink>
      </CapyHero>

      <div id="espace-rubrique" className="world-content">
      {rubrique === "logement" ? <HousingSearch /> : rubrique === "aides" ? <StudentSupport /> : rubrique === "evenements" ? <EventsWorkspace /> : career ?
        <Suspense fallback={<p>{t("Chargement de l’espace carrière…")}</p>}><CareerWorkspace initial={rubrique === "candidatures" ? "documents" : "explorer"} /></Suspense> :
        <div className="module-grid">
        <section className="module-card" aria-labelledby="module-status-title">
          <span className="panel-icon" data-accent={career ? "orange" : accent}><Icon size={22} aria-hidden="true" /></span>
          <h2 id="module-status-title">{t("Fonctionnalité à venir")}</h2>
          <p>{t("Cette rubrique est accessible dans la démonstration. Ses outils seront ajoutés lors d’une prochaine étape.")}</p>
        </section>

        <section className="module-card example-card" aria-labelledby="module-example-title">
          <p className="example-label"><FlaskConical size={16} aria-hidden="true" />{t(" Exemple fictif")}</p>
          <h2 id="module-example-title">{t(section.example.title)}</h2>
          <p>{t(section.example.detail)}</p>
        </section>
      </div>}
      </div>
    </div>
  );
}
