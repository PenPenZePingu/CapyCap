"use client";

import { useT } from "../lib/i18n/client";
import type { ReactNode } from "react";
import type { CapyMood, CapyRole } from "../lib/capy-assets";
import { PaintedNavigation } from "./animated-nav";
import { botanicalArtwork } from "./botanical-artwork";
import { CapyMascot } from "./capy-mascot";
import { KineticHeading } from "./kinetic-heading";
import { RubricCappy } from "./rubric-cappy";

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
  showCharacter?: boolean;
  ornament?: ReactNode;
  sceneAction?: ReactNode;
  portals?: ReactNode;
  children?: ReactNode;
};

export function CapyHero({
  page, scene, accent, id, first, second, kicker, description, accessibleTitle, role, mood, showCharacter = true, ornament, sceneAction, portals, children,
}: CapyHeroProps) {
  const t = useT();
  const illustrated = Object.hasOwn(botanicalArtwork, scene);
  return (
    <section className="hero" data-page={page} data-scene={scene} data-illustrated={illustrated} data-accent={accent} aria-labelledby={id}>
      <div className="hero-copy">
        <p className="hero-kicker">{ornament && <span aria-hidden="true">{t(ornament)}</span>}{t(kicker)}</p>
        <KineticHeading id={id} first={t(first)} second={t(second)} accessibleTitle={t(accessibleTitle)} />
        <p className="hero-summary">{t(description)}</p>
        {children && <div className="hero-actions">{t(children)}</div>}
        <PaintedNavigation scene={scene} />
      </div>
      <div className="hero-scene">
        {showCharacter && !illustrated && <div className="hero-character" aria-hidden="true">
          {page === "module" ? <RubricCappy scene={scene} hero /> : <CapyMascot role={role} mood={mood} size="hero" eager />}
        </div>}
        {t(sceneAction)}
      </div>
      {t(portals)}
      <PaintedNavigation scene={scene} dock />
    </section>
  );
}
