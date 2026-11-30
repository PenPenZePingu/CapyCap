import { getT } from "../lib/i18n/server";
import { AnimatedLink as Link } from "../components/animated-link";
import { ArrowDown, ArrowUpRight, BriefcaseBusiness, CalendarDays, Compass, FolderOpen, Heart, House, Ticket } from "lucide-react";
import { AssistantSearch } from "../components/assistant-search";
import { PaintedLandscape } from "../components/botanical-artwork";
import { CapyHero } from "../components/capy-hero";
import { PersonalReminders } from "../components/career/reminders";
import { WatchSummary } from "../components/career/watch-summary";
import { DashboardProjects } from "../components/dashboard-projects";
import { HomeCappy, HomeCappyProvider } from "../components/home-cappy";
import { MarqueeBanner } from "../components/marquee-banner";
import { Planning } from "../components/planning/planning";
import { PosterArt } from "../components/poster-art";
import { StickerCard } from "../components/sticker-card";
import { sectionArtwork } from "../lib/capy-sections";
import { sections } from "../lib/sections";

export default async function DashboardPage() {
  const t = await getT();
  return (
    <HomeCappyProvider>
      <div className="painted-world" data-world="accueil">
        <PaintedLandscape scene="accueil" />
        <CapyHero page="home" scene="accueil" accent="lime" id="dashboard-title" first={t("Prends ton envol")} second={t("avec Cappy !")}
          kicker={t("Le jardin des possibles")}
          description={t("Un logement, un stage ou un nouveau départ. Choisis ton prochain pas, Cappy t’accompagne.")}
          sceneAction={<HomeCappy />}
          portals={<nav className="scene-portals" aria-label={t("Accès rapides")}>
            <StickerCard href="/rubriques/logement" accent="yellow" title={t("Logement")} icon={<House size={24} />} />
            <StickerCard href="/rubriques/emploi" accent="lavender" title={t("Stages et emplois")} icon={<BriefcaseBusiness size={24} />} />
            <StickerCard href="/#rappels" accent="pink" title={t("Favoris et rappels")} icon={<Heart size={23} />} />
            <StickerCard href="/rubriques/mobilite" accent="lavender" title={t("Mobilité")} icon={<Compass size={23} />} />
          </nav>}>
          <a href="#parcours" className="sticker-button launch-button">{t("Explorer les rubriques ")}<ArrowDown size={18} aria-hidden="true" /></a>
        </CapyHero>
        <MarqueeBanner />

        <div className="world-content">
          <WatchSummary />
          <PersonalReminders />
          <Planning />
          <DashboardProjects />
          <AssistantSearch />
        </div>

        <section id="parcours" className="parcours" aria-labelledby="tools-title">
          <div className="editorial-heading">
            <h2 id="tools-title">{t("Choisis ton cap.")}</h2>
            <nav aria-label={t("Raccourcis du jardin")} className="garden-links">
              <Link href="/#planning"><CalendarDays size={17} aria-hidden="true" />{t(" Mon planning")}</Link>
              <Link href="/#projets"><FolderOpen size={17} aria-hidden="true" />{t(" Mes projets")}</Link>
              <Link href="/#opportunites"><Ticket size={17} aria-hidden="true" />{t(" Les bons plans")}</Link>
            </nav>
          </div>
          <div className="poster-grid">
            {sections.map((section) => {
              const { accent, width } = sectionArtwork(section.slug);
              const Icon = section.icon;
              return (
                <Link href={"/rubriques/" + section.slug} className="module-poster" key={section.slug}
                  data-accent={accent} data-width={width} data-scene={section.slug}>
                  <div className="poster-copy">
                    <span className="poster-emblem"><Icon size={19} aria-hidden="true" /></span>
                    <h3>{t(section.title)}</h3>
                    <p>{t(section.description)}</p>
                  </div>
                  <PosterArt scene={section.slug} />
                  <span className="poster-arrow" aria-hidden="true"><ArrowUpRight size={16} /></span>
                </Link>
              );
            })}
          </div>
        </section>
        <p className="home-signature">{t("Trouve ton cap, on s’occupe du reste.")}</p>
      </div>
    </HomeCappyProvider>
  );
}
