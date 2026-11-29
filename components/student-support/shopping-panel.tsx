"use client";

import { useState } from "react";
import { money, moneyCents } from "../../lib/student-support/budget";
import { stores, type ShoppingRequest, type ShoppingResult } from "../../lib/student-support/research-contract";
import { useStudentSupport } from "../../lib/student-support/store";
import { SourceLinks, useSupportResearch } from "./research-client";
import styles from "./student-support.module.css";

const names = Object.keys(stores);
const priceLabels = { published: "Prix publié", estimate: "Estimation", missing: "Tarif non trouvé" };

export function ShoppingPanel({ importPurchase }: { importPurchase: (label: string, category: string, cents: number) => void }) {
  const { profile } = useStudentSupport();
  const lookup = useSupportResearch<ShoppingResult>();
  const [mode, setMode] = useState<ShoppingRequest["mode"]>("groceries");
  const [city, setCity] = useState<string>();
  const [postcode, setPostcode] = useState<string>();
  const [request, setRequest] = useState({ groceries: "", laundry: "" });
  const [budget, setBudget] = useState("");
  const [diet, setDiet] = useState("");
  const [days, setDays] = useState(7);
  const [people, setPeople] = useState(1);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [websites, setWebsites] = useState({ groceries: "", laundry: "" });
  const [last, setLast] = useState<{ mode: ShoppingRequest["mode"]; budget: number | null }>();
  const [error, setError] = useState("");
  const groceries = mode === "groceries";
  const result = last?.mode === mode ? lookup.result : undefined;
  const total = result?.lines.reduce((sum, line) => sum + (line.cents ?? 0), 0) ?? 0;
  const missing = result?.lines.filter((line) => line.cents === undefined).length ?? 0;
  const includesEstimates = result?.lines.some((line) => line.kind === "estimate");

  return <div className={styles.stack}>
    <section className={styles.panel}>
      <h2>Conseils d’achat</h2>
      <div className={styles.switch} role="group" aria-label="Type d’achat">
        <button type="button" aria-pressed={groceries} onClick={() => setMode("groceries")}>Courses et repas</button>
        <button type="button" aria-pressed={!groceries} onClick={() => setMode("laundry")}>Laveries</button>
      </div>
      <form className={styles.stack} onSubmit={(event) => {
        event.preventDefault();
        const cap = groceries && budget.trim() ? moneyCents(budget) : null;
        if (groceries && budget.trim() && (cap === null || cap <= 0 || cap > 10_000_000)) {
          setError("Vérifie ton plafond en euros."); return;
        }
        setError("");
        setLast({ mode, budget: cap });
        void lookup.run({ action: "shopping", mode, city: city ?? profile.city, postcode: postcode ?? profile.postcode,
          request: request[mode], budget: cap, diet: groceries ? diet : "", days, people,
          preferred: names.filter((name) => choices[name] === "prefer"), excluded: names.filter((name) => choices[name] === "exclude"), website: websites[mode] });
      }}>
        <div className={styles.fields}>
          <label>Commune<input required value={city ?? profile.city} onChange={(e) => setCity(e.target.value)} maxLength={70} /></label>
          <label>Code postal<input inputMode="numeric" pattern="[0-9]{5}" maxLength={5} value={postcode ?? profile.postcode} onChange={(e) => setPostcode(e.target.value)} /></label>
          {groceries && <>
            <label>Régime alimentaire<select value={diet} onChange={(e) => setDiet(e.target.value)}>
              <option value="">Sans préférence</option><option>Végétarien</option><option>Végétalien</option><option>Pescétarien</option>
            </select></label>
            <label>Nombre de jours<input type="number" min={1} max={14} required value={days || ""} onChange={(e) => setDays(Number(e.target.value))} /></label>
            <label>Nombre de personnes<input type="number" min={1} max={12} required value={people || ""} onChange={(e) => setPeople(Number(e.target.value))} /></label>
            <label>Plafond (€)<input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Facultatif" /></label>
          </>}
        </div>
        <label>{groceries ? "Recette, menu ou besoin" : "Lavage ou séchage souhaité"}
          <textarea rows={3} required maxLength={450} value={request[mode]} onChange={(e) => setRequest({ ...request, [mode]: e.target.value })}
            placeholder={groceries ? "Des repas végétariens pour une semaine, dont un curry de pois chiches…" : "Une machine de 8 kg et un séchage, près de la gare…"} />
        </label>
        {groceries && <details className={styles.sources}><summary>Choisir mes enseignes</summary>
          <p>Si tu cites tes enseignes préférées, la recherche se limite à leurs sites et au site facultatif compatible.</p>
          <div className={styles.fields}>{names.map((name) => <label key={name}>{name}
            <select value={choices[name] ?? ""} onChange={(e) => setChoices({ ...choices, [name]: e.target.value })}>
              <option value="">Indifférent</option><option value="prefer">Rechercher ici</option><option value="exclude">Exclure</option>
            </select>
          </label>)}</div>
        </details>}
        <label>{groceries ? "Site officiel d’un magasin (facultatif)" : "Site officiel d’une laverie (facultatif)"}
          <input type="url" maxLength={280} placeholder="https://…" value={websites[mode]} onChange={(e) => setWebsites({ ...websites, [mode]: e.target.value })} />
        </label>
        <button className={styles.primary} type="submit" disabled={lookup.busy}>{lookup.busy ? "Recherche des tarifs…" : groceries ? "Préparer mes courses" : "Comparer les laveries"}</button>
      </form>
      {(error || lookup.error) && <p className={styles.notice} role="alert">{error || lookup.error}</p>}
    </section>
    {result && <section className={styles.panel} aria-live="polite">
      <h2>{groceries ? "Ta liste de courses" : "Tarifs de laverie"}</h2>
      {result.notice && <p className={styles.notice}>{result.notice}</p>}
      {result.menus.length > 0 && <details className={styles.sources} open><summary>Idées de repas</summary>
        <ul>{result.menus.map((item, index) => <li key={index}>{item}</li>)}</ul>
      </details>}
      <div className={styles.grid}>{result.lines.map((line, index) => {
        const source = line.source ? result.sources[line.source - 1] : undefined;
        return <article className={styles.tile} key={index}>
          <span className={styles.tag}>{priceLabels[line.kind]}</span>
          <h3>{line.label}</h3>
          <p>{line.quantity}{line.cents !== undefined && <> · <strong>{money(line.cents)}</strong></>}</p>
          {line.detail && <p>{line.detail}</p>}
          {source && <a href={source.url} target="_blank" rel="noopener noreferrer">{source.supplied ? "Site que tu as indiqué" : source.domain}</a>}
          {!groceries && line.cents !== undefined && <button type="button" onClick={() => importPurchase("Laverie · " + line.label, "Laverie", line.cents!)}>Préparer cette dépense</button>}
        </article>;
      })}</div>
      {groceries && result.lines.length > 0 && <>
        {total > 0 && <p><strong>{includesEstimates || missing ? "Sous-total indicatif" : "Total des prix relevés"} · {money(total)}</strong>
          {!!missing && <> · {missing} sans prix</>}
          {last?.budget && <> · Plafond {money(last.budget)}{total > last.budget ? " dépassé" : ""}</>}
        </p>}
        <p>Les prix et disponibilités peuvent varier selon le magasin ou le mode de retrait.</p>
        {total > 0 && <button className={styles.primary} type="button" onClick={() => importPurchase("Courses · " + (city ?? profile.city), "Alimentation", total)}>Préparer cette dépense</button>}
      </>}
      <SourceLinks sources={result.sources} checkedAt={result.checkedAt} />
    </section>}
  </div>;
}
