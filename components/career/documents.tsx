"use client";

import { Download, FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { careerApi } from "../../lib/career/client";
import { localProfileProposals } from "../../lib/career/profile";
import { profileFields, type CareerProfile, type ProfileField } from "../../lib/career/contract";
import { composeDocument, confirmedFacts } from "../../lib/career/document";
import { deletePdf, downloadBlob, loadPdf, pdfFilename, putPdf, readCvPdf, renderPdf } from "../../lib/personal/pdf";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { dossierHref, saveDocument, updateWorkspace, type Application, type CareerDocument, type DocumentKind, type Draft, type Version } from "../../lib/personal/workspace";
import { PersonalTransfer } from "./personal-transfer";
import { CanvaResume } from "./canva-resume";
import styles from "./career.module.css";

const createLayout: Draft = { language: "fr", template: "compact", tone: "formal", title: "", motivation: "", sections: [] };

function ProfileEditor({ initialText, source, setSource }: { initialText?: string; source: string; setSource: (value: string) => void }) {
  const state = useWorkspace();
  const [editing, setEditing] = useState<CareerProfile | null>(null);
  const profile = editing ?? state.profile;
  const [consent, setConsent] = useState(false);
  const [proposals, setProposals] = useState<{ field: ProfileField; quote: string; checked: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const reader = useRef<HTMLInputElement>(null);

  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { await operation(); } catch (error) { setMessage(error instanceof Error ? error.message : "L’opération a échoué."); }
    finally { setBusy(false); }
  }
  function save(profile: CareerProfile) {
    if (updateWorkspace((old) => ({ ...old, profile }))) { setEditing(null); setMessage("Profil enregistré."); }
  }
  function importPdf(file: File) {
    void run(async () => {
      setSource(await readCvPdf(file));
      setProposals([]);
      setConsent(false);
      setMessage("Texte extrait. Relis-le avant de l’analyser.");
    });
  }
  return <section className={styles.panel} aria-labelledby="career-profile-title">
    <h2 id="career-profile-title">Mon profil</h2>
    <p>Renseigne les faits à utiliser dans tes candidatures. Les coordonnées restent dans ce navigateur.</p>
    <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); save(profile); }}>
      <div className={styles.fields}>{(Object.entries(profileFields) as [ProfileField, string][]).map(([field, label]) =>
        <label key={field}>{label}{field === "name" || field === "contact" ?
          <input maxLength={200} value={profile[field] ?? ""} onChange={(event) => setEditing({ ...profile, [field]: event.target.value })} /> :
          <textarea maxLength={1800} value={profile[field] ?? ""} placeholder="Un élément par ligne"
            onChange={(event) => setEditing({ ...profile, [field]: event.target.value })} />}</label>)}
      </div>
      <div className={styles.row}><button className={styles.primary}>Enregistrer mon profil</button>
        <button type="button" onClick={() => { if (window.confirm("Effacer les informations du profil ?")) save({}); }}>Effacer mon profil</button></div>
    </form>
    <details open={Boolean(initialText) || undefined}><summary>Décrire mon parcours ou importer un CV</summary>
      <div className={styles.stack} onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }} onDrop={(event) => {
        const file = event.dataTransfer.files[0];
        if (!file) return;
        event.preventDefault();
        importPdf(file);
      }}>
        <div className={styles.row}><button type="button" disabled={busy} onClick={() => reader.current?.click()}>
          <FileUp size={17} /> Importer un CV PDF</button><span>Ou déposer le PDF ici · 8 Mo · 20 pages</span></div>
        <input aria-label="Importer un fichier PDF" ref={reader} hidden type="file" accept=".pdf,application/pdf"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
            if (file) importPdf(file);
          }} />
        <label>Texte à relire<textarea value={source} maxLength={6500} rows={7} onChange={(event) => {
          setSource(event.target.value); setProposals([]); setConsent(false);
        }} /></label>
        <button type="button" disabled={!source.trim() || busy} onClick={() => {
          const result = localProfileProposals(source);
          setProposals(result.map((item) => ({ ...item, checked: true })));
          setMessage(result.length ? "Vérifie chaque proposition avant de l’ajouter." : "Aucun passage classé. Tu peux remplir le profil à la main.");
        }}>Organiser le texte localement</button>
        <label className={styles.check}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          J’autorise l’envoi du texte ci-dessus à Groq pour proposer des rubriques. Je peux retirer les données personnelles avant l’envoi.</label>
        <button type="button" disabled={!source.trim() || !consent || busy} onClick={() => void run(async () => {
          const result = await careerApi<{ field: ProfileField; quote: string }[]>({ action: "profile", source, consent: true });
          setProposals(result.map((item) => ({ ...item, checked: true })));
          setMessage(result.length ? "Vérifie chaque proposition avant de l’ajouter." : "Aucun passage classé. Tu peux renseigner le profil à la main.");
        })}>Analyser les informations</button>
        {proposals.length > 0 && <div className={styles.stack}>
          {proposals.map((item, index) => <label className={styles.check} key={index}><input type="checkbox" checked={item.checked}
            onChange={(event) => setProposals((old) => old.map((proposal, position) => position === index ? { ...proposal, checked: event.target.checked } : proposal))} />
            {profileFields[item.field]} · {item.quote}</label>)}
          <button type="button" onClick={() => {
            const next = { ...profile };
            for (const item of proposals.filter(({ checked }) => checked)) {
              const values = new Set((next[item.field] ?? "").split("\n").filter(Boolean));
              values.add(item.quote); next[item.field] = [...values].join("\n").slice(0, 1800);
            }
            save(next); setProposals([]); setSource(""); setConsent(false);
          }}>Confirmer et ajouter au profil</button>
        </div>}
      </div>
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}

