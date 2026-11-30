"use client";
import { useT } from "../lib/i18n/client";


import Image from "next/image";
import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { liquidTiming } from "../lib/liquid-motion";
import cappyJumping from "../public/capy/botanical/cappy-envol.webp";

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

const jump = {
  cover: { x: -36, y: 88, rotate: -19, scale: .68, opacity: 0 },
  greeting: { x: [null, 12, 0], y: [null, -27, 0], rotate: [null, -3, -8], scale: [null, 1.04, 1], opacity: 1 },
  reveal: { x: 32, y: -44, rotate: 7, scale: 1.02, opacity: 0 },
};

const callout = {
  cover: { scale: .76, rotate: -10, opacity: 0 },
  greeting: { scale: [null, 1.07, 1], rotate: -5, opacity: 1 },
  reveal: { scale: 1.03, rotate: -2, opacity: 0 },
};

export function LiquidPageTransition({ phase, accent }: LiquidPageTransitionProps) {
  const t = useT();
  return (
    <div className="liquid-overlay" data-phase={phase} data-accent={accent} style={durationStyles}>
      <span className="sr-only" role="status">{t("Changement de rubrique")}</span>
      <div className="liquid-paint" aria-hidden="true">
        <div className="liquid-greeting">
          <motion.div className="liquid-cappy" initial={false} animate={jump[phase]}
            transition={{ duration: phase === "greeting" ? .38 : .23, ease: [.18, .72, .26, 1] }}>
            <Image src={cappyJumping} alt="" loading="eager" unoptimized />
          </motion.div>
          <motion.div className="liquid-bubble" initial={false} animate={callout[phase]}
            transition={{ delay: phase === "greeting" ? .10 : 0, duration: .24, ease: [.2, .72, .3, 1] }}>
            <span className="liquid-name">CAPPYYYYYY !!!</span>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
