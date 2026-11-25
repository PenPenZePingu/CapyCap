"use client";

import { ArrowUpRight, FileText, Heart, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { careerStatuses, ongoingCareerStatuses } from "../../lib/career/contract";
import { describeDeadline, dueGroup, dueGroups, isoDate, type Deadline } from "../../lib/career/dates";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { deleteTask, favoriteKey, patchTask, saveTask, setFavorite, updateApplication,
  type Application, type DocumentKind, type Task } from "../../lib/personal/workspace";
import { OpportunityFacts } from "./opportunity-card";
import styles from "./career.module.css";

export function DeadlineFields({ value, prefix = "due", label = "Date limite" }: { value?: Deadline; prefix?: string; label?: string }) {
  return <div className={styles.fields}>
    <label>{label}<input type="date" name={prefix + "Date"} defaultValue={value?.date} /></label>
    <label>Heure (facultatif)<input type="time" name={prefix + "Time"} defaultValue={value?.time} /></label>
    <label>Fuseau horaire<input name={prefix + "Zone"} maxLength={45} placeholder="Europe/Paris ou UTC+01:00" defaultValue={value?.zone} /></label>
  </div>;
}

function fromDeadline(form: FormData, previous?: Deadline, prefix = "due") {
  const date = String(form.get(prefix + "Date") ?? "");
  const time = String(form.get(prefix + "Time") ?? "") || undefined;
  const zone = String(form.get(prefix + "Zone") ?? "").trim() || undefined;
  if (date === (previous?.date ?? "") && time === previous?.time && zone === previous?.zone) return previous;
  return isoDate(date) ? { date, time, zone, origin: "manual" as const, evidence: previous?.evidence, url: previous?.url } : undefined;
}

export function DeadlineEdit({ value, label, set }: { value?: Deadline; label?: string; set: (value?: Deadline) => void }) {
  const [open, setOpen] = useState(false);
  return <div className={styles.stack}>
    <div className={styles.row}><span>{label ? label + " · " : ""}{describeDeadline(value)}</span>
      {value?.date && <span className={styles.tag} data-urgent={dueGroup(value) <= 2}>{dueGroups[dueGroup(value)]}</span>}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>Modifier {label?.toLowerCase() ?? "la date limite"}</button></div>
    {value?.evidence && <p className={styles.muted}>Annonce originale · « {value.evidence} » {value.url && <a href={value.url} target="_blank" rel="noopener noreferrer">Source</a>}</p>}
    {open && <form className={styles.stack} onSubmit={(event) => {
      event.preventDefault(); set(fromDeadline(new FormData(event.currentTarget), value)); setOpen(false);
    }}><DeadlineFields value={value} label={label} /><div className={styles.row}><button>Enregistrer la date</button>
      <button type="button" onClick={() => { set(undefined); setOpen(false); }}>Effacer la date</button></div></form>}
  </div>;
}

const originLabels = { source: "Exigé par l’annonce", cappy: "Recommandé par Cappy", manual: "Ajouté par moi" };

export function TaskEditor({ applicationId, task, favorite, close }: {
  applicationId: string; task?: Task; favorite?: boolean; close: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "");
    const priority = form.get("priority") === "Haute" ? "Haute" : "Normale";
    if (saveTask(applicationId, { title, description, priority, due: fromDeadline(form, task?.due) }, form.has("favorite"), task?.id)) close();
  }
  return <form className={styles.taskForm} onSubmit={submit}>
    <label>Titre de la tâche<input name="title" maxLength={160} defaultValue={task?.title} required /></label>
    <label>Description<textarea name="description" maxLength={1000} defaultValue={task?.description} /></label>
    <DeadlineFields value={task?.due} />
    <div className={styles.row}>
      <label>Priorité<select name="priority" defaultValue={task?.priority ?? "Normale"}><option>Normale</option><option>Haute</option></select></label>
      <label className={styles.check}><input type="checkbox" name="favorite" defaultChecked={favorite} /> Ajouter aux favoris</label>
    </div>
    <div className={styles.row}><button className={styles.primary} type="submit">Enregistrer la tâche</button>
      <button type="button" onClick={close}>Annuler</button></div>
  </form>;
}

export function TaskRow({ task, favorite, compact = false }: { task: Task; favorite: boolean; compact?: boolean }) {
  const [editing, setEditing] = useState(false);
  return <article className={styles.task} data-done={task.done} id={task.id}>
    <div className={styles.row}>
      <label className={styles.check}><input type="checkbox" checked={task.done} onChange={(event) =>
        patchTask(task.id, { done: event.target.checked })} /><strong>{task.title}</strong></label>
      <button type="button" aria-pressed={favorite} aria-label={favorite ? "Retirer la tâche des favoris" : "Mettre la tâche en favori"}
        onClick={() => setFavorite("task", task.id, !favorite)}><Heart size={17} fill={favorite ? "currentColor" : "none"} /></button>
    </div>
    {!compact && <p className={styles.muted}>{originLabels[task.origin]}{task.priority === "Haute" ? " · Priorité haute" : ""}</p>}
    {!compact && task.description && <p>{task.description}</p>}
    {compact ? <DeadlineEdit value={task.due} set={(due) => patchTask(task.id, { due })} /> :
      <div className={styles.row}>
        <span>{describeDeadline(task.due)}</span>
        {task.due?.date && <span className={styles.tag} data-urgent={dueGroup(task.due) <= 2}>{dueGroups[dueGroup(task.due)]}</span>}
        <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing}>Modifier</button>
        <button type="button" aria-label="Supprimer la tâche" onClick={() => {
          if (window.confirm("Supprimer cette tâche de la candidature ?")) deleteTask(task.id);
        }}><Trash2 size={17} /></button>
      </div>}
    {editing && <TaskEditor applicationId={task.applicationId} task={task} favorite={favorite} close={() => setEditing(false)} />}
  </article>;
}

