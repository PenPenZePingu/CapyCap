"use client";

import { useT } from "../../lib/i18n/client";
import { ArrowUpRight, Heart, House, MapPin } from "lucide-react";
import type { Lead, Listing } from "../../lib/housing/contract";
import { listingForLead } from "../../lib/housing/discovery";
import styles from "../career/career.module.css";

export function HousingLeads({ leads, headingId, favorite, toggleFavorite }: {
  leads: Lead[]; headingId: string; favorite: (listing: Listing) => boolean; toggleFavorite: (listing: Listing) => void;
}) {
  const t = useT();
  if (!leads.length) return null;
  return <section className={styles.leads} aria-labelledby={headingId}>
    <div className={styles.header}>
      <h3 id={headingId}>{t("Pistes à consulter")}</h3>
      <p className={styles.counter}>{t(leads.length)}{t(" piste")}{t(leads.length !== 1 ? "s" : "")}</p>
    </div>
    <div className={styles.gallery}>{leads.map((lead) => {
      const listing = listingForLead(lead);
      const saved = favorite(listing);
      return <article key={lead.url} className={styles.offer} aria-label={t(lead.title)}>
        <div className={styles.deck}>
          <div className={styles.back} aria-hidden="true" />
          <div className={styles.front}>
            <div className={styles.offerArt}><House size={55} strokeWidth={1.7} aria-hidden="true" />
              <button type="button" className={styles.heart} aria-pressed={saved}
                aria-label={t(saved ? "Retirer des favoris" : "Ajouter aux favoris")} onClick={() => toggleFavorite(listing)}>
                <Heart size={20} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.offerCopy}>
              <p className={styles.employer}>{t(lead.source)}</p>
              <h3 title={t(lead.title)}>{t(lead.title)}</h3>
              <p className={styles.place}><MapPin size={15} aria-hidden="true" />{listing.location}</p>
              <div className={styles.pills}><span>{t(lead.kind === "directory" ? "Catalogue" : "Annonce à vérifier")}</span></div>
              <a className={styles.cardLink} href={lead.url} target="_blank" rel="noopener noreferrer">{t("Ouvrir la source ")}<ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </article>;
    })}</div>
  </section>;
}
