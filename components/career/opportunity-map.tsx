"use client";

import { Map } from "lucide-react";
import { lazy, Suspense, useId, useState } from "react";
import type { Opportunity } from "../../lib/career/contract";
import styles from "./career.module.css";

const MapContent = lazy(() => import("./opportunity-map-content"));

export function OpportunityMap({ offers }: { offers: Opportunity[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!offers.length) return null;
  return <section className={styles.stack}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <Map size={18} aria-hidden="true" /> {open ? "Masquer la carte des offres" : "Afficher la carte des offres"}
    </button>
    {open && <div id={id}>
      <Suspense fallback={<p role="status">Chargement de la carte…</p>}>
        <MapContent offers={offers} />
      </Suspense>
    </div>}
  </section>;
}
