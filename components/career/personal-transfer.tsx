"use client";
import { useT } from "../../lib/i18n/client";


import { useRef, useState } from "react";
import { exportPersonalBackup, importPersonalBackup } from "../../lib/personal/backup";
import { deletePdf } from "../../lib/personal/pdf";
import { getWorkspace, updateWorkspace } from "../../lib/personal/workspace";
import styles from "./career.module.css";

export function PersonalTransfer() {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function run(operation: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    try { setMessage(await operation()); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Cette opération a échoué."); }
    finally { setBusy(false); }
  }
  return <details className={styles.panel}><summary>{t("Sauvegarde et confidentialité")}</summary>
    <p>{t("La sauvegarde contient tes données personnelles et PDF. Garde-la dans un emplacement privé.")}</p>
    <div className={styles.row}>
      <button type="button" disabled={busy} onClick={() => void run(async () => {
        await exportPersonalBackup(); return "Sauvegarde téléchargée.";
      })}>{t("Exporter ma sauvegarde")}</button>
      <button type="button" disabled={busy} onClick={() => input.current?.click()}>{t("Restaurer une sauvegarde")}</button>
      <input ref={input} aria-label={t("Restaurer une sauvegarde")} hidden type="file" accept=".json,application/json" onChange={(event) => {
        const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
        if (file) void run(async () => { await importPersonalBackup(file); return "Sauvegarde restaurée. Les données déjà présentes ont priorité."; });
      }} />
      <button type="button" disabled={busy} onClick={() => void run(async () => {
        if (!window.confirm("Effacer le profil, les candidatures, les tâches et tous les documents carrière ?")) return "";
        const previous = getWorkspace();
        const versions = Object.values(previous.documents).flatMap((doc) => doc.versions.map(({ id }) => id));
        if (!updateWorkspace((old) => ({
          ...old, applications: {}, tasks: {}, documents: {}, profile: {},
          favorites: Object.fromEntries(Object.entries(old.favorites).filter(([, value]) => value.kind === "housing")),
        }))) throw new Error("Le navigateur a refusé la modification.");
        await Promise.all(versions.map(deletePdf));
        return "Données carrière effacées dans ce navigateur.";
      })}>{t("Effacer mes données carrière")}</button>
    </div>
    {message && <p role="status">{t(message)}</p>}
  </details>;
}
