"use client";
import { useT } from "../../lib/i18n/client";


import { Plus, Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { careerFields, careerOptions, keywordSuggestions, type CareerCriteria, type CareerField } from "../../lib/career/contract";
import { normalizeText } from "../../lib/career/dates";
import { countrySuggestions } from "../../lib/mobility/countries";
import { SuggestionField } from "../housing/suggestion-fields";
import styles from "./career.module.css";

const primary: CareerField[] = ["country", "city", "region", "area", "sector", "mode"];
const advanced: CareerField[] = ["radius", "salary", "months", "start", "published", "education", "experience", "languages", "workTime", "hours", "exclude"];
const filters: CareerField[] = ["employer", "country", "city", "mode", "salary", "months", "sector", "education", "languages", "experience"];

function Types({ criteria, set }: { criteria: CareerCriteria; set: (next: CareerCriteria) => void }) {
  const t = useT();
  return <fieldset className={styles.cluster}><legend>{t("Types d’opportunité")}</legend>
    <div className={styles.pills}>{careerOptions.types.map((type) => <button key={type} type="button"
      aria-pressed={criteria.types?.includes(type) ?? false} onClick={() => set({ ...criteria,
        types: criteria.types?.includes(type) ? criteria.types.filter((value) => value !== type) : [...(criteria.types ?? []), type],
      })}>{t(type)}</button>)}</div>
  </fieldset>;
}

function Field({ field, criteria, set }: { field: CareerField; criteria: CareerCriteria; set: (next: CareerCriteria) => void }) {
  const t = useT();
  const countries = countrySuggestions(t.locale);
  const value = criteria[field] ?? "";
  const label = careerFields[field];
  const edit = (value: string) => set(field === "country" && value !== criteria.country ?
    { ...criteria, country: value, city: "", region: "" } : { ...criteria, [field]: value });
  if (field === "country") return <SuggestionField label={t(label)} value={value} onChange={edit} options={countries} placeholder="France" />;
  if (field === "city") {
    const code = countries.find(({ value, label }) => [value, label].some((name) => normalizeText(name) === normalizeText(criteria.country ?? "")))?.hint;
    return <SuggestionField label={t(label)} value={value} onChange={edit} placeholder="Paris, Pau…"
      remote={!criteria.country || code ? { kind: "city", country: code ?? "FR" } : undefined} hint={t("Saisis au moins deux lettres.")} />;
  }
  if (field === "sector" || field === "mode" || field === "workTime") return <label>{t(label)}
    <select value={value} onChange={(event) => edit(event.target.value)}><option value="">{t("Indifférent")}</option>
      {careerOptions[field].map((option) => <option key={option} value={option}>{t(option)}</option>)}</select>
  </label>;
  const numeric = ["radius", "salary", "months", "hours"].includes(field);
  return <label>{t(label)}<input type={numeric ? "number" : field === "start" || field === "published" ? "date" : "text"}
    min={numeric ? 1 : undefined} step={field === "salary" ? ".01" : undefined} maxLength={160} value={value}
    placeholder={t(field === "languages" ? "Anglais, français…" : undefined)} onChange={(event) => edit(event.target.value)} /></label>;
}

export function SearchFields({ criteria, set, search, busy, submitLabel = "Laisser Cappy chercher", busyLabel = "Cappy cherche…" }: {
  criteria: CareerCriteria; set: (next: CareerCriteria) => void; search: (criteria: CareerCriteria) => void; busy: boolean;
  submitLabel?: string; busyLabel?: string;
}) {
  const t = useT();
  const [term, setTerm] = useState("");
  const suggestions = keywordSuggestions(term, criteria.sector).filter((value) =>
    !(criteria.keywords ?? []).some((keyword) => normalizeText(keyword.text) === normalizeText(value)));
  function withTerm(value: string) {
    const text = value.trim();
    const old = criteria.keywords ?? [];
    return !text || old.length >= 12 || old.some((item) => normalizeText(item.text) === normalizeText(text)) ?
      criteria : { ...criteria, keywords: [...old, { text, required: false }] };
  }
  function add(value: string) { set(withTerm(value)); setTerm(""); }
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = withTerm(term);
    set(next); setTerm(""); search(next);
  }
  return <form className={styles.stack} onSubmit={submit}>
    <fieldset disabled={busy} className={styles.stack}>
      <Types criteria={criteria} set={set} />
      <div className={styles.fields}>{primary.map((field) => <Field key={field} field={field} criteria={criteria} set={set} />)}</div>
      <div className={styles.pills}>
        <label className={styles.check}><input type="checkbox" checked={criteria.international ?? false}
          onChange={(event) => set({ ...criteria, international: event.target.checked })} />{t("Recherche internationale")}</label>
        <label className={styles.check}><input type="checkbox" checked={criteria.mobility ?? false}
          onChange={(event) => set({ ...criteria, mobility: event.target.checked })} />{t("Mobilité acceptée")}</label>
      </div>
      <div className={styles.keywords}>
        <label>{t("Mots-clés")}<input value={term} maxLength={75} placeholder={t("Ex. développement international")}
          onChange={(event) => setTerm(event.target.value)} onKeyDown={(event) => {
            if (event.key === "Enter" && term.trim()) { event.preventDefault(); add(term); }
          }} /></label>
        <div className={styles.pills}>
          {term.trim() && <button type="button" onClick={() => add(term)}><Plus size={15} aria-hidden="true" />{t(" Ajouter « ")}{t(term)} »</button>}
          {suggestions.map((value) => <button type="button" key={value} onClick={() => add(value)}>{t(value)}</button>)}
        </div>
        {(criteria.keywords ?? []).length > 0 && <div className={styles.pills}>{criteria.keywords?.map((item) => <span className={styles.keyword} key={item.text}>
          <label className={styles.check}><input type="checkbox" checked={item.required} aria-label={t(item.text + " obligatoire")}
            onChange={(event) => set({ ...criteria, keywords: criteria.keywords?.map((keyword) =>
              keyword.text === item.text ? { ...keyword, required: event.target.checked } : keyword) })} />{t(item.text)}</label>
          <button type="button" aria-label={t("Retirer " + item.text)} onClick={() => set({ ...criteria,
            keywords: criteria.keywords?.filter((keyword) => keyword.text !== item.text) })}><X size={15} /></button>
        </span>)}</div>}
      </div>
      <details><summary>{t("Critères complémentaires")}</summary>
        <div className={styles.fields}>{advanced.map((field) => <Field key={field} field={field} criteria={criteria} set={set} />)}</div>
      </details>
      <details><summary>{t("Critères impératifs")}</summary><div className={styles.pills}>
        {[...primary, ...advanced].filter((field) => criteria[field] && field !== "exclude").map((field) => <label key={field} className={styles.check}>
          <input type="checkbox" checked={criteria.strict?.includes(field) ?? false} onChange={(event) => set({
            ...criteria, strict: event.target.checked ? [...(criteria.strict ?? []), field] : criteria.strict?.filter((value) => value !== field),
          })} />{t(careerFields[field])}</label>)}
      </div></details>
    </fieldset>
    <button className={styles.launch} disabled={busy} type="submit"><Search size={22} aria-hidden="true" />
      {t(busy ? busyLabel : submitLabel)}</button>
  </form>;
}

export function FilterFields({ criteria, set, deadline, setDeadline }: {
  criteria: CareerCriteria; set: (next: CareerCriteria) => void; deadline: boolean; setDeadline: (value: boolean) => void;
}) {
  const t = useT();
  return <details><summary>{t("Filtrer les offres déjà chargées")}</summary><div className={styles.stack}>
    <Types criteria={criteria} set={set} />
    <div className={styles.fields}>{filters.map((field) => <Field key={field} field={field} criteria={criteria} set={set} />)}</div>
    <label className={styles.check}><input type="checkbox" checked={deadline} onChange={(event) => setDeadline(event.target.checked)} />{t("Date limite connue")}</label>
  </div></details>;
}
