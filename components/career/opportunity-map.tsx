"use client";
import { useT } from "../../lib/i18n/client";


import { Map } from "lucide-react";
import { lazy, Suspense, useId, useState } from "react";
import type { Opportunity } from "../../lib/career/contract";
import styles from "./career.module.css";

const MapContent = lazy(() => import("./opportunity-map-content"));

export function OpportunityMap({ offers }: { offers: Opportunity[] }) {
  const t = useT();
  const [open, setOpen] = useState(true);
  const id = useId();
  return <section className={styles.stack} aria-label={t("Carte des offres d’emploi")}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <Map size={18} aria-hidden="true" /> {t(open ? "Masquer la carte des offres" : "Afficher la carte des offres")}
    </button>
    <div id={id} hidden={!open}>
      {open && <Suspense fallback={<p role="status">{t("Chargement de la carte…")}</p>}>
        <MapContent key={offers.map(({ id }) => id).sort().join("|")} offers={offers} />
      </Suspense>}
    </div>
  </section>;
}
