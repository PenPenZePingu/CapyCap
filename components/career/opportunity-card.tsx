"use client";
import { useT } from "../../lib/i18n/client";


import { ArrowUpRight, BriefcaseBusiness, Heart, MapPin } from "lucide-react";
import { useId, useRef } from "react";
import { formatLocale, type Locale } from "../../lib/i18n/locale";
import { describeDeadline, dueGroup } from "../../lib/career/dates";
import type { Opportunity } from "../../lib/career/contract";
import type { Match } from "../../lib/career/matching";
import styles from "./career.module.css";

export function salaryLabel(offer: Opportunity, locale: Locale = "fr") {
  if (!offer.salary) return "Rémunération non renseignée";
  const { min, max, currency, period } = offer.salary;
  const format = formatLocale(locale);
  const units = locale === "en" ? { month: "month", year: "year", hour: "hour" } : { month: "mois", year: "an", hour: "heure" };
  return min.toLocaleString(format) + (max && max !== min ? "–" + max.toLocaleString(format) : "") + " " + currency +
    " / " + units[period];
}

export function OpportunityFacts({ offer, full = false }: { offer: Opportunity; full?: boolean }) {
  const t = useT();
  const facts: [string, string | undefined][] = [
    ["Lieu", offer.location], ["Pays", offer.country], ["Contrat", offer.type], ["Organisation du travail", offer.mode],
    ["Durée", offer.duration ? offer.duration + " mois" : undefined], ["Rémunération", salaryLabel(offer, t.locale)], ["Publication", offer.published?.slice(0, 10)],
    ["Début", offer.start], ["Temps de travail", offer.workTime], ["Heures / semaine", offer.hours?.toString()],
    ["Études", offer.education], ["Expérience", offer.experience], ["Langues", offer.languages?.join(", ")],
    ["Secteur", offer.sector], ["Instructions", offer.instructions],
    ["Distance approximative", offer.distanceKm === undefined ? undefined : offer.distanceKm.toFixed(1) + " km entre centres de communes"],
  ];
  return <div className={styles.stack}>
    <p><strong>{t(describeDeadline(offer.deadline))}</strong>{t(offer.deadline?.date && dueGroup(offer.deadline) === 0 ? " · En retard" : "")}</p>
    {offer.deadline?.evidence && <p className={styles.muted}>{t("Source de l’échéance · « ")}{t(offer.deadline.evidence)} »</p>}
    <dl className={styles.facts}>{facts.filter(([, value]) => full || value).map(([label, value]) =>
      <div key={label}><dt>{t(label)}</dt><dd>{t(value ?? "Non renseigné")}</dd></div>)}</dl>
    {offer.missions.length > 0 && <ul>{offer.missions.map((mission, index) => <li key={index}>{t(mission)}</li>)}</ul>}
    {offer.skills.length > 0 && <ul>{offer.skills.map((skill, index) => <li key={index}>{t(skill)}</li>)}</ul>}
    {full && <details><summary>{t("Description publiée")}</summary><p className={styles.description}>{offer.description}</p></details>}
    <p className={styles.muted}>{t(offer.source)}{t(" · relevé le ")}{t(new Date(offer.retrieved).toLocaleDateString(t.formatLocale))}{t(" · disponibilité à confirmer sur le site d’origine")}</p>
  </div>;
}

export function explanation(match: Match) {
  return [
    match.yes.length ? "Correspondances · " + match.yes.join(", ") : "",
    match.profile.length ? "Éléments de ton profil cités dans l’offre · " + match.profile.join(", ") : "",
    match.no.length ? "Écarts · " + match.no.join(", ") : "",
    match.unknown.length ? "À vérifier · " + match.unknown.join(", ") : "",
  ].filter(Boolean).join("\n") || "Affiche les détails de l’offre et les conditions à confirmer.";
}

export function OpportunityCard({ offer, match, index, favorite, toggle, select }: {
  offer: Opportunity; match: Match; index: number; favorite: boolean; toggle: () => void; select: () => void;
}) {
  const t = useT();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => { select(); dialog.current?.showModal(); };
  return <article className={styles.offer} aria-labelledby={id + "-title"}>
    <div className={styles.deck}>
      <div className={styles.back} data-career-layer="info"><div className={styles.strip}>
        {offer.missions[0] && <span title={t(offer.missions[0])}>{t(offer.missions[0])}</span>}
        {offer.skills[0] && <span title={t(offer.skills[0])}>{t(offer.skills[0])}</span>}
        <span title={t(describeDeadline(offer.deadline))}>{t(describeDeadline(offer.deadline))}</span>
        <a href={offer.url} target="_blank" rel="noopener noreferrer">{t("Voir l’offre ")}<ArrowUpRight size={13} /></a>
        <button type="button" onClick={open}>{t("Pourquoi cette offre ?")}</button>
      </div></div>
      <div className={styles.front} data-career-layer="photo">
        <div className={styles.offerArt}><BriefcaseBusiness size={55} strokeWidth={1.7} aria-hidden="true" />
          <button type="button" className={styles.heart} aria-pressed={favorite}
            aria-label={t(favorite ? "Retirer des favoris" : "Ajouter aux favoris")} onClick={toggle}><Heart size={20} fill={favorite ? "currentColor" : "none"} /></button></div>
        <div className={styles.offerCopy}>
          <p className={styles.employer}>{offer.employer}</p>
          <h3 id={id + "-title"} title={offer.title}>{t(index)}. {offer.title}</h3>
          <p className={styles.place}><MapPin size={15} aria-hidden="true" />{t(offer.location ?? "Lieu à vérifier")}</p>
          <div className={styles.pills}><span>{t(offer.type ?? "Contrat à vérifier")}</span>{offer.duration && <span>{t(offer.duration)}{t(" mois")}</span>}</div>
          <p>{t(salaryLabel(offer, t.locale))}</p>
          <p className={styles.muted}>{t(match.yes.length ? match.yes.length + " critère" + (match.yes.length === 1 ? " confirmé" : "s confirmés") : "Correspondance à préciser")}</p>
          <button type="button" onClick={open}>{t("Voir les détails")}</button>
        </div>
      </div>
    </div>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={id + "-dialog"}>
      <div className={styles.row}><h3 id={id + "-dialog"}>{offer.title}</h3><form method="dialog"><button autoFocus>{t("Fermer")}</button></form></div>
      <p>{offer.employer}</p>
      <OpportunityFacts offer={offer} full />
      <details open><summary>{t("Pourquoi cette offre ?")}</summary><p className={styles.description}>{t(explanation(match))}</p></details>
      <a className={styles.action} href={offer.url} target="_blank" rel="noopener noreferrer">{t("Voir l’offre originale ")}<ArrowUpRight size={17} /></a>
    </dialog>
  </article>;
}
