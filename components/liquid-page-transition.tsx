"use client";

import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { liquidTiming } from "../lib/liquid-motion";
import { BotanicalArtwork } from "./botanical-artwork";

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
          <motion.div className="liquid-greeting" initial={{ y: 15, scale: .92, opacity: 0 }}
            animate={phase === "reveal" ? { y: -8, scale: 1.04, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }}
            transition={{ duration: .23, ease: "easeOut" }}>
            <div className="liquid-cappy"><BotanicalArtwork scene="accueil" sizes="260px" /></div>
            <span className="liquid-name">CAPPY</span>
          </motion.div>
        )}
      </div>
    </div>
  );
}
