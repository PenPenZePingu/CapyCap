"use client";

import { useT } from "../../lib/i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { eventDate } from "../../lib/events/contract";
import { planningCategories, validPlanningDraft, type DateRange, type PlanningDraft } from "../../lib/planning/contract";
import styles from "./planning.module.css";

export function PlanningDialog({ initial, heading, dates, lockDetails, onSave, onCancel, onDelete }: {
  initial: PlanningDraft; heading: string; dates?: DateRange; lockDetails?: boolean;
  onSave: (draft: PlanningDraft) => boolean; onCancel: () => void; onDelete?: () => boolean;
}) {
  const t = useT();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function update<K extends keyof PlanningDraft>(field: K, value: PlanningDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value,
      ...(field === "startDate" && typeof value === "string" &&
        (value > current.endDate || current.startDate === current.endDate) ? { endDate: value } : {}),
    }));
    setError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const item = { ...draft, title: draft.title.trim() };
    if (!validPlanningDraft(item, dates)) {
      setError(t("Choisis une fin après le début et des dates comprises dans la période proposée."));
      return;
    }
    if (!onSave(item)) setError(t("Le navigateur n’a pas pu enregistrer ce créneau."));
  }

  const fixedDay = dates && dates.from === dates.to;
  return <dialog className={styles.dialog} ref={dialog} aria-label={heading}
    onCancel={(event) => { event.preventDefault(); onCancel(); }}>
    <form onSubmit={submit}>
      <header className={styles.dialogHeader}>
        <h3>{heading}</h3>
        <button className={styles.icon} type="button" onClick={onCancel} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      </header>
      {lockDetails ? <p><strong>{draft.title}</strong> · {t(draft.category)}</p> : <div className={styles.fields}>
        <label>{t("Nom")}<input required maxLength={160} value={draft.title} onChange={(e) => update("title", e.target.value)} /></label>
        <label>{t("Catégorie")}<select value={draft.category} onChange={(e) => {
          const selected = planningCategories.find((category) => category === e.target.value);
          if (selected) update("category", selected);
        }}>{planningCategories.map((category) => <option key={category} value={category}>{t(category)}</option>)}</select></label>
      </div>}
      {fixedDay && <p><time dateTime={dates.from}>{eventDate(dates.from, t.formatLocale)}</time></p>}
      {dates && !fixedDay && <p>{t(`Du ${eventDate(dates.from, t.formatLocale)} au ${eventDate(dates.to, t.formatLocale)}`)}</p>}
      <div className={styles.fields}>
        {!fixedDay && <label>{t("Date de début")}<input type="date" required min={dates?.from} max={dates?.to}
          value={draft.startDate} onChange={(e) => update("startDate", e.target.value)} /></label>}
        {!fixedDay && <label>{t("Date de fin")}<input type="date" required min={draft.startDate || dates?.from} max={dates?.to}
          value={draft.endDate} onChange={(e) => update("endDate", e.target.value)} /></label>}
        <label>{t("Heure de début")}<input type="time" required value={draft.startTime} onChange={(e) => update("startTime", e.target.value)} /></label>
        <label>{t("Heure de fin")}<input type="time" required value={draft.endTime} onChange={(e) => update("endTime", e.target.value)} /></label>
      </div>
      <label className={styles.check}><input type="checkbox" checked={draft.remind} onChange={(e) => update("remind", e.target.checked)} /> {t("Ajouter aux rappels de Cappy")}</label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <footer className={styles.toolbar}>
        <button className={styles.primary} type="submit">{lockDetails ? t("Enregistrer le créneau") : t("Enregistrer")}</button>
        {onDelete && <button type="button" onClick={() => { if (!onDelete()) setError(t("Le créneau n’a pas pu être supprimé.")); }}>{t("Supprimer le créneau")}</button>}
        <button type="button" onClick={onCancel}>{t("Annuler")}</button>
      </footer>
    </form>
  </dialog>;
}
