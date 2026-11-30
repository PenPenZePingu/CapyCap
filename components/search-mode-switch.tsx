"use client";
import { useT } from "../lib/i18n/client";


import styles from "./search-mode-switch.module.css";

export type SearchMode = "manual" | "watch";

export function SearchModeSwitch({ label, value, onChange }: {
  label: string; value: SearchMode; onChange: (mode: SearchMode) => void;
}) {
  const t = useT();
  return <div className={styles.switch} role="group" aria-label={t(label)}>
    <button type="button" aria-pressed={value === "manual"} onClick={() => onChange("manual")}>{t("Manuel")}</button>
    <button type="button" aria-pressed={value === "watch"} onClick={() => onChange("watch")}>{t("Veille")}</button>
  </div>;
}
