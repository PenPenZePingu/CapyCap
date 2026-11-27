import type { ReactNode } from "react";
import type { CapyMood, CapyRole } from "../lib/capy-assets";
import { botanicalArtwork, BotanicalArtwork } from "./botanical-artwork";
import { BotanicalDecor } from "./botanical-decor";
import { CapyMascot } from "./capy-mascot";
import { KineticHeading } from "./kinetic-heading";

type CapyHeroProps = {
  page: "home" | "mobility" | "career" | "module";
  scene: string;
  accent: "lime" | "lavender" | "orange" | "pink" | "cream" | "yellow";
  id: string;
  first: string;
  second: string;
  kicker: string;
  description: string;
  accessibleTitle?: string;
  role?: CapyRole;
  mood?: CapyMood;
  ornament?: ReactNode;
  sceneAction?: ReactNode;
  children?: ReactNode;
};

export function CapyHero({
  page, scene, accent, id, first, second, kicker, description, accessibleTitle, role, mood, ornament, sceneAction, children,
}: CapyHeroProps) {
  const illustrated = Object.hasOwn(botanicalArtwork, scene);
  return (
    <section className="hero" data-page={page} data-scene={scene} data-illustrated={illustrated} data-accent={accent} aria-labelledby={id}>
      <div className="hero-copy">
        <p className="hero-kicker">{ornament && <span aria-hidden="true">{ornament}</span>}{kicker}</p>
        <KineticHeading id={id} first={first} second={second} accessibleTitle={accessibleTitle} />
        <p className="hero-summary">{description}</p>
        {children && <div className="hero-actions">{children}</div>}
      </div>
      <div className="hero-scene">
        {illustrated ? <BotanicalArtwork scene={scene} sizes="(max-width: 720px) 96vw, (max-width: 1500px) 63vw, 925px" preload /> :
          <div className="hero-character"><CapyMascot role={role} mood={mood} size="hero" eager /></div>}
        <BotanicalDecor petals={page === "home"} />
        {sceneAction}
      </div>
    </section>
  );
}
