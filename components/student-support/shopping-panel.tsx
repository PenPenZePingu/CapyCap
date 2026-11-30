"use client";
import { useT } from "../../lib/i18n/client";


import { useState } from "react";
import { baseCategories, money, moneyCents, purchasePriceLabel, today, type Operation } from "../../lib/student-support/budget";
import { stores, type ShoppingResult } from "../../lib/student-support/research-contract";
import { updateSupport, useStudentSupport } from "../../lib/student-support/store";
import { SourceLinks, useSupportResearch } from "./research-client";
import styles from "./student-support.module.css";

const names = Object.keys(stores);
const prompts: Record<string, string> = {
  Alimentation: "Des repas végétariens pour une semaine, dont un curry de pois chiches…",
  Laverie: "Une machine de 8 kg et un séchage, près de la gare…",
  Logement: "Une lampe de bureau et des rideaux pour mon studio…",
  Transport: "Un aller-retour Lyon–Paris le week-end du 12 décembre…",
  Santé: "Le tarif publié d’une consultation ou le prix d’un produit de parapharmacie…",
  Études: "Des fournitures pour la rentrée et un manuel d’occasion…",
  Loisirs: "Une séance de cinéma ou un abonnement étudiant à la piscine…",
};

export function ShoppingPanel({ openBudget }: { openBudget: () => void }) {
  const t = useT();
  const { profile, categories, entries } = useStudentSupport();
  const availableCategories = [...new Set([...baseCategories, ...categories])];
  const lookup = useSupportResearch<ShoppingResult>();
  const [category, setCategory] = useState("Alimentation");
  const [city, setCity] = useState<string>();
  const [postcode, setPostcode] = useState<string>();
  const [requests, setRequests] = useState<Record<string, string>>({});
  const [caps, setCaps] = useState<Record<string, string>>({});
  const [diet, setDiet] = useState("");
  const [days, setDays] = useState(7);
  const [people, setPeople] = useState(1);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [websites, setWebsites] = useState<Record<string, string>>({});
  const [last, setLast] = useState<{ id: string; category: string; budget: number | null }>();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [importError, setImportError] = useState("");
  const categoryKey = "category:" + category;
  const groceries = category === "Alimentation";
  const laundry = category === "Laverie";
  const result = last?.category === category ? lookup.result : undefined;
  const savedIds = new Set(entries.map(({ id }) => id));
  const budgetDate = today();
  const priced = (result?.lines ?? []).flatMap((line, index): { index: number; entry: Operation }[] => {
    if (!last || !line.cents || line.kind === "missing") return [];
    const source = line.source ? result?.sources[line.source - 1] : undefined;
    return [{ index, entry: { id: last.id + "-" + index, label: line.label, cents: line.cents, date: budgetDate,
      category: last.category, type: "expense", planned: true,
      purchase: { merchant: line.merchant ?? source?.domain, url: source?.url, quantity: line.quantity, price: line.kind, cents: line.cents },
    } }];
  });
  const pricedByIndex = new Map(priced.map(({ index, entry }) => [index, entry]));
  const isSelected = (id: string) => selected[id] ?? groceries;
  const picked = priced.map(({ entry }) => entry).filter(({ id }) => !savedIds.has(id) && isSelected(id));
  const total = picked.reduce((sum, line) => sum + line.cents, 0);
  const missing = (result?.lines.length ?? 0) - priced.length;

  function addPurchases() {
    if (!picked.length) return;
    let added = 0;
    const ok = updateSupport((latest) => {
      const existing = new Set(latest.entries.map(({ id }) => id));
      const newEntries = picked.filter(({ id }) => !existing.has(id));
      added = newEntries.length;
      return newEntries.length ? { ...latest, entries: [...newEntries, ...latest.entries] } : latest;
    });
    setImportError(ok ? "" : "Impossible d’enregistrer les dépenses dans ce navigateur.");
    if (ok) setStatus(added === 1 ? "Une dépense prévue ajoutée au budget." :
      added > 1 ? added + " dépenses prévues ajoutées au budget." : "Les dépenses sélectionnées figurent déjà dans ton budget.");
  }

  return <div className={styles.stack}>
    <section className={styles.panel}>
      <h2>{t("Conseils d’achat")}</h2>
      <div className={styles.switch} role="group" aria-label={t("Catégorie d’achat")}>
        {availableCategories.map((name) => <button key={name} type="button" aria-pressed={category === name} onClick={() => {
          setCategory(name);
          setError("");
        }}>{t(name)}</button>)}
      </div>
      <form className={styles.stack} onSubmit={(event) => {
        event.preventDefault();
        const text = caps[categoryKey]?.trim();
        const cap = text ? moneyCents(text) : null;
        if (text && (cap === null || cap <= 0 || cap > 10_000_000)) {
          setError("Vérifie ton plafond en euros."); return;
        }
        setError("");
        setStatus("");
        setImportError("");
        setSelected({});
        setLast({ id: crypto.randomUUID(), category, budget: cap });
        const mode = groceries ? "groceries" : laundry ? "laundry" : "general";
        void lookup.run({ action: "shopping", mode, category, city: city ?? profile.city, postcode: postcode ?? profile.postcode,
          request: requests[categoryKey] ?? "", budget: cap, diet: groceries ? diet : "", days, people,
          preferred: names.filter((name) => choices[name] === "prefer"), excluded: names.filter((name) => choices[name] === "exclude"),
          website: websites[categoryKey] ?? "" });
      }}>
        <div className={styles.fields}>
          <label>{t("Commune")}<input required value={city ?? profile.city} onChange={(e) => setCity(e.target.value)} maxLength={70} /></label>
          <label>{t("Code postal")}<input inputMode="numeric" pattern="[0-9]{5}" maxLength={5} value={postcode ?? profile.postcode} onChange={(e) => setPostcode(e.target.value)} /></label>
          {groceries && <>
            <label>{t("Régime alimentaire")}<select value={diet} onChange={(e) => setDiet(e.target.value)}>
              <option value="">{t("Sans préférence")}</option><option>{t("Végétarien")}</option><option>{t("Végétalien")}</option><option>{t("Pescétarien")}</option>
            </select></label>
            <label>{t("Nombre de jours")}<input type="number" min={1} max={14} required value={days || ""} onChange={(e) => setDays(Number(e.target.value))} /></label>
            <label>{t("Nombre de personnes")}<input type="number" min={1} max={12} required value={people || ""} onChange={(e) => setPeople(Number(e.target.value))} /></label>
          </>}
          <label>{t("Plafond (€)")}<input inputMode="decimal" value={caps[categoryKey] ?? ""} onChange={(e) => setCaps({ ...caps, [categoryKey]: e.target.value })} placeholder={t("Facultatif")} /></label>
        </div>
        <label>{t(groceries ? "Recette, menu ou besoin" : laundry ? "Lavage ou séchage souhaité" : "Qu’est-ce que tu recherches ?")}
          <textarea rows={3} required maxLength={450} value={requests[categoryKey] ?? ""} onChange={(e) => setRequests({ ...requests, [categoryKey]: e.target.value })}
            placeholder={t(Object.hasOwn(prompts, category) ? prompts[category] : "Décris l’achat, la quantité ou la prestation souhaitée…")} />
        </label>
        {groceries && <details className={styles.sources}><summary>{t("Choisir mes enseignes")}</summary>
          <p>{t("Si tu cites tes enseignes préférées, la recherche se limite à leurs sites et au site facultatif compatible.")}</p>
          <div className={styles.fields}>{names.map((name) => <label key={name}>{t(name)}
            <select value={choices[name] ?? ""} onChange={(e) => setChoices({ ...choices, [name]: e.target.value })}>
              <option value="">{t("Indifférent")}</option><option value="prefer">{t("Rechercher ici")}</option><option value="exclude">{t("Exclure")}</option>
            </select>
          </label>)}</div>
        </details>}
        <label>{t(groceries ? "Site officiel d’un magasin (facultatif)" : laundry ? "Site officiel d’une laverie (facultatif)" : "Site du vendeur ou du prestataire (facultatif)")}
          <input type="url" maxLength={280} placeholder="https://…" value={websites[categoryKey] ?? ""} onChange={(e) => setWebsites({ ...websites, [categoryKey]: e.target.value })} />
        </label>
        <button className={styles.primary} type="submit" disabled={lookup.busy}>{t(lookup.busy ? "Recherche des tarifs…" : groceries ? "Préparer mes courses" : laundry ? "Comparer les laveries" : "Chercher des prix")}</button>
      </form>
      {(error || (last?.category === category && lookup.error)) && <p className={styles.notice} role="alert">{t(error || lookup.error)}</p>}
    </section>
    {result && <section className={styles.panel} aria-label={t("Résultats de la recherche d’achat")}>
      <h2>{t(groceries ? "Ta liste de courses" : laundry ? "Tarifs de laverie" : "Propositions · " + category)}</h2>
      {result.notice && <p className={styles.notice}>{t(result.notice)}</p>}
      {result.menus.length > 0 && <details className={styles.sources} open><summary>{t("Idées de repas")}</summary>
        <ul>{result.menus.map((item, index) => <li key={index}>{t(item)}</li>)}</ul>
      </details>}
      <div className={styles.grid}>{result.lines.map((line, index) => {
        const source = line.source ? result.sources[line.source - 1] : undefined;
        const entry = pricedByIndex.get(index);
        const saved = Boolean(entry && savedIds.has(entry.id));
        return <article className={styles.tile} key={index}>
          <span className={styles.tag}>{t(line.kind === "missing" ? "Tarif non trouvé" : purchasePriceLabel(line.kind))}</span>
          <h3>{t(line.label)}</h3>
          <p>{t(line.quantity)}{line.cents !== undefined && <> · <strong>{t(money(line.cents, t.locale))}</strong></>}</p>
          {line.detail && <p>{t(line.detail)}</p>}
          {source && <a href={source.url} target="_blank" rel="noopener noreferrer">{t(line.merchant ?? source.domain)}</a>}
          {saved ? <p>{t("Ajouté au budget")}</p> : entry && <label className={styles.check}>
            <input type="checkbox" aria-label={t("Sélectionner " + line.label)} checked={isSelected(entry.id)}
              onChange={(e) => setSelected({ ...selected, [entry.id]: e.target.checked })} />{t(" Inclure au budget")}</label>}
        </article>;
      })}</div>
      {missing > 0 && <p>{t(missing)}{t(" proposition")}{t(missing > 1 ? "s" : "")}{t(" sans montant à importer.")}</p>}
      {groceries && result.lines.length > 0 && <p>{t("Les prix et disponibilités peuvent varier selon le magasin ou le mode de retrait.")}</p>}
      {priced.length > 0 && <div className={styles.row}>
        {picked.length > 0 && <p><strong>{t("Sélection · ")}{t(money(total, t.locale))}</strong>
          {last?.budget && <>{t(" · Plafond ")}{t(money(last.budget, t.locale))}{t(total > last.budget ? " dépassé" : "")}</>}
        </p>}
        {priced.some(({ entry }) => !savedIds.has(entry.id)) && <button className={styles.primary} type="button" disabled={!picked.length} onClick={addPurchases}>{t("Ajouter la sélection au budget")}{t(picked.length > 0 ? " (" + picked.length + ")" : "")}
        </button>}
        {priced.some(({ entry }) => savedIds.has(entry.id)) && <button type="button" onClick={openBudget}>{t("Voir mon budget")}</button>}
      </div>}
      {importError && <p className={styles.notice} role="alert">{t(importError)}</p>}
      <p role="status">{t(status)}</p>
      <SourceLinks sources={result.sources} checkedAt={result.checkedAt} />
    </section>}
  </div>;
}
