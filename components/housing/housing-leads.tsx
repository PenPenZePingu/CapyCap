import { ArrowUpRight, MapPin } from "lucide-react";
import type { Lead } from "../../lib/housing/contract";
import styles from "./housing.module.css";

export function HousingLeads({ leads, headingId }: { leads: Lead[]; headingId: string }) {
  if (!leads.length) return null;
  return <section className={styles.leadsSection} aria-labelledby={headingId}>
    <div className={styles.resultsHeader}>
      <h3 id={headingId}>Pistes à consulter</h3>
      <p className={styles.leadCount}>{leads.length} piste{leads.length !== 1 ? "s" : ""}</p>
    </div>
    <div className={styles.leadGrid}>{leads.map((lead) => <article key={lead.url} className={styles.lead}>
      <span className={styles.sourceSticker}>{lead.source}</span>
      <h4>{lead.title}</h4>
      <p className={styles.leadPlace}><MapPin size={16} aria-hidden="true" />{lead.location ?? "Localisation non confirmée"}</p>
      <p>{lead.kind === "directory" ? "Plusieurs logements à consulter" : "Informations à vérifier"}</p>
      <a className={styles.originalLink} href={lead.url} target="_blank" rel="noopener noreferrer">
        Explorer les offres <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </article>)}</div>
  </section>;
}
