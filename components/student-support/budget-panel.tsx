"use client";
import { useT } from "../../lib/i18n/client";


import { Download, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { downloadBlob } from "../../lib/personal/pdf";
import { baseCategories, budgetCsv, chartSeries, money, moneyCents, periods, purchasePriceLabel, today, totals, validDate, windowFor,
  type MoneyDraft, type Operation, type Period } from "../../lib/student-support/budget";
import { updateSupport, useStudentSupport } from "../../lib/student-support/store";
import styles from "./student-support.module.css";

export const newMoneyDraft = (): MoneyDraft => ({ label: "", amount: "", date: today(), type: "expense", category: "Alimentation", planned: false });

export function BudgetPanel({ draft, setDraft }: { draft: MoneyDraft; setDraft: (draft: MoneyDraft) => void }) {
  const t = useT();
  const state = useStudentSupport();
  const [period, setPeriod] = useState<Period>("month");
  const [reference, setReference] = useState(() => today());
  const [envelope, setEnvelope] = useState({ category: "Alimentation", amount: "" });
  const [categoryName, setCategoryName] = useState("");
  const [editing, setEditing] = useState<string>();
  const [notice, setNotice] = useState("");
  const categories = [...new Set([...baseCategories, ...state.categories])];
  const { start, end } = windowFor(period, reference);
  const month = (validDate(reference) ? reference : today()).slice(0, 7);
  const current = state.entries.filter(({ date }) => date >= start && date < end).sort((a, b) => b.date.localeCompare(a.date));
  const monthEntries = state.entries.filter(({ date }) => date.startsWith(month));
  const envelopes = state.envelopes.filter((item) => item.month === month);
  const summary = totals(current);
  const series = chartSeries(period, start, end, current, t.formatLocale);
  const scale = Math.max(1, ...series.flatMap((entry) => [entry.income + entry.plannedIncome, entry.expense + entry.plannedExpense]));
  const lastInPeriod = new Date(Date.parse(end + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);

  function update<K extends keyof MoneyDraft>(key: K, value: MoneyDraft[K]) { setDraft({ ...draft, [key]: value }); }
  function saveOperation(event: FormEvent) {
    event.preventDefault();
    const cents = moneyCents(draft.amount);
    if (!draft.label.trim() || !validDate(draft.date) || cents === null || cents <= 0) {
      setNotice("Vérifie le libellé, la date et le montant de l’opération."); return;
    }
    const item: Operation = { id: editing ?? crypto.randomUUID(), label: draft.label.trim(), category: draft.category,
      date: draft.date, type: draft.type, planned: draft.planned, aidId: draft.aidId, purchase: draft.purchase, cents };
    if (!updateSupport((latest) => ({ ...latest, entries: [item, ...latest.entries.filter(({ id }) => id !== item.id)] }))) {
      setNotice("Impossible d’enregistrer cette opération dans ce navigateur."); return;
    }
    setNotice(editing ? "Opération mise à jour." : "Opération ajoutée au budget.");
    setReference(item.date);
    setEditing(undefined);
    setDraft({ ...newMoneyDraft(), date: item.date });
  }
  function saveEnvelope(event: FormEvent) {
    event.preventDefault();
    const cents = moneyCents(envelope.amount);
    if (cents === null) { setNotice("Vérifie le plafond de l’enveloppe."); return; }
    const ok = updateSupport((latest) => ({
      ...latest, envelopes: [...latest.envelopes.filter((item) => item.month !== month || item.category !== envelope.category),
        ...(cents > 0 ? [{ month, category: envelope.category, cents }] : [])],
    }));
    setNotice(ok ? "Enveloppe mise à jour." : "Impossible d’enregistrer cette enveloppe.");
    if (ok) setEnvelope({ ...envelope, amount: "" });
  }
  function addCategory(event: FormEvent) {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name || categories.some((category) => category.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"))) {
      setNotice("Choisis un nom de catégorie différent."); return;
    }
    if (updateSupport((latest) => ({ ...latest, categories: [...latest.categories, name] }))) {
      setCategoryName(""); setEnvelope({ category: name, amount: "" }); setNotice("Catégorie créée.");
    } else setNotice("Impossible d’enregistrer cette catégorie.");
  }
  function edit(item: Operation) {
    setEditing(item.id);
    setDraft({ ...item, amount: (item.cents / 100).toFixed(2) });
    document.getElementById("budget-operation")?.scrollIntoView({ block: "start" });
  }

  return <div className={styles.stack}>
    <section className={styles.panel}>
      <div className={styles.head}><div><h2>{t("Mon budget")}</h2><p>{t("Les opérations restent dans ce navigateur.")}</p></div>
        <button type="button" onClick={() => {
          const included = state.envelopes.filter(({ month: value }) => value >= start.slice(0, 7) && value <= lastInPeriod.slice(0, 7));
          downloadBlob(new Blob([budgetCsv(current, included, t.locale)], { type: "text/csv;charset=utf-8" }), "CapyCap-budget-" + start + ".csv");
        }}><Download size={18} aria-hidden="true" />{t(" Exporter la période en CSV")}</button></div>
      <div className={styles.head}>
        <div className={styles.switch} role="group" aria-label={t("Période du budget")}>{Object.entries(periods).map(([key, label]) =>
          <button type="button" key={key} aria-pressed={period === key} onClick={() => setPeriod(key as Period)}>{t(label)}</button>)}</div>
        <label>{t("Date de référence")}<input type="date" value={reference} onChange={(e) => { if (validDate(e.target.value)) setReference(e.target.value); }} /></label>
      </div>
      <div className={styles.kpis}>
        <div><span>{t("Entrées reçues")}</span><strong>{t(money(summary.income, t.locale))}</strong><small>{t(money(summary.plannedIncome, t.locale))}{t(" prévues")}</small></div>
        <div><span>{t("Dépenses payées")}</span><strong>{t(money(summary.expense, t.locale))}</strong><small>{t(money(summary.plannedExpense, t.locale))}{t(" prévues")}</small></div>
        <div><span>{t("Solde de la période")}</span><strong>{t(money(summary.income - summary.expense, t.locale))}</strong>
          <small>{t("Projection ")}{t(money(summary.income + summary.plannedIncome - summary.expense - summary.plannedExpense, t.locale))}</small></div>
      </div>
      <div className={styles.chartWrap}>
        <div className={styles.chartLegend}><span><i className={styles.income} />{t(" Entrées")}</span><span><i className={styles.expense} />{t(" Dépenses")}</span><span><i className={styles.planned} />{t(" Part prévue")}</span></div>
        <ul className={styles.chart} aria-label={t("Évolution du budget sur la période")}>
          {series.map((entry) => <li key={entry.key} title={t(entry.label + " · " + money(entry.income, t.locale) + " reçus · " + money(entry.expense, t.locale) + " dépensés")}>
            <div className={styles.bars} aria-hidden="true">
              <span className={styles.income} style={{ height: (entry.income + entry.plannedIncome) * 100 / scale + "%" }}>
                <i className={styles.planned} style={{ height: entry.plannedIncome * 100 / Math.max(1, entry.income + entry.plannedIncome) + "%" }} />
              </span>
              <span className={styles.expense} style={{ height: (entry.expense + entry.plannedExpense) * 100 / scale + "%" }}>
                <i className={styles.planned} style={{ height: entry.plannedExpense * 100 / Math.max(1, entry.expense + entry.plannedExpense) + "%" }} />
              </span>
            </div>
            <span>{t(entry.label)}<span className="sr-only">{t(", entrées ")}{t(money(entry.income, t.locale))}{t(", prévues ")}{t(money(entry.plannedIncome, t.locale))}{t(", dépenses ")}{t(money(entry.expense, t.locale))}{t(", prévues ")}{t(money(entry.plannedExpense, t.locale))}</span></span>
          </li>)}
        </ul>
      </div>
    </section>
    <div className={styles.split}>
      <section className={styles.panel} id="budget-operation">
        <h2>{t(editing ? "Modifier l’opération" : "Ajouter une opération")}</h2>
        <form className={styles.stack} onSubmit={saveOperation}>
          <div className={styles.fields}>
            <label>Type<select value={draft.type} onChange={(e) => {
              const type = e.target.value as MoneyDraft["type"];
              setDraft({ ...draft, type, category: type === "income" ? "Revenus" : "Alimentation", aidId: undefined, purchase: undefined });
            }}><option value="expense">{t("Dépense")}</option><option value="income">{t("Entrée d’argent")}</option></select></label>
            <label>{t("Libellé")}<input value={draft.label} onChange={(e) => update("label", e.target.value)} required maxLength={120} /></label>
            <label>{t("Montant (€)")}<input inputMode="decimal" value={draft.amount} onChange={(e) => update("amount", e.target.value)} required placeholder={t.locale === "en" ? "0.00" : "0,00"} /></label>
            <label>{t("Date de l’opération")}<input type="date" value={draft.date} onChange={(e) => update("date", e.target.value)} required /></label>
            <label>{t("Catégorie")}<select value={draft.category} onChange={(e) => update("category", e.target.value)}>
              {[...new Set([...(draft.type === "income" ? ["Revenus", "Bourses et aides", "Remboursements"] : []), ...categories, draft.category])].map((category) =>
                <option key={category} value={category}>{t(category)}</option>)}</select></label>
            <label>{t("Statut")}<select value={draft.planned ? "planned" : "actual"} onChange={(e) => update("planned", e.target.value === "planned")}>
              <option value="actual">{t(draft.type === "income" ? "Reçue" : "Payée")}</option><option value="planned">{t("Prévue")}</option></select></label>
          </div>
          <div className={styles.row}><button className={styles.primary} type="submit">{t("Enregistrer l’opération")}</button>
            {editing && <button type="button" onClick={() => { setEditing(undefined); setDraft(newMoneyDraft()); }}>{t("Annuler la modification")}</button>}</div>
        </form>
        {notice && <p role="status" className={styles.notice}>{t(notice)}</p>}
      </section>
      <section className={styles.panel}>
        <h2>{t("Enveloppes de ")}{t(new Intl.DateTimeFormat(t.formatLocale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(month + "-01T00:00:00Z")))}</h2>
        {envelopes.length ? <ul className={styles.stack}>{envelopes.map((item) => {
          const used = totals(monthEntries.filter(({ category }) => category === item.category));
          return <li className={styles.gauge} key={item.category}>
            <div className={styles.head}><strong>{t(item.category)}</strong><span>{t(money(used.expense, t.locale))} / {t(money(item.cents, t.locale))}</span></div>
            <progress max={item.cents} value={Math.min(item.cents, used.expense)} aria-label={t(item.category + " dépenses payées")} />
            <small>{t(used.expense > item.cents ? "Dépassement de " + money(used.expense - item.cents, t.locale) :
              money(item.cents - used.expense, t.locale) + " disponibles")} · {t(money(used.plannedExpense, t.locale))}{t(" prévues")}</small>
          </li>;
        })}</ul> : <p>{t("Fixe un plafond mensuel par catégorie.")}</p>}
        <form className={styles.row} onSubmit={saveEnvelope}>
          <label>{t("Catégorie de l’enveloppe")}<select value={envelope.category} onChange={(e) => setEnvelope({ ...envelope, category: e.target.value })}>
            {categories.map((category) => <option key={category} value={category}>{t(category)}</option>)}</select></label>
          <label>{t("Plafond mensuel (€)")}<input inputMode="decimal" required value={envelope.amount} onChange={(e) => setEnvelope({ ...envelope, amount: e.target.value })} placeholder={t("0 pour retirer")} /></label>
          <button type="submit">{t("Enregistrer le plafond")}</button>
        </form>
        <form className={styles.row} onSubmit={addCategory}><label>{t("Nouvelle catégorie")}<input maxLength={42} required value={categoryName} onChange={(e) => setCategoryName(e.target.value)} /></label>
          <button type="submit">{t("Créer la catégorie")}</button></form>
      </section>
    </div>
    <section className={styles.panel}>
      <h2>{t("Opérations de la période")}</h2>
      {current.length ? <ul className={styles.transactions}>{current.map((entry) => <li key={entry.id}>
        <div>
          <strong>{t(entry.label)}</strong>
          <small>{t(entry.date)} · {t(entry.category)}{t(entry.planned && " · Prévue")}</small>
          {entry.purchase && <small>
            {t(entry.purchase.quantity)} · {entry.purchase.url?.startsWith("https://") ?
              <a href={entry.purchase.url} target="_blank" rel="noopener noreferrer">{t(entry.purchase.merchant ?? "Voir la source")}</a> :
              entry.purchase.merchant ?? "Enseigne non renseignée"} · {t(purchasePriceLabel(entry.purchase.price))}
            {t(entry.purchase.cents !== entry.cents && " · Montant proposé " + money(entry.purchase.cents, t.locale))}
          </small>}
        </div>
        <span className={styles[entry.type]}>{t(entry.type === "income" ? "+" : "−")} {t(money(entry.cents, t.locale))}</span>
        <div className={styles.row}>
          {entry.planned && <button type="button" onClick={() => {
            if (!updateSupport((state) => ({ ...state, entries: state.entries.map((item) => item.id === entry.id ? { ...item, planned: false } : item) })))
              setNotice("Impossible de mettre à jour cette opération.");
          }}>{t(entry.type === "income" ? "Marquer comme reçue" : "Marquer comme payée")}</button>}
          <button type="button" aria-label={t("Modifier " + entry.label)} onClick={() => edit(entry)}><Pencil size={16} /></button>
          <button type="button" aria-label={t("Supprimer " + entry.label)} onClick={() => {
            if (!window.confirm("Supprimer cette opération du budget ?")) return;
            if (!updateSupport((state) => ({ ...state, entries: state.entries.filter(({ id }) => id !== entry.id) })))
              setNotice("Impossible de supprimer cette opération.");
            if (entry.id === editing) { setEditing(undefined); setDraft(newMoneyDraft()); }
          }}><Trash2 size={16} /></button>
        </div>
      </li>)}</ul> : <p>{t("Aucune opération à ces dates.")}</p>}
    </section>
  </div>;
}
