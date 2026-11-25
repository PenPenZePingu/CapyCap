import { AnimatedLink as Link } from "../components/animated-link";
import { FolderOpen, MessagesSquare, Ticket } from "lucide-react";
import { AssistantSearch } from "../components/assistant-search";
import { CapyHero } from "../components/capy-hero";
import { CapyMascot } from "../components/capy-mascot";
import { PersonalReminders } from "../components/career/reminders";
import { DashboardProjects } from "../components/dashboard-projects";
import { MarqueeBanner } from "../components/marquee-banner";
import { StickerCard } from "../components/sticker-card";
import { sectionArtwork } from "../lib/capy-sections";
import { sections } from "../lib/sections";

export default function DashboardPage() {
  return (
    <>
      <CapyHero page="home" accent="lime" id="dashboard-title" first="Trouve" second="Ton cap!"
        kicker="Le futur commence ici"
        description="Des opportunités partout, des projets plein la tête. Capy t’aide à tout organiser.">
        <a href="#parcours" className="sticker-button launch-button">C’est parti !</a>
      </CapyHero>
      <MarqueeBanner />

      <nav className="sticker-grid" aria-label="Accès rapides">
        <StickerCard href="/#projets" accent="lavender" label="01 / À suivre" title="Mes projets"
          icon={<FolderOpen size={60} strokeWidth={1.9} />} />
        <StickerCard href="/#opportunites" accent="pink" label="02 / À explorer" title="Les bons plans"
          icon={<Ticket size={60} strokeWidth={1.9} />} />
        <StickerCard href="/#assistant" accent="yellow" label="03 / Capy IA" title="Une question ?"
          icon={<MessagesSquare size={60} strokeWidth={1.9} />} />
      </nav>

      <PersonalReminders />
      <DashboardProjects />
      <AssistantSearch />

      <section id="parcours" className="parcours" aria-labelledby="tools-title">
        <div className="editorial-heading">
          <h2 id="tools-title">Choisis ton cap.</h2>
          <p>Neuf parcours pour tes projets étudiants.</p>
        </div>
        <div className="poster-grid">
          {sections.map((section) => {
            const { role, accent, width } = sectionArtwork(section.slug);
            const Icon = section.icon;
            return (
              <Link href={"/rubriques/" + section.slug} className="module-poster" key={section.slug}
                data-accent={accent} data-width={width}>
                <div className="poster-copy">
                  <Icon size={24} aria-hidden="true" />
                  <h3>{section.title}</h3>
                  <p>{section.description}</p>
                </div>
                <CapyMascot role={role} size="md" />
              </Link>
            );
          })}
        </div>
      </section>
      <p className="home-signature">Trouve ton cap, on s’occupe du reste.</p>
    </>
  );
}
