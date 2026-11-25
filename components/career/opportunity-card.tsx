"use client";

import { ArrowUpRight, BriefcaseBusiness, Heart, MapPin } from "lucide-react";
import { useId, useRef } from "react";
import { describeDeadline, dueGroup } from "../../lib/career/dates";
import type { Opportunity } from "../../lib/career/contract";
import type { Match } from "../../lib/career/matching";
import styles from "./career.module.css";

export function salaryLabel(offer: Opportunity) {
  if (!offer.salary) return "Rémunération non renseignée";
  const { min, max, currency, period } = offer.salary;
  return min.toLocaleString("fr-FR") + (max && max !== min ? "–" + max.toLocaleString("fr-FR") : "") + " " + currency +
    " / " + ({ month: "mois", year: "an", hour: "heure" })[period];
}

export function OpportunityFacts({ offer, full = false }: { offer: Opportunity; full?: boolean }) {
  const facts: [string, string | undefined][] = [
    ["Lieu", offer.location], ["Pays", offer.country], ["Contrat", offer.type], ["Organisation du travail", offer.mode],
    ["Durée", offer.duration ? offer.duration + " mois" : undefined], ["Rémunération", salaryLabel(offer)], ["Publication", offer.published?.slice(0, 10)],
    ["Début", offer.start], ["Temps de travail", offer.workTime], ["Heures / semaine", offer.hours?.toString()],
    ["Études", offer.education], ["Expérience", offer.experience], ["Langues", offer.languages?.join(", ")],
    ["Secteur", offer.sector], ["Instructions", offer.instructions],
    ["Distance approximative", offer.distanceKm === undefined ? undefined : offer.distanceKm.toFixed(1) + " km entre centres de communes"],
  ];
  return <div className={styles.stack}>
    <p><strong>{describeDeadline(offer.deadline)}</strong>{offer.deadline?.date && dueGroup(offer.deadline) === 0 ? " · En retard" : ""}</p>
    {offer.deadline?.evidence && <p className={styles.muted}>Source de l’échéance · « {offer.deadline.evidence} »</p>}
    <dl className={styles.facts}>{facts.filter(([, value]) => full || value).map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value ?? "Non renseigné"}</dd></div>)}</dl>
    {offer.missions.length > 0 && <ul>{offer.missions.map((mission, index) => <li key={index}>{mission}</li>)}</ul>}
    {offer.skills.length > 0 && <ul>{offer.skills.map((skill, index) => <li key={index}>{skill}</li>)}</ul>}
    {full && <details><summary>Description publiée</summary><p className={styles.description}>{offer.description}</p></details>}
    <p className={styles.muted}>{offer.source} · relevé le {new Date(offer.retrieved).toLocaleDateString("fr-FR")} · disponibilité à confirmer sur le site d’origine</p>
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
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => { select(); dialog.current?.showModal(); };
  return <article className={styles.offer} aria-labelledby={id + "-title"}>
    <div className={styles.deck}>
      <div className={styles.back} data-career-layer="info"><div className={styles.strip}>
        {offer.missions[0] && <span title={offer.missions[0]}>{offer.missions[0]}</span>}
        {offer.skills[0] && <span title={offer.skills[0]}>{offer.skills[0]}</span>}
        <span title={describeDeadline(offer.deadline)}>{describeDeadline(offer.deadline)}</span>
        <a href={offer.url} target="_blank" rel="noopener noreferrer">Voir l’offre <ArrowUpRight size={13} /></a>
        <button type="button" onClick={open}>Pourquoi cette offre ?</button>
      </div></div>
      <div className={styles.front} data-career-layer="photo">
        <div className={styles.offerArt}><BriefcaseBusiness size={55} strokeWidth={1.7} aria-hidden="true" />
          <button type="button" className={styles.heart} aria-pressed={favorite}
            aria-label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={toggle}><Heart size={20} fill={favorite ? "currentColor" : "none"} /></button></div>
        <div className={styles.offerCopy}>
          <p className={styles.employer}>{offer.employer}</p>
          <h3 id={id + "-title"} title={offer.title}>{index}. {offer.title}</h3>
          <p className={styles.place}><MapPin size={15} aria-hidden="true" />{offer.location ?? "Lieu à vérifier"}</p>
          <div className={styles.pills}><span>{offer.type ?? "Contrat à vérifier"}</span>{offer.duration && <span>{offer.duration} mois</span>}</div>
          <p>{salaryLabel(offer)}</p>
          <p className={styles.muted}>{match.yes.length ? match.yes.length + " critère" + (match.yes.length === 1 ? " confirmé" : "s confirmés") : "Correspondance à préciser"}</p>
          <button type="button" onClick={open}>Voir les détails</button>
        </div>
      </div>
    </div>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={id + "-dialog"}>
      <div className={styles.row}><h3 id={id + "-dialog"}>{offer.title}</h3><form method="dialog"><button autoFocus>Fermer</button></form></div>
      <p>{offer.employer}</p>
      <OpportunityFacts offer={offer} full />
      <details open><summary>Pourquoi cette offre ?</summary><p className={styles.description}>{explanation(match)}</p></details>
      <a className={styles.action} href={offer.url} target="_blank" rel="noopener noreferrer">Voir l’offre originale <ArrowUpRight size={17} /></a>
    </dialog>
  </article>;
}
