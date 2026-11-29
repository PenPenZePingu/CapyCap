"use client";

import styles from "./search-mode-switch.module.css";

export type SearchMode = "manual" | "watch";

export function SearchModeSwitch({ label, value, onChange }: {
  label: string; value: SearchMode; onChange: (mode: SearchMode) => void;
}) {
  return <div className={styles.switch} role="group" aria-label={label}>
    <button type="button" aria-pressed={value === "manual"} onClick={() => onChange("manual")}>Manuel</button>
    <button type="button" aria-pressed={value === "watch"} onClick={() => onChange("watch")}>Veille</button>
  </div>;
}
