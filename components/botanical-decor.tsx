"use client";

import { useInView } from "motion/react";
import { useRef } from "react";

export function BotanicalDecor({ scene }: { scene: string }) {
  const garden = useRef<HTMLDivElement>(null);
  const visible = useInView(garden, { amount: .12 });

  return <div className="botanical-decor" data-visible={visible} ref={garden} aria-hidden="true">
    <span className="botanical-cloud" />
    <span className="botanical-leaves" />
    <span className="botanical-leaves-secondary" />
    <span className="botanical-flower" />
    {(scene === "emploi" || scene === "mobilite") && <span className="botanical-ribbon" />}
    {(scene === "emploi" || scene === "candidatures") && <span className="botanical-paper" />}
    <span className="botanical-spark" /><span className="botanical-spark" /><span className="botanical-spark" />
    {scene === "accueil" && <><span className="botanical-petal" /><span className="botanical-petal" /><span className="botanical-petal" /></>}
  </div>;
}