export function Documents({ selected, editor, kind, open, selectApplication, profileText }: {
  selected?: Application; editor?: CareerDocument; kind: DocumentKind; open: (id: string) => void;
  selectApplication: (id: string) => void; profileText?: string;
}) {
  const state = useWorkspace();
  const [sourceEdit, setSourceEdit] = useState<{ seed?: string; value: string }>();
  const source = sourceEdit && sourceEdit.seed === profileText ? sourceEdit.value : profileText ?? "";
  const [layout, setLayout] = useState<Draft | null>(null);
  const settings = layout ?? editor?.draft ?? createLayout;
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [replaceSection, setReplaceSection] = useState<number | undefined>();
  const application = editor ? state.applications[editor.applicationId] : selected;
  const documents = Object.values(state.documents).sort((a, b) => b.updated.localeCompare(a.updated));

  function saveDraft(draft: Draft) {
    if (!editor) { setLayout(draft); return; }
    if (updateWorkspace((old) => {
      const latest = old.documents[editor.id];
      return latest ? { ...old, documents: { ...old.documents, [editor.id]: { ...latest, draft, updated: new Date().toISOString() } } } : old;
    })) setLayout(null);
  }

  async function run(operation: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { await operation(); } catch (error) { setMessage(error instanceof Error ? error.message : "L’opération a échoué."); }
    finally { setBusy(false); }
  }

  async function generate(assisted: boolean) {
    if (!application) throw new Error("Sélectionne un dossier de candidature.");
    const facts = confirmedFacts(state.profile);
    if (!facts.length) throw new Error("Ajoute au moins un élément confirmé à ton profil.");
    const selection = assisted ? await careerApi<{ facts: number[]; missions: number[] }>({
      action: "document", consent, facts: facts.map(({ text }) => text), missions: application.offer.missions,
      offer: [application.offer.title, application.offer.employer, ...application.offer.skills].join("\n").slice(0, 1200),
    }) : { facts: facts.map((_, index) => index).slice(0, 14), missions: application.offer.missions.map((_, index) => index).slice(0, 2) };
    if (!selection.facts.length) throw new Error("Aucun élément pertinent n’a été sélectionné. Vérifie le profil ou prépare un brouillon local.");
    const docKind = editor?.kind ?? kind;
    const draft = composeDocument(docKind, state.profile, application.offer, settings, selection);
    const date = new Date().toISOString();
    if (editor && replaceSection !== undefined) {
      const section = editor.draft.sections[replaceSection];
      const replacement = draft.sections.find((item) => item.title === section?.title);
      if (!replacement) throw new Error("Le brouillon proposé ne contient pas cette rubrique.");
      saveDraft({ ...editor.draft, sections: editor.draft.sections.map((item, index) => index === replaceSection ? replacement : item) });
      setReplaceSection(undefined); setMessage("Rubrique mise à jour."); return;
    }
    const id = "document:" + crypto.randomUUID();
    if (!saveDocument({ id, kind: docKind, applicationId: application.id, draft, created: date, updated: date, versions: [] })) return;
    setLayout(null); setConsent(false); open(id);
    setMessage(editor ? "Nouvelle proposition sauvegardée dans la bibliothèque." : "Brouillon sauvegardé. Relis-le avant de l’exporter.");
  }

  async function downloadVersion(version: Version) {
    const pdf = await loadPdf(version.id);
    if (!pdf) throw new Error("Le PDF de cette version est indisponible dans ce navigateur.");
    downloadBlob(pdf, version.filename);
  }

  async function archive(document: CareerDocument) {
    if (document.source === "canva") {
      const latest = document.versions[0];
      if (!latest) throw new Error("Aucun PDF Canva n’est enregistré pour ce dossier.");
      return downloadVersion(latest);
    }
    const existing = document.versions.find((version) => JSON.stringify(version.draft) === JSON.stringify(document.draft));
    if (existing) return downloadVersion(existing);
    if (!document.draft.title.trim() || !document.draft.sections.some(({ body }) => body.trim())) throw new Error("Ajoute un titre et du contenu au document.");
    const pdf = await renderPdf(document.draft);
    const id = "pdf:" + crypto.randomUUID();
    const filename = pdfFilename(document, state.applications[document.applicationId]?.offer.employer, state.profile.name);
    await putPdf(id, pdf);
    const version: Version = { id, filename, created: new Date().toISOString(), draft: document.draft };
    let archive: Version | undefined;
    const saved = updateWorkspace((old) => {
      const latest = old.documents[document.id];
      if (!latest) return old;
      archive = latest.versions.find((item) => JSON.stringify(item.draft) === JSON.stringify(version.draft)) ?? version;
      if (archive !== version) return old;
      return { ...old, documents: { ...old.documents,
        [document.id]: { ...latest, versions: [version, ...latest.versions], updated: version.created } } };
    });
    if (!saved || archive !== version) {
      await deletePdf(version.id);
      if (saved && archive) return downloadVersion(archive);
      throw new Error("Impossible d’enregistrer la version. Vérifie que le document existe encore.");
    }
    downloadBlob(pdf, filename);
    setMessage("PDF archivé dans le navigateur.");
  }

  return <div className={styles.stack}>
    <ProfileEditor key={profileText ?? "profile"} initialText={profileText} source={source}
      setSource={(value) => setSourceEdit({ seed: profileText, value })} />
    <CanvaResume source={source} profile={state.profile} application={application} />
    <section className={styles.panel} id="career-documents" aria-labelledby="career-documents-title">
      <h2 id="career-documents-title">Mes documents</h2>
      <p>Les brouillons et les versions PDF restent disponibles dans ce navigateur et à cette adresse CapyCap.</p>
      <label>Dossier de candidature<select value={application?.id ?? ""} onChange={(event) => selectApplication(event.target.value)}>
        <option value="">Choisir une offre enregistrée</option>{Object.values(state.applications).map((app) =>
          <option key={app.id} value={app.id}>{app.offer.title} · {app.offer.employer}</option>)}</select></label>
      {application && editor?.source !== "canva" && <div className={styles.stack}>
        <h3>{(editor?.kind ?? kind) === "cv" ? "Préparer mon CV" : "Préparer ma lettre"}</h3>
        <div className={styles.fields}>
          <label>Langue<select value={settings.language} onChange={(event) => saveDraft({ ...settings, language: event.target.value as Draft["language"] })}>
            <option value="fr">Français</option><option value="en">English</option></select></label>
          <label>Modèle<select value={settings.template} onChange={(event) => saveDraft({ ...settings, template: event.target.value as Draft["template"] })}>
            <option value="compact">Compact · priorité à une page</option><option value="classic">Classique</option></select></label>
          <label>Style<select value={settings.tone} onChange={(event) => saveDraft({ ...settings, tone: event.target.value as Draft["tone"] })}>
            <option value="formal">Formel</option><option value="direct">Direct et concis</option></select></label>
        </div>
        {(editor?.kind ?? kind) === "letter" && <label>Qu’est-ce qui t’intéresse dans ce poste ?
          <textarea maxLength={1200} value={settings.motivation} onChange={(event) => saveDraft({ ...settings, motivation: event.target.value })} /></label>}
        {editor && <label>Réviser uniquement une rubrique<select value={replaceSection ?? ""} onChange={(event) => setReplaceSection(event.target.value === "" ? undefined : Number(event.target.value))}>
          <option value="">Créer une nouvelle proposition</option>{editor.draft.sections.map((item, index) => <option key={index} value={index}>{item.title || "Introduction"}</option>)}</select></label>}
        <label className={styles.check}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
          J’autorise l’envoi de mes expériences, études et compétences confirmées à Groq pour sélectionner les passages utiles.</label>
        <div className={styles.row}><button className={styles.primary} type="button" disabled={busy || !consent} onClick={() => void run(() => generate(true))}>Préparer avec Cappy</button>
          <button type="button" disabled={busy} onClick={() => void run(() => generate(false))}>Créer un brouillon local</button></div>
      </div>}
      {!documents.length ? <p>Aucun document enregistré.</p> :
        <div className={styles.grid}>{documents.map((doc) => <article className={styles.tile} key={doc.id}>
          <h3>{doc.draft.title}</h3><p>{doc.source === "canva" ? "CV Canva" : doc.kind === "cv" ? "CV" : "Lettre"} · {state.applications[doc.applicationId]?.offer.employer} · {doc.versions.length} PDF</p>
          <div className={styles.row}>
            <button type="button" onClick={() => { setLayout(null); open(doc.id); }}>Ouvrir</button>
            <button type="button" disabled={busy} onClick={() => void run(() => archive(doc))}><Download size={16} /> Télécharger</button>
            {doc.source !== "canva" && <button type="button" onClick={() => {
              const now = new Date().toISOString(), id = "document:" + crypto.randomUUID();
              if (saveDocument({ ...doc, id, draft: { ...doc.draft, title: doc.draft.title + " (copie)" }, created: now, updated: now, versions: [] })) open(id);
            }}>Dupliquer</button>}
            <button type="button" disabled={busy} onClick={() => void run(async () => {
              if (!window.confirm("Supprimer ce document et toutes ses versions PDF ?")) return;
              if (!updateWorkspace((old) => { const items = { ...old.documents }; delete items[doc.id]; return { ...old, documents: items }; })) return;
              await Promise.all(doc.versions.map(({ id }) => deletePdf(id))); setMessage("Document supprimé.");
            })}>Supprimer</button>
          </div>
        </article>)}</div>}
      {editor?.source === "canva" && <section id="career-document-editor" aria-label="CV Canva" className={styles.editor}>
        <h3>{editor.draft.title}</h3>
        {editor.applicationId && <a className={styles.action} href={dossierHref(editor.applicationId, "#dossier")}>Ouvrir la fiche du poste</a>}
        {editor.versions.map((version) => <div key={version.id} className={styles.row}>
          <span>{new Date(version.created).toLocaleString("fr-FR")}</span>
          <button type="button" disabled={busy} onClick={() => void run(() => downloadVersion(version))}>
            <Download size={16} /> Télécharger le PDF Canva
          </button>
        </div>)}
      </section>}
      {editor && editor.source !== "canva" && <section id="career-document-editor" aria-label="Éditeur de document" className={styles.editor}>
        <label>Titre du document<input value={editor.draft.title} maxLength={180}
          onChange={(event) => saveDraft({ ...editor.draft, title: event.target.value })} /></label>
        <div className={styles.documentPreview} data-template={editor.draft.template}>
          <h3>{editor.draft.title}</h3>
          {editor.draft.sections.map((section, index) => <div className={styles.stack} key={index}>
            <label>Rubrique {index + 1}<input value={section.title} maxLength={120} onChange={(event) => saveDraft({
              ...editor.draft, sections: editor.draft.sections.map((item, position) => position === index ? { ...item, title: event.target.value } : item),
            })} /></label>
            <label>Contenu {index + 1}<textarea rows={Math.max(2, Math.min(14, section.body.split("\n").length + 1))} maxLength={5000}
              value={section.body} onChange={(event) => saveDraft({ ...editor.draft, sections: editor.draft.sections.map((item, position) =>
                position === index ? { ...item, body: event.target.value } : item) })} /></label>
            <div className={styles.row}>
              <button type="button" disabled={!index} onClick={() => {
                const sections = [...editor.draft.sections]; [sections[index - 1], sections[index]] = [sections[index], sections[index - 1]];
                saveDraft({ ...editor.draft, sections });
              }}>Monter</button>
              <button type="button" onClick={() => saveDraft({ ...editor.draft, sections: editor.draft.sections.filter((_, position) => position !== index) })}>Retirer la rubrique</button>
            </div>
          </div>)}
          <button type="button" onClick={() => saveDraft({ ...editor.draft, sections: [...editor.draft.sections, { title: "", body: "" }] })}>Ajouter une rubrique</button>
        </div>
        <button className={styles.primary} type="button" disabled={busy} onClick={() => void run(() => archive(editor))}>
          <Download size={18} /> Télécharger {editor.kind === "cv" ? "mon CV" : "ma lettre"} en PDF</button>
        {editor.versions.length > 0 && <details><summary>Versions PDF enregistrées ({editor.versions.length})</summary>
          {editor.versions.map((version) => <div key={version.id} className={styles.row}>
            <span>{new Date(version.created).toLocaleString("fr-FR")}</span>
            <button type="button" disabled={busy} onClick={() => void run(() => downloadVersion(version))}>Télécharger cette version</button>
            <button type="button" onClick={() => {
              if (window.confirm("Rétablir ce texte dans le brouillon ?")) saveDraft(version.draft);
            }}>Restaurer cette version</button>
          </div>)}</details>}
      </section>}
      {message && <p role="status">{message}</p>}
    </section>
    <PersonalTransfer />
  </div>;
}