export type ApplicationView = "all" | "favorites" | "ongoing";

export function Applications({ selected, select, generate, openDocument, view, setView }: {
  selected?: Application; select: (id: string) => void; generate: (kind: DocumentKind) => void; openDocument: (id: string) => void;
  view: ApplicationView; setView: (view: ApplicationView) => void;
}) {
  const state = useWorkspace();
  const [adding, setAdding] = useState(false);
  const apps = Object.values(state.applications).sort((a, b) => b.created.localeCompare(a.created))
    .filter((app) => view === "all" || (view === "ongoing" ? ongoingCareerStatuses.has(app.status) : !!state.favorites[favoriteKey("career", app.id)]));
  const tasks = selected ? Object.values(state.tasks).filter((task) => task.applicationId === selected.id) : [];
  const documents = selected ? Object.values(state.documents).filter((doc) => doc.applicationId === selected.id) : [];
  const count = tasks.filter(({ done }) => done).length;
  return <div className={styles.stack}>
    <section className={styles.panel} aria-labelledby="career-applications-title">
      <h2 id="career-applications-title">Mes favoris et candidatures</h2>
      <label>Afficher<select value={view} onChange={(event) => setView(event.target.value as ApplicationView)}><option value="all">Tous les dossiers</option>
        <option value="favorites">Offres favorites</option><option value="ongoing">Candidatures en cours</option></select></label>
      {!apps.length ? <p>{view === "all" ? "Enregistre une offre pour ouvrir son dossier." : "Aucun dossier dans cette vue."}</p> : <div className={styles.grid}>{apps.map((app) => {
        const favorite = !!state.favorites[favoriteKey("career", app.id)];
        return <article className={styles.tile} key={app.id}>
          <h3>{app.offer.title}</h3><p>{app.offer.employer} · {app.status}</p><span className={styles.tag}>{describeDeadline(app.due)}</span>
          <div className={styles.row}><button type="button" aria-pressed={selected?.id === app.id} onClick={() => select(app.id)}>Ouvrir le dossier</button>
            <button type="button" aria-pressed={favorite} onClick={() => setFavorite("career", app.id, !favorite)}>{favorite ? "Retirer le favori" : "Mettre en favori"}</button></div>
        </article>;
      })}</div>}
    </section>
    {selected && <section className={styles.panel} id="dossier" aria-labelledby="career-dossier-title">
      <h2 id="career-dossier-title">{selected.offer.title}</h2>
      <p>{selected.offer.employer}</p>
      <a className={styles.action} href={selected.offer.url} target="_blank" rel="noopener noreferrer">Voir l’offre originale <ArrowUpRight size={16} /></a>
      <div className={styles.fields} key={selected.id}>
        <label>Statut de candidature<select value={selected.status} onChange={(event) => updateApplication(selected.id, {
          status: event.target.value as Application["status"],
        })}>{careerStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Date d’envoi<input type="date" value={selected.sentDate ?? ""} onChange={(event) =>
          updateApplication(selected.id, { sentDate: event.target.value || undefined })} /></label>
      </div>
      <label>Notes<textarea maxLength={3500} value={selected.notes} onChange={(event) => updateApplication(selected.id, { notes: event.target.value })} /></label>
      <DeadlineEdit key={selected.id + ":deadline"} value={selected.due} set={(due) => updateApplication(selected.id, { due })} />
      <DeadlineEdit key={selected.id + ":interview"} label="Entretien" value={selected.interview} set={(interview) => updateApplication(selected.id, { interview })} />
      <details><summary>Annonce enregistrée et exigences</summary><OpportunityFacts offer={selected.offer} full />
        {selected.offer.requirements.map(({ title, evidence }) => <p key={title}>{title} · « {evidence} »</p>)}</details>
      <div className={styles.row}>
        <button className={styles.primary} type="button" onClick={() => generate("cv")}><FileText size={18} /> Cappy, prépare mon CV</button>
        <button className={styles.primary} type="button" onClick={() => generate("letter")}><FileText size={18} /> Cappy, rédige ma lettre</button>
        {documents.map((doc) => <button type="button" key={doc.id} onClick={() => openDocument(doc.id)}>{doc.draft.title}</button>)}
      </div>
      <h3>Checklist</h3><label>{count} tâches terminées sur {tasks.length}<progress value={count} max={Math.max(1, tasks.length)} /></label>
      <button type="button" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus size={18} /> Ajouter une tâche</button>
      {adding && <TaskEditor key={selected.id} applicationId={selected.id} close={() => setAdding(false)} />}
      <div className={styles.stack}>{tasks.map((task) => <TaskRow key={task.id} task={task} favorite={!!state.favorites[favoriteKey("task", task.id)]} />)}</div>
    </section>}
  </div>;
}
