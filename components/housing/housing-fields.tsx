"use client";
import { useT } from "../../lib/i18n/client";


import { ArrowUpRight, LocateFixed, Map, Search } from "lucide-react";
import { useId, useState } from "react";
import { choices, fields, roomOptions, type Criteria, type Field } from "../../lib/housing/contract";
import { accessOptions, equipmentOptions, fold, municipalityDistricts, radiusOptions } from "../../lib/housing/suggestions";
import { countrySuggestions } from "../../lib/mobility/countries";
import { CapyMascot } from "../capy-mascot";
import { MultiField, SuggestionField } from "./suggestion-fields";
import styles from "./housing.module.css";

const radiusSuggestions = [
  ...radiusOptions.map((value) => ({ label: value + " km", value })),
  { label: "Personnalisé", value: "custom" },
  { label: "Sans rayon", value: "" },
];
const numericFields = ["radius", "commute", "budget", "deposit", "surface", "rooms", "duration"];
const integers = ["commute", "rooms", "duration"];

export function Choices({ label, value, onChange, options, noClear = false }: {
  label: string; value: string; onChange: (value: string) => void;
  options: readonly { value: string; label: string }[]; noClear?: boolean;
}) {
  const t = useT();
  return <fieldset className={styles.choices}><legend>{t(label)}</legend>
    <div className={styles.row}>{options.map((item) =>
      <button key={item.value} type="button" aria-pressed={value === item.value}
        onClick={() => onChange(!noClear && value === item.value ? "" : item.value)}>{t(item.label)}</button>)}</div>
  </fieldset>;
}

function RadiusField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const t = useT();
  const [custom, setCustom] = useState(false);
  const isPreset = radiusOptions.some((option) => option === value);
  return <div className={styles.stack}>
    <SuggestionField label={t("Rayon de recherche")} value={value && isPreset && !custom ? value + " km" :
      custom || !!value ? "Personnalisé" : ""} placeholder={t("Choisir un rayon")} options={radiusSuggestions} chooseOnly
      onChange={(option) => { setCustom(option === "custom"); onChange(option === "custom" ? "" : option); }} />
    {(custom || (!!value && !isPreset)) && <label>{t("Rayon personnalisé (km)")}<input type="number" min=".01" max="500" step=".01" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>}
  </div>;
}

export function HousingField({ field, criteria, onChange, local = false }: {
  field: Field; criteria: Criteria; onChange: (value: string) => void; local?: boolean;
}) {
  const t = useT();
  const countries = countrySuggestions(t.locale);
  const value = criteria[field] ?? "";
  const id = useId();
  const label = fields[field] + (local ? " · filtre" : "");
  const country = countries.find((item) => [item.label, item.value].some((name) => fold(name) === fold(criteria.country?.trim() ?? "")))?.hint;
  const isFrance = !criteria.country || country === "FR";
  switch (field) {
    case "country":
      return <SuggestionField label={t(label)} name={field} value={value} onChange={onChange} options={countries} placeholder="France" />;
    case "city":
      return <SuggestionField label={t(label)} name={field} value={value} onChange={onChange} placeholder="Paris, Lyon…"
        remote={isFrance || country ? { kind: "city", country: country ?? "FR" } : undefined}
        hint={t(isFrance || country ? "Saisis au moins deux lettres." : "Saisis le nom de la ville.")} />;
    case "district": {
      const options = isFrance ? municipalityDistricts(country, criteria.city ?? "") : [];
      return <SuggestionField label={t(label)} name={field} value={value} onChange={onChange}
        options={options.length ? options : undefined} hint={t("Saisis un arrondissement si la ville en possède.")} placeholder={t("Tous les arrondissements")} />;
    }
    case "neighborhood":
      return <SuggestionField label={t(label)} name={field} value={value} onChange={onChange} placeholder={t("Tous les quartiers")}
        hint={t("Saisis un quartier de cette ville.")}
        remote={isFrance && fold(criteria.city?.trim() ?? "") === "paris" ? {
          kind: "neighborhood", country: "FR", city: "Paris", district: criteria.district ?? "",
        } : undefined} />;
    case "radius":
      return <RadiusField value={value} onChange={onChange} />;
    case "equipment":
      return <MultiField label={t(label)} value={value} onChange={onChange} options={equipmentOptions} />;
    case "accessibility":
      return <MultiField label={t(label)} value={value} onChange={onChange} options={accessOptions} allowOther={!local} />;
    case "exactRooms":
      return <Choices label={t(label)} value={value} onChange={onChange}
        options={Object.entries(roomOptions).sort(([a], [b]) => a === "studio" ? -1 : b === "studio" ? 1 : 0)
          .map(([value, label]) => ({ value, label }))} />;
    case "available":
    case "verifiedAccess":
      return <label className={styles.check}><input type="checkbox" checked={value === "true"}
        onChange={(event) => onChange(event.target.checked ? "true" : "")} />{t(fields[field])}</label>;
    case "furnished":
    case "charges":
    case "type":
    case "anchor": {
      const options = choices[field].filter((item) => item !== choices.anchor[0] || value === item);
      return <Choices label={t(label)} value={value} onChange={onChange} options={[
        { label: field === "type" ? "Tous types" : field === "anchor" ? "Sans référence" : "Indifférent", value: "" },
        ...options.map((item) => ({ label: item, value: item })),
      ]} />;
    }
    default:
      return <label htmlFor={id}>{t(label)}<input id={id} name={local ? undefined : field} value={value} maxLength={160}
        onChange={(event) => onChange(event.target.value)} placeholder={t(field === "budget" ? "Ex. 850" : undefined)}
        type={field === "moveIn" ? (value.length === 7 ? "month" : "date") : numericFields.includes(field) ? "number" : "text"}
        min={field === "deposit" ? 0 : numericFields.includes(field) ? 1 : undefined}
        step={numericFields.includes(field) && !integers.includes(field) ? ".01" : undefined} /></label>;
  }
}

export function SearchButton({ searching, disabled }: { searching: boolean; disabled: boolean }) {
  const t = useT();
  return <div className={styles.launch} data-searching={searching}>
    <button className={styles.signature} type="submit" aria-disabled={disabled}>
      <Search size={22} aria-hidden="true" /><span>{t("LAISSER CAPPY CHERCHER")}</span><ArrowUpRight size={22} aria-hidden="true" />
    </button>
    <span className={styles.explorer} aria-hidden="true">
      <CapyMascot role="logement" size="sm" />
      <span className={styles.explorerMap}><Map size={23} /></span>
      <span className={styles.explorerLens}><Search size={25} /></span>
      <span className={styles.exclaim}>!</span>
    </span>
    {searching && <p className={styles.searchProgress} role="status"><LocateFixed size={17} aria-hidden="true" />{t(" Cappy cherche sur le Web…")}</p>}
  </div>;
}
