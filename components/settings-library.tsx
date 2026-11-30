"use client";

import { useState } from "react";
import { describeDeadline } from "../lib/career/dates";
import { eventAnchor, eventDate, eventsPath } from "../lib/events/contract";
import { useStudentSupport } from "../lib/student-support/store";
import { httpsUrl } from "../lib/career/contract";
import { downloadBlob, loadPdf } from "../lib/personal/pdf";
import { useWorkspace } from "../lib/personal/use-workspace";
import { canvaDocumentUrl, documentHref, dossierHref, homeAnchor, type CareerDocument, type Version } from "../lib/personal/workspace";

const dateLabel = (value: string) => new Date(value).toLocaleDateString("fr-FR", { dateStyle: "medium" });
const title = (document: CareerDocument) => document.draft.title || (document.kind === "cv" ? "CV" : "Lettre de motivation");

export function SettingsDocuments({ close }: { close: () => void }) {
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
    <p className="settings-lead">Tes CV, lettres et versions PDF enregistrés sur ce navigateur.</p>
    {message && <p role="status">{message}</p>}
    {items.length === 0 ? <p>Aucun document enregistré.</p> : <div className="settings-card">
      {items.map((item) => {
        const application = applications[item.applicationId];
        const source = application && httpsUrl(application.offer.url)?.href;
        return <article className="settings-row settings-library-row" key={item.id}>
          <div>
            <strong>{title(item)}</strong>
            <small>{item.kind === "cv" ? "CV" : "Lettre de motivation"} · {item.source === "canva" ? "Créé avec Canva" : "Créé dans CappyCap"} · Mis à jour le {dateLabel(item.updated)}</small>
            <small>{application ? application.offer.title + " · " + application.offer.employer + " · " + application.offer.source : "Sans candidature associée"}</small>
          </div>
          <div className="settings-library-actions">
            <a href={documentHref(item.id)} onClick={close}>Ouvrir le document</a>
            {application && <a href={dossierHref(application.id, "#dossier")} onClick={close}>Fiche du poste</a>}
            {source && <a href={source} target="_blank" rel="noopener noreferrer">Offre originale</a>}
          </div>
          {item.versions.length ? <details>
            <summary>Versions PDF ({item.versions.length})</summary>
            <ul className="settings-library-versions">{item.versions.map((version) => {
              const editUrl = canvaDocumentUrl(version.canvaUrl);
              return <li key={version.id}>
                <span>{dateLabel(version.created)} · {version.filename}</span>
                <div className="settings-library-actions">
                  <button type="button" onClick={() => void download(version)}>Télécharger le PDF</button>
                  {editUrl && <a href={editUrl} target="_blank" rel="noopener noreferrer">Ouvrir dans Canva</a>}
                </div>
              </li>;
            })}</ul>
          </details> : <small>Brouillon · aucun PDF exporté</small>}
        </article>;
      })}
    </div>}
  </>;
}

export function SettingsFavorites({ close }: { close: () => void }) {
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
    <p className="settings-lead">Tes favoris et les documents associés aux offres enregistrées.</p>
    {!homes.length && !jobs.length && !tasks.length && !favoriteEvents.length && <p>Aucun favori enregistré.</p>}
    {homes.length > 0 && <><h3>Logements</h3><div className="settings-card">
      {homes.map(({ listing, status }) => {
        const source = httpsUrl(listing.url)?.href;
        return <article className="settings-row settings-library-row" key={listing.id ?? listing.url}>
          <div><strong>{listing.title}</strong><small>{[listing.location, listing.source, listing.leadKind ? "Piste à consulter" : status].filter(Boolean).join(" · ")}</small></div>
          <div className="settings-library-actions">
            <a href={"/rubriques/logement#" + encodeURIComponent(homeAnchor(listing))} onClick={close}>Voir le favori</a>
            {source && <a href={source} target="_blank" rel="noopener noreferrer">Ouvrir la source</a>}
          </div>
        </article>;
      })}
    </div></>}
    {jobs.length > 0 && <><h3>Stages et emplois</h3><div className="settings-card">
      {jobs.map(({ id, offer, status }) => {
        const source = httpsUrl(offer.url)?.href;
        const documents = documentsByApplication.get(id) ?? [];
        return <article className="settings-row settings-library-row" key={id}>
          <div><strong>{offer.title}</strong><small>{[offer.employer, offer.location, status].filter(Boolean).join(" · ")}</small></div>
          <div className="settings-library-actions">
            <a href={dossierHref(id, "#dossier")} onClick={close}>Fiche du poste</a>
            {source && <a href={source} target="_blank" rel="noopener noreferrer">Offre originale</a>}
          </div>
          {documents.length > 0 && <ul className="settings-library-versions" aria-label="Documents associés">
            {documents.map((doc) => <li key={doc.id}><a href={documentHref(doc.id)} onClick={close}>{title(doc)}</a></li>)}
          </ul>}
        </article>;
      })}
    </div></>}
    {favoriteEvents.length > 0 && <><h3>Événements</h3><div className="settings-card">
      {favoriteEvents.map(({ listing, attending }) => <article className="settings-row settings-library-row" key={listing.id}>
        <div><strong>{listing.title}</strong><small>{listing.city} · {eventDate(listing.start)}{attending && " · J’y vais"}</small>
          {listing.deadline && <small>Inscription jusqu’au {describeDeadline(listing.deadline)}</small>}</div>
        <div className="settings-library-actions">
          <a href={eventsPath + "#" + eventAnchor(listing.id)} onClick={close}>Voir le favori</a>
          <a href={listing.url} target="_blank" rel="noopener noreferrer">Ouvrir la source</a>
        </div>
      </article>)}
    </div></>}
    {tasks.length > 0 && <><h3>Tâches</h3><div className="settings-card">
      {tasks.map((task) => <article className="settings-row settings-library-row" key={task.id}>
        <div><strong>{task.title}</strong><small>{[state.applications[task.applicationId]?.offer.title, task.done ? "Terminée" : "À faire"].filter(Boolean).join(" · ")}</small></div>
        <div className="settings-library-actions"><a href={dossierHref(task.applicationId, "#" + encodeURIComponent(task.id))} onClick={close}>Voir la tâche</a></div>
      </article>)}
    </div></>}
  </>;
}
