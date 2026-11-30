"use client";
import { useT } from "../lib/i18n/client";


import { useRef, useState, type ChangeEvent } from "react";
import { isRecord } from "../lib/cappy-chat/contract";
import { getChatSnapshot, mergeTurns, readTurns } from "../lib/cappy-chat/history";
import { sameProfile } from "../lib/mobility/profile";
import { getPlanSnapshot, readPlan, savePlan } from "../lib/mobility/storage";

const maxFileSize = 1024 * 1024;

export function BrowserDataTransfer() {
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  const [importing, setImporting] = useState(false);

  function exportData() {
    const content = {
      version: 1,
      mobility: readPlan(getPlanSnapshot()),
      chat: readTurns(getChatSnapshot()),
    };
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "capycap-data-" + new Date().toISOString().slice(0, 10) + ".json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Sauvegarde téléchargée.");
  }

  async function importData(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > maxFileSize) {
      setStatus("Ce fichier dépasse la taille maximale de 1 Mo.");
      return;
    }

    setImporting(true);
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.chat) || !Object.hasOwn(data, "mobility")) {
        throw new Error("Format inconnu");
      }
      const turns = readTurns(JSON.stringify(data.chat));
      const incoming = data.mobility === null ? null : readPlan(JSON.stringify(data.mobility));
      if (data.chat.length !== turns.length || (data.mobility !== null && !incoming)) throw new Error("Données invalides");

      const current = readPlan(getPlanSnapshot());
      const conflict = incoming && current && !sameProfile(incoming.profile, current.profile);
      const persistedPlan = incoming && !conflict
        ? savePlan({ profile: incoming.profile, completed: [...new Set([...(current?.completed ?? []), ...incoming.completed])] })
        : true;
      const persistedChat = turns.length ? mergeTurns(turns) : true;
      const notes = ["Import terminé."];
      if (conflict) notes.push("Un autre dossier est déjà présent. Ce dossier a été conservé.");
      if (!persistedPlan || !persistedChat) notes.push("Le navigateur bloque la sauvegarde permanente.");
      setStatus(notes.join(" "));
    } catch {
      setStatus("Ce fichier n’est pas une sauvegarde CapyCap valide.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <details className="capy-panel browser-data-transfer">
      <summary>{t("Transférer mes données")}</summary>
      <p>{t("Exporte ton dossier, ta checklist et ton historique pour les importer depuis un autre navigateur ou une autre adresse CapyCap.")}</p>
      <div>
        <button className="sticker-button" type="button" onClick={exportData}>{t("Exporter")}</button>
        <button className="sticker-button" type="button" disabled={importing} onClick={() => fileInput.current?.click()}>{t("Importer")}</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(event) => { void importData(event); }} />
      </div>
      <p role="status">{t(status)}</p>
    </details>
  );
}
