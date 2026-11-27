import { AnimatedLink as Link } from "../components/animated-link";
import { ArrowRight, FolderOpen, Heart, MessagesSquare, Ticket } from "lucide-react";
import { AssistantSearch } from "../components/assistant-search";
import { botanicalArtwork, BotanicalArtwork } from "../components/botanical-artwork";
import { CapyHero } from "../components/capy-hero";
import { CapyMascot } from "../components/capy-mascot";
import { PersonalReminders } from "../components/career/reminders";
import { DashboardProjects } from "../components/dashboard-projects";
import { HomeCappy } from "../components/home-cappy";
import { MarqueeBanner } from "../components/marquee-banner";
import { StickerCard } from "../components/sticker-card";
import { sectionArtwork } from "../lib/capy-sections";
import { sections } from "../lib/sections";

export default function DashboardPage() {
  return (
    <>
      <CapyHero page="home" scene="accueil" accent="lime" id="dashboard-title" first="Trouve" second="ton cap."
        kicker="Ton espace étudiant"
        description="Logement, stages, projets. Cappy t’aide à trouver les bonnes opportunités et à organiser la suite."
        sceneAction={<HomeCappy />}>
        <a href="#parcours" className="sticker-button launch-button">Explorer les rubriques <ArrowRight size={18} aria-hidden="true" /></a>
      </CapyHero>
      <MarqueeBanner />

      <nav className="sticker-grid" aria-label="Accès rapides">
        <StickerCard href="/#projets" accent="lavender" title="Mes projets" icon={<FolderOpen size={22} />} />
        <StickerCard href="/#opportunites" accent="yellow" title="Les bons plans" icon={<Ticket size={22} />} />
        <StickerCard href="/#rappels" accent="pink" title="Favoris et rappels" icon={<Heart size={22} />} />
        <StickerCard href="/#assistant" accent="lavender" title="Discuter avec Cappy" icon={<MessagesSquare size={22} />} />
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
                data-accent={accent} data-width={width} data-scene={section.slug}>
                <div className="poster-copy">
                  <Icon size={24} aria-hidden="true" />
                  <h3>{section.title}</h3>
                  <p>{section.description}</p>
                </div>
                {botanicalArtwork[section.slug] ? <div className="module-poster-art">
                  <BotanicalArtwork scene={section.slug} sizes="(max-width: 510px) 40vw, (max-width: 725px) 25vw, 180px" />
                </div> : <CapyMascot role={role} size="md" />}
              </Link>
            );
          })}
        </div>
      </section>
      <p className="home-signature">Trouve ton cap, on s’occupe du reste.</p>
    </>
  );
}
