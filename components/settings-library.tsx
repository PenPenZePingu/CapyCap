"use client";
import { useT } from "../lib/i18n/client";


import { useState } from "react";
import { describeDeadline } from "../lib/career/dates";
import { eventAnchor, eventDate, eventsPath } from "../lib/events/contract";
import { useStudentSupport } from "../lib/student-support/store";
import { httpsUrl } from "../lib/career/contract";
import { downloadBlob, loadPdf } from "../lib/personal/pdf";
import { useWorkspace } from "../lib/personal/use-workspace";
import { canvaDocumentUrl, documentHref, dossierHref, homeAnchor, type CareerDocument, type Version } from "../lib/personal/workspace";

const dateLabel = (value: string, locale: string) => new Date(value).toLocaleDateString(locale, { dateStyle: "medium" });
const title = (document: CareerDocument) => document.draft.title || (document.kind === "cv" ? "CV" : "Lettre de motivation");

export function SettingsDocuments({ close }: { close: () => void }) {
  const t = useT();
  const { applications, documents } = useWorkspace();
  const [message, setMessage] = useState("");
  const items = Object.values(documents).sort((a, b) => b.updated.localeCompare(a.updated));

  async function download(version: Version) {
    setMessage("");
    try {
      const pdf = await loadPdf(version.id);
      if (!pdf) throw new Error("PDF indisponible");
      downloadBlob(pdf, version.filename);
    } catch { setMessage("Ce PDF est indisponible dans ce navigateur. Tu peux encore ouvrir sa fiche."); }
  }

  return <>
    <p className="settings-lead">{t("Tes CV, lettres et versions PDF enregistrés sur ce navigateur.")}</p>
    {message && <p role="status">{t(message)}</p>}
    {items.length === 0 ? <p>{t("Aucun document enregistré.")}</p> : <div className="settings-card">
      {items.map((item) => {
        const application = applications[item.applicationId];
        const source = application && httpsUrl(application.offer.url)?.href;
        return <article className="settings-row settings-library-row" key={item.id}>
          <div>
            <strong>{t(title(item))}</strong>
            <small>{t(item.kind === "cv" ? "CV" : "Lettre de motivation")} · {t(item.source === "canva" ? "Créé avec Canva" : "Créé dans CappyCap")}{t(" · Mis à jour le ")}{t(dateLabel(item.updated, t.formatLocale))}</small>
            <small>{t(application ? application.offer.title + " · " + application.offer.employer + " · " + application.offer.source : "Sans candidature associée")}</small>
          </div>
          <div className="settings-library-actions">
            <a href={documentHref(item.id)} onClick={close}>{t("Ouvrir le document")}</a>
            {application && <a href={dossierHref(application.id, "#dossier")} onClick={close}>{t("Fiche du poste")}</a>}
            {source && <a href={source} target="_blank" rel="noopener noreferrer">{t("Offre originale")}</a>}
          </div>
          {item.versions.length ? <details>
            <summary>{t("Versions PDF (")}{t(item.versions.length)})</summary>
            <ul className="settings-library-versions">{item.versions.map((version) => {
              const editUrl = canvaDocumentUrl(version.canvaUrl);
              return <li key={version.id}>
                <span>{t(dateLabel(version.created, t.formatLocale))} · {version.filename}</span>
                <div className="settings-library-actions">
                  <button type="button" onClick={() => void download(version)}>{t("Télécharger le PDF")}</button>
                  {editUrl && <a href={editUrl} target="_blank" rel="noopener noreferrer">{t("Ouvrir dans Canva")}</a>}
                </div>
              </li>;
            })}</ul>
          </details> : <small>{t("Brouillon · aucun PDF exporté")}</small>}
        </article>;
      })}
    </div>}
  </>;
}

