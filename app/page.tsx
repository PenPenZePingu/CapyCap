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

export default function DashboardPage() {
  return (
    <HomeCappyProvider>
      <div className="painted-world" data-world="accueil">
        <PaintedLandscape scene="accueil" />
        <CapyHero page="home" scene="accueil" accent="lime" id="dashboard-title" first="Prends ton envol" second="avec Cappy !"
          kicker="Le jardin des possibles"
          description="Un logement, un stage ou un nouveau départ. Choisis ton prochain pas, Cappy t’accompagne."
          sceneAction={<HomeCappy />}
          portals={<nav className="scene-portals" aria-label="Accès rapides">
            <StickerCard href="/rubriques/logement" accent="yellow" title="Logement" icon={<House size={24} />} />
            <StickerCard href="/rubriques/emploi" accent="lavender" title="Stages et emplois" icon={<BriefcaseBusiness size={24} />} />
            <StickerCard href="/#rappels" accent="pink" title="Favoris et rappels" icon={<Heart size={23} />} />
            <StickerCard href="/rubriques/mobilite" accent="lavender" title="Mobilité" icon={<Compass size={23} />} />
          </nav>}>
          <a href="#parcours" className="sticker-button launch-button">Explorer les rubriques <ArrowDown size={18} aria-hidden="true" /></a>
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
            <h2 id="tools-title">Choisis ton cap.</h2>
            <nav aria-label="Raccourcis du jardin" className="garden-links">
              <Link href="/#planning"><CalendarDays size={17} aria-hidden="true" /> Mon planning</Link>
              <Link href="/#projets"><FolderOpen size={17} aria-hidden="true" /> Mes projets</Link>
              <Link href="/#opportunites"><Ticket size={17} aria-hidden="true" /> Les bons plans</Link>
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
                    <h3>{section.title}</h3>
                    <p>{section.description}</p>
                  </div>
                  <PosterArt scene={section.slug} />
                  <span className="poster-arrow" aria-hidden="true"><ArrowUpRight size={16} /></span>
                </Link>
              );
            })}
          </div>
        </section>
        <p className="home-signature">Trouve ton cap, on s’occupe du reste.</p>
      </div>
    </HomeCappyProvider>
  );
}
