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
          <motion.div className="liquid-greeting" initial={{ y: 30, rotate: -7, scale: .78, opacity: 0 }}
            animate={phase === "reveal" ? { y: -12, rotate: 4, scale: 1.06, opacity: 0 } : { y: 0, rotate: 0, scale: 1, opacity: 1 }}
            transition={{ duration: .31, ease: [.2, .74, .33, 1] }}>
            <div className="liquid-portrait">
              <span className="liquid-orbit" /><span className="liquid-orbit" /><span className="liquid-orbit" />
              <div className="liquid-cappy"><BotanicalArtwork scene="accueil" sizes="310px" /></div>
            </div>
            <span className="liquid-name">CAPPY</span>
          </motion.div>
        )}
      </div>
    </div>
  );
}