export function SettingsFavorites({ close }: { close: () => void }) {
  const t = useT();
  const state = useWorkspace();
  const { events } = useStudentSupport();
  const favoriteEvents = Object.values(events).filter(({ favorite }) => favorite)
    .sort((a, b) => a.listing.start.localeCompare(b.listing.start));
  const entries = Object.values(state.favorites).sort((a, b) => (b.savedAt ?? "").localeCompare(a.savedAt ?? ""));
  const homes = entries.flatMap(({ kind, id }) => kind === "housing" && state.homes[id] ? [state.homes[id]] : []);
  const jobs = entries.flatMap(({ kind, id }) => kind === "career" && state.applications[id] ? [state.applications[id]] : []);
  const tasks = entries.flatMap(({ kind, id }) => kind === "task" && state.tasks[id] ? [state.tasks[id]] : []);
  const documentsByApplication = new Map<string, CareerDocument[]>();
  for (const doc of Object.values(state.documents).sort((a, b) => b.updated.localeCompare(a.updated))) {
    const documents = documentsByApplication.get(doc.applicationId) ?? [];
    documents.push(doc);
    documentsByApplication.set(doc.applicationId, documents);
  }
  return <>
    <p className="settings-lead">{t("Tes favoris et les documents associés aux offres enregistrées.")}</p>
    {!homes.length && !jobs.length && !tasks.length && !favoriteEvents.length && <p>{t("Aucun favori enregistré.")}</p>}
    {homes.length > 0 && <><h3>{t("Logements")}</h3><div className="settings-card">
      {homes.map(({ listing, status }) => {
        const source = httpsUrl(listing.url)?.href;
        return <article className="settings-row settings-library-row" key={listing.id ?? listing.url}>
          <div><strong>{listing.title}</strong><small>{t([listing.location, listing.source, listing.leadKind ? "Piste à consulter" : status].filter(Boolean).join(" · "))}</small></div>
          <div className="settings-library-actions">
            <a href={"/rubriques/logement#" + encodeURIComponent(homeAnchor(listing))} onClick={close}>{t("Voir le favori")}</a>
            {source && <a href={source} target="_blank" rel="noopener noreferrer">{t("Ouvrir la source")}</a>}
          </div>
        </article>;
      })}
    </div></>}
    {jobs.length > 0 && <><h3>{t("Stages et emplois")}</h3><div className="settings-card">
      {jobs.map(({ id, offer, status }) => {
        const source = httpsUrl(offer.url)?.href;
        const documents = documentsByApplication.get(id) ?? [];
        return <article className="settings-row settings-library-row" key={id}>
          <div><strong>{offer.title}</strong><small>{t([offer.employer, offer.location, status].filter(Boolean).join(" · "))}</small></div>
          <div className="settings-library-actions">
            <a href={dossierHref(id, "#dossier")} onClick={close}>{t("Fiche du poste")}</a>
            {source && <a href={source} target="_blank" rel="noopener noreferrer">{t("Offre originale")}</a>}
          </div>
          {documents.length > 0 && <ul className="settings-library-versions" aria-label={t("Documents associés")}>
            {documents.map((doc) => <li key={doc.id}><a href={documentHref(doc.id)} onClick={close}>{t(title(doc))}</a></li>)}
          </ul>}
        </article>;
      })}
    </div></>}
    {favoriteEvents.length > 0 && <><h3>{t("Événements")}</h3><div className="settings-card">
      {favoriteEvents.map(({ listing, attending }) => <article className="settings-row settings-library-row" key={listing.id}>
        <div><strong>{listing.title}</strong><small>{listing.city} · {eventDate(listing.start, t.formatLocale)}{attending && " · " + t("J’y vais")}</small>
          {listing.deadline && <small>{t("Inscription jusqu’au")} {describeDeadline(listing.deadline, t.formatLocale)}</small>}</div>
        <div className="settings-library-actions">
          <a href={eventsPath + "#" + eventAnchor(listing.id)} onClick={close}>{t("Voir le favori")}</a>
          <a href={listing.url} target="_blank" rel="noopener noreferrer">{t("Ouvrir la source")}</a>
        </div>
      </article>)}
    </div></>}
    {tasks.length > 0 && <><h3>{t("Tâches")}</h3><div className="settings-card">
      {tasks.map((task) => <article className="settings-row settings-library-row" key={task.id}>
        <div><strong>{t(task.title)}</strong><small>{t([state.applications[task.applicationId]?.offer.title, task.done ? "Terminée" : "À faire"].filter(Boolean).join(" · "))}</small></div>
        <div className="settings-library-actions"><a href={dossierHref(task.applicationId, "#" + encodeURIComponent(task.id))} onClick={close}>{t("Voir la tâche")}</a></div>
      </article>)}
    </div></>}
  </>;
}
