"use client";

import { useInView } from "motion/react";
import { useRef } from "react";

export function BotanicalDecor({ petals }: { petals: boolean }) {
  const garden = useRef<HTMLDivElement>(null);
  const visible = useInView(garden, { amount: .12 });

  return <div className="botanical-decor" data-visible={visible} ref={garden} aria-hidden="true">
    <span className="botanical-cloud" />
    <span className="botanical-leaves" />
    <span className="botanical-flower" />
    {petals && <><span className="botanical-petal" /><span className="botanical-petal" /><span className="botanical-petal" /></>}
  </div>;
}
