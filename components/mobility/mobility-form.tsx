"use client";

import { useT } from "../../lib/i18n/client";
import { useMemo, useState, type FormEvent } from "react";
import type { CountryOption } from "../../lib/mobility/countries";
import {
  durationUnits, hostMaxLength, mobilityTypes, readProfile, sameProfile, type MobilityProfile,
} from "../../lib/mobility/profile";
import type { MobilityPlan } from "../../lib/mobility/storage";
import styles from "./mobility.module.css";

type Draft = Record<keyof MobilityProfile, string>;

const defaultDraft: Draft = {
  nationality: "", residence: "", destination: "", type: "", durationAmount: "",
  durationUnit: "months", departure: "", host: "",
};

const countryFields = [
  { name: "nationality", label: "Nationalité" },
  { name: "residence", label: "Pays de résidence" },
  { name: "destination", label: "Pays de destination" },
] as const;

type MobilityFormProps = {
  countries: CountryOption[];
  plan: MobilityPlan | null;
  onSave: (profile: MobilityProfile) => void;
};

export function MobilityForm({ countries, plan, onSave }: MobilityFormProps) {
  const t = useT();
  const [changes, setChanges] = useState<Partial<Draft>>({});
  const [showError, setShowError] = useState(false);

  const savedFields = plan ? { ...plan.profile, durationAmount: String(plan.profile.durationAmount) } : defaultDraft;
  const fields = { ...savedFields, ...changes };
  const profile = readProfile({ ...fields, durationAmount: Number(fields.durationAmount) });
  const resetsProgress = plan && plan.completed.length > 0 && profile && !sameProfile(plan.profile, profile);
  const countryOptions = useMemo(
    () => countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>),
    [countries],
  );

  function change(field: keyof Draft, value: string) {
    setChanges((current) => ({ ...current, [field]: value }));
    setShowError(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) {
      setShowError(true);
      return;
    }
    onSave(profile);
    setChanges({});
    setShowError(false);
  }

  return (
    <section className={"module-card " + styles.panel} aria-labelledby="mobility-form-title">
      <h2 id="mobility-form-title">{t("Votre dossier")}</h2>
      <p className={styles.description}>{t("Ces informations servent à adapter les points à vérifier à votre séjour.")}</p>
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.formGrid}>
          {countryFields.map(({ name, label }) => (
            <label key={name} className={styles.field}>
              <span>{t(label)}</span>
              <select name={name} value={fields[name]} onChange={(event) => change(name, event.target.value)} required>
                <option value="">{t("Choisir un pays")}</option>
                {t(countryOptions)}
              </select>
            </label>
          ))}
          <label className={styles.field}>
            <span>{t("Type de mobilité")}</span>
            <select name="type" value={fields.type} onChange={(event) => change("type", event.target.value)} required>
              <option value="">{t("Choisir un type")}</option>
              {Object.entries(mobilityTypes).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <fieldset className={styles.duration}>
            <legend>{t("Durée du séjour")}</legend>
            <div>
              <input name="durationAmount" type="number" inputMode="numeric" min={1} step={1} required
                value={fields.durationAmount} onChange={(event) => change("durationAmount", event.target.value)}
                aria-label={t("Nombre de jours, semaines, mois ou années")} placeholder={t("Ex. 4")} />
              <select name="durationUnit" value={fields.durationUnit} aria-label={t("Unité de durée")}
                onChange={(event) => change("durationUnit", event.target.value)} required>
                {Object.entries(durationUnits).map(([value, [, label]]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </div>
          </fieldset>
          <label className={styles.field}>
            <span>{t("Date de départ")}</span>
            <input name="departure" type="date" value={fields.departure}
              onChange={(event) => change("departure", event.target.value)} required />
          </label>
          <label className={styles.field + " " + styles.fullField}>
            <span>{t("Établissement ou programme d’accueil ")}<span className={styles.optional}>{t("(facultatif)")}</span></span>
            <input name="host" type="text" maxLength={hostMaxLength} value={fields.host}
              onChange={(event) => change("host", event.target.value)} placeholder={t("Ex. Université d’accueil")} />
          </label>
        </div>

        {showError && <p className={styles.error} role="alert">{t("Vérifiez le pays, la date et la durée saisis. La durée doit être un nombre entier positif.")}</p>}
        {resetsProgress && <p className={styles.warning}>{t("Si vous enregistrez ce nouveau dossier, les tâches repasseront à « À faire ».")}</p>}
        <div className={styles.formActions}>
          <button className={styles.primaryButton} type="submit">
            {t(plan ? "Mettre à jour la checklist" : "Générer ma checklist")}
          </button>
          <p>{t("Le dossier et les cases cochées sont sauvegardés dans ce navigateur.")}</p>
        </div>
      </form>
    </section>
  );
}
