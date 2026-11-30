"use client";
import { useT } from "../lib/i18n/client";


import { Pause, Play } from "lucide-react";
import { useDecorativeMotion } from "../lib/preferences";
import { useState } from "react";

const line = "CAPPYCAP  ·  TROUVE TON CAP  ·  TES PROJETS  ·  TES OPPORTUNITÉS  ·";

export function MarqueeBanner() {
  const t = useT();
  const animated = useDecorativeMotion();
  const [paused, setPaused] = useState(false);

  return (
    <div className="marquee" data-paused={paused}>
      <div className="marquee-window">
        <span className="sr-only">{t(line)}</span>
        <div className="marquee-track" aria-hidden="true">
          {[0, 1].map((group) => (
            <div className="marquee-group" key={group}>
              <span>{t(line)}</span><span>{t(line)}</span>
            </div>
          ))}
        </div>
      </div>
      {animated && <button type="button" className="marquee-control" aria-label={t(paused ? "Relancer le bandeau" : "Mettre le bandeau en pause")}
        onClick={() => setPaused((previous) => !previous)}>
        {paused ? <Play size={19} aria-hidden="true" /> : <Pause size={19} aria-hidden="true" />}
      </button>}
    </div>
  );
}
