"use client";

import { useState } from "react";
import { type MoneyDraft } from "../../lib/student-support/budget";
import { AidsPanel, RightsPanel } from "./aids-panel";
import { BudgetPanel, newMoneyDraft } from "./budget-panel";
import { ShoppingPanel } from "./shopping-panel";
import styles from "./student-support.module.css";

const sections = { aids: "Aides", rights: "Droits", budget: "Budget" } as const;
type Section = keyof typeof sections;

export function StudentSupport() {
  const [section, setSection] = useState<Section>("aids");
  const [shopping, setShopping] = useState(false);
  const [draft, setDraft] = useState<MoneyDraft>(newMoneyDraft);
  const [prefill, setPrefill] = useState(0);

  function prepare(fields: Partial<MoneyDraft>) {
    setDraft({ ...newMoneyDraft(), planned: true, ...fields, label: fields.label?.slice(0, 120) || "" });
    setPrefill((version) => version + 1);
    setSection("budget");
    setShopping(false);
    requestAnimationFrame(() => {
      const form = document.getElementById("budget-operation");
      form?.scrollIntoView({ block: "start" });
      form?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
    });
  }

  return <div className={styles.workspace}>
    <nav className={styles.switch + " " + styles.navigation} aria-label="Aides, droits et budget">
      {Object.entries(sections).map(([id, label]) => <button type="button" key={id} aria-pressed={section === id}
        onClick={() => setSection(id as Section)}>{label}</button>)}
    </nav>
    <div hidden={section !== "aids"}><AidsPanel addToBudget={(label, aidId) => prepare({ label, aidId, type: "income", category: "Bourses et aides" })} /></div>
    <div hidden={section !== "rights"}><RightsPanel /></div>
    <div hidden={section !== "budget"}>
      <div className={styles.switch + " " + styles.navigation} role="group" aria-label="Outils du budget">
        <button type="button" aria-pressed={!shopping} onClick={() => setShopping(false)}>Mon budget</button>
        <button type="button" aria-pressed={shopping} onClick={() => setShopping(true)}>Conseils d’achat</button>
      </div>
      <div hidden={shopping}><BudgetPanel key={prefill} draft={draft} setDraft={setDraft} /></div>
      <div hidden={!shopping}><ShoppingPanel importPurchase={(label, category, cents) => prepare({ label, category, amount: (cents / 100).toFixed(2) })} /></div>
    </div>
  </div>;
}
