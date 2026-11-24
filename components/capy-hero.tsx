import type { ReactNode } from "react";
import { Asterisk, Sparkle, Zap } from "lucide-react";
import type { CapyMood, CapyRole } from "../lib/capy-assets";
import { CapyMascot } from "./capy-mascot";
import { KineticHeading } from "./kinetic-heading";

type CapyHeroProps = {
  page: "home" | "mobility" | "career" | "module";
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
  children?: ReactNode;
};

export function CapyHero({
  page, accent, id, first, second, kicker, description, accessibleTitle, role, mood, ornament, children,
}: CapyHeroProps) {
  return (
    <section className="hero" data-page={page} data-accent={accent} aria-labelledby={id}>
      <div className="hero-copy">
        <p className="hero-kicker">{kicker}</p>
        <KineticHeading id={id} first={first} second={second} accessibleTitle={accessibleTitle} />
        <p className="hero-summary">{description}</p>
        {children && <div className="hero-actions">{children}</div>}
      </div>
      <div className="hero-scene">
        <svg className="hero-blob" viewBox="0 0 448 425" aria-hidden="true" focusable="false">
          <path d="M68 46c38-22 59 5 103-9 47-15 73-33 112-24 35 8 35 40 66 55 25 12 55 5 74 30 21 28 6 58 9 95 2 32 20 51 9 82-10 25-37 29-55 55-18 26-12 55-43 75-30 20-55 5-92 7-34 2-54 15-92 4-36-10-45-33-77-56-29-21-65-21-74-58-8-32 16-53 16-89C24 180 4 164 11 131c6-29 38-58 57-85Z" />
        </svg>
        <div className="hero-sticker hero-sticker-star" aria-hidden="true"><Sparkle size={46} strokeWidth={2.1} /></div>
        <div className="hero-sticker hero-sticker-mark" aria-hidden="true">{ornament ?? <Zap size={38} strokeWidth={2.3} />}</div>
        <Asterisk className="hero-sticker-burst" size={40} strokeWidth={3} aria-hidden="true" />
        <div className="hero-character"><CapyMascot role={role} mood={mood} size="hero" eager /></div>
        {page === "home" && <span className="hero-label">Ton copilote préféré</span>}
      </div>
    </section>
  );
}
