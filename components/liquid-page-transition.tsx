import type { CSSProperties } from "react";
import { liquidTiming } from "../lib/liquid-motion";
import { CapyMascot } from "./capy-mascot";

export type LiquidPhase = "cover" | "greeting" | "reveal";

type LiquidPageTransitionProps = {
  phase: LiquidPhase;
  accent: string;
};

const durationStyles = {
  "--liquid-cover-ms": liquidTiming.cover + "ms",
  "--liquid-greeting-ms": liquidTiming.greeting + "ms",
  "--liquid-reveal-ms": liquidTiming.reveal + "ms",
} as CSSProperties;

export function LiquidPageTransition({ phase, accent }: LiquidPageTransitionProps) {
  return (
    <div className="liquid-overlay" data-phase={phase} data-accent={accent} style={durationStyles}>
      <span className="sr-only" role="status">Changement de rubrique</span>
      <div className="liquid-paint" aria-hidden="true">
        {phase !== "cover" && (
          <div className="liquid-greeting">
            <div className="liquid-cappy"><CapyMascot size="lg" preview="capy-classique-accueil-alternatif" eager /></div>
            <span className="liquid-name">cappy</span>
          </div>
        )}
      </div>
    </div>
  );
}
