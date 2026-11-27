"use client";

import { useInView } from "motion/react";
import { useRef } from "react";
import { RubricCappy } from "./rubric-cappy";

export function PosterArt({ scene }: { scene: string }) {
  const art = useRef<HTMLSpanElement>(null);
  const visible = useInView(art, { amount: .25 });

  return <span className="module-poster-art" ref={art} data-visible={visible} aria-hidden="true">
    <RubricCappy scene={scene} />
  </span>;
}
