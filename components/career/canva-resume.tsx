"use client";
import { useT } from "../../lib/i18n/client";


import { Download, ExternalLink } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { initialResumeStyle, requestedPages, resumeFilename, resumeStyles, type DesignStep, type ResumeCopy, type ResumeStyle } from "../../lib/canva/resume-contract";
import type { CareerProfile } from "../../lib/career/contract";
import { archiveCanvaCv, downloadBlob, extractPdfText } from "../../lib/personal/pdf";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { dossierHref, favoriteKey, type Application } from "../../lib/personal/workspace";
import styles from "./career.module.css";

type Draft = { id: string; copy: ResumeCopy; pages: 1 | 2 };
type Prepared = Draft & { applicationId?: string; language: ResumeStyle["language"] };
type Ready = { draft: Prepared; blob: Blob; url: string; filename: string; editUrl?: string; linked?: boolean };
const api = "/api/canva/resume";
const normalize = (value: string) => value.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const consentMessages: Record<string, string> = {
  "resume-refused": "Canva n’a pas accordé l’autorisation. Relance le consentement si tu veux continuer.",
  "resume-scope": "Il manque une autorisation. Active Lecture et Écriture du contenu des designs dans Canva Developers, puis réautorise le CV.",
  "resume-failed": "Le retour de Canva a échoué. Vérifie le callback Preview et les autorisations de l’application.",
};

class ResumeRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function send(action: string, body: object, signal: AbortSignal) {
  const response = await fetch(api, {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
    body: JSON.stringify({ action, ...body }), signal,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => undefined);
    throw new ResumeRequestError(response.status, typeof data?.error === "string" ? data.error : "La requête CV a échoué.");
  }
  return response;
}

function delay(seconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = window.setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, seconds * 1000);
    function stop() { window.clearTimeout(timer); reject(signal.reason); }
    signal.addEventListener("abort", stop, { once: true });
  });
}

async function verifyPdf(blob: Blob, draft: Draft) {
  const { text, pages } = await extractPdfText(new Uint8Array(await blob.arrayBuffer()), 20, 45_000);
  if (pages !== draft.pages) throw new Error(`Canva a produit ${pages} page(s) au lieu de ${draft.pages}. Demande une mise en page plus adaptée.`);
  const document = normalize(text);
  if (document.length < 25) throw new Error("Le PDF ne contient pas assez de texte sélectionnable.");
  const facts = [
    ...draft.copy.contact,
    ...draft.copy.sections.flatMap((section) => section.entries.flatMap(({ heading, detail, lines }) => [heading, detail, ...lines])),
  ].filter(Boolean);
  if (draft.copy.title !== "CV") facts.unshift(draft.copy.title);
  const missing = facts.filter((fact) => !document.includes(normalize(fact)));
  if (missing.length) throw new Error(`Le PDF Canva omet ou reformule ${missing.length} passage(s) vérifiés. Demande à Cappy de conserver le texte mot pour mot.`);
}

const offerTitle = ({ title, employer }: Application["offer"]) => [title, employer].filter(Boolean).join(" · ");

export function CanvaResume({ source, profile, application }: { source: string; profile: CareerProfile; application?: Application }) {
  const t = useT();
  const consentOutcome = useSearchParams().get("canvaCV");
  const workspace = useWorkspace();
  const [applicationId, setApplicationId] = useState(application?.id ?? "");
  const selected = Object.hasOwn(workspace.applications, applicationId) ? workspace.applications[applicationId] : undefined;
  const favorites = Object.values(workspace.applications).filter(({ id }) => id === applicationId ||
    Object.hasOwn(workspace.favorites, favoriteKey("career", id)));
  const [access, setAccess] = useState<"owner" | "authorize" | "ready" | "hidden">("hidden");
  const [style, setStyle] = useState<ResumeStyle>({ ...initialResumeStyle, language: t.locale, target: application ? offerTitle(application.offer) : "" });
  const [color, setColor] = useState("#342b53");
  const [consent, setConsent] = useState(false);
  const [stage, setStage] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Prepared>();
  const [revision, setRevision] = useState("");
  const [ready, setReady] = useState<Ready>();
  const [editUrl, setEditUrl] = useState<string>();
  const [pending, setPending] = useState<{ draft: Prepared; stage: "create" | "poll" | "export" }>();
  const operation = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(api, { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (response.status === 401) setAccess("owner");
      else if (response.ok) setAccess((await response.json()).ready ? "ready" : "authorize");
    }).catch(() => undefined);
    return () => { controller.abort(); operation.current?.abort(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); };
  }, []);

  function patch<K extends keyof ResumeStyle>(key: K, value: ResumeStyle[K]) {
    setStyle((previous) => ({ ...previous, [key]: value }));
  }

  function chooseApplication(id: string) {
    setApplicationId(id);
    patch("target", id && workspace.applications[id] ? offerTitle(workspace.applications[id].offer) : "");
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setDraft(undefined);
    setReady(undefined);
    setPending(undefined);
    setEditUrl(undefined);
    setStage("");
    setMessage("");
  }

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true); setMessage("");
    try { await task(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ResumeRequestError && error.status === 410) setAccess("authorize");
        setMessage(error instanceof Error ? error.message : "La génération du CV a échoué.");
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
      operation.current = null;
    }
  }

  async function prepare(signal: AbortSignal, change = "") {
    setStage("Analyse du parcours et rédaction du CV avec Cappy");
    const target = selected ? [...new Set([offerTitle(selected.offer), style.target, selected.offer.description,
      ...selected.offer.missions, ...selected.offer.skills])].join("\n").slice(0, 4000) : style.target;
    const response = await send("prepare", { source, profile, style: { ...style, target }, revision: change, consent }, signal);
    const next: Prepared = { ...await response.json() as Draft, applicationId: selected?.id, language: style.language };
    setDraft(next);
    if (change) {
      const pages = requestedPages(change);
      setStyle((previous) => ({ ...previous, ...(pages ? { pages } : {}),
        instructions: [previous.instructions, change].filter(Boolean).join("\n").slice(0, 1800) }));
    }
    setStage("Parcours analysé · texte prêt à relire");
    return next;
  }

  async function generate(item: Prepared, action: "create" | "poll" | "export", signal: AbortSignal) {
    setPending({ draft: item, stage: action });
    if (action !== "export") {
      setStage("Composition de la maquette graphique");
      let step = await (await send(action, { id: item.id }, signal)).json() as DesignStep;
      let waitBudget = 120;
      for (let attempt = 0; attempt < 8 && step.stage === "pending" && step.wait < waitBudget; attempt++) {
        setPending({ draft: item, stage: "poll" });
        setStage("Canva importe les formes et blocs de texte");
        waitBudget -= step.wait;
        await delay(step.wait, signal);
        step = await (await send("poll", { id: item.id }, signal)).json() as DesignStep;
      }
      if (step.stage === "pending") {
        setPending({ draft: item, stage: "poll" });
        setStage("Canva prépare toujours le design");
        return;
      }
      setEditUrl(step.editUrl);
      setPending({ draft: item, stage: "export" });
      await finish(item, step.editUrl, signal);
      return;
    }
    await finish(item, editUrl, signal);
  }

  async function attach(file: Ready) {
    const { applicationId, copy, pages, language } = file.draft;
    await archiveCanvaCv(applicationId ?? "", file.blob, file.filename, {
      title: copy.title === "CV" ? "CV Canva" : "CV Canva · " + copy.title,
      language, template: pages === 1 ? "compact" : "classic", tone: "formal", motivation: "",
      sections: copy.sections.map(({ title, entries }) => ({
        title, body: entries.map(({ heading, detail, lines }) => [heading, detail, ...lines].filter(Boolean).join("\n")).join("\n\n"),
      })),
    }, file.editUrl);
    setReady({ ...file, linked: true });
    setStage(applicationId ? "PDF Canva ajouté au dossier de candidature." : "PDF Canva enregistré dans Mes documents.");
  }

  async function finish(item: Prepared, url: string | undefined, signal: AbortSignal) {
    setStage("Export du PDF par Canva");
    let response = await send("export", { id: item.id }, signal);
    for (let retry = 0; retry < 3 && response.status === 202; retry++) {
      const { wait } = await response.json();
      await delay(wait, signal);
      response = await send("export", { id: item.id }, signal);
    }
    if (response.status === 202) {
      setStage("Canva prépare toujours le PDF");
      return;
    }
    if (!response.headers.get("Content-Type")?.startsWith("application/pdf")) throw new Error("Canva n’a pas renvoyé un PDF.");
    const blob = await response.blob();
    setStage("Vérification du texte et du nombre de pages");
    try { await verifyPdf(blob, item); }
    catch (error) { setPending(undefined); throw error; }
    if (signal.aborted) return;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    const blobUrl = URL.createObjectURL(blob);
    objectUrl.current = blobUrl;
    const file = { draft: item, blob, url: blobUrl, filename: resumeFilename(item.copy.title), editUrl: url };
    setReady(file);
    setPending(undefined);
    setStage("PDF Canva vérifié et prêt à télécharger");
    await attach(file);
  }

  if (access === "hidden") return null;

  return <section className={styles.panel} id="career-canva-cv" aria-labelledby="canva-cv-title">
    <h2 id="canva-cv-title">{t("Créer mon CV avec Canva")}</h2>
    {access === "authorize" && consentOutcome && Object.hasOwn(consentMessages, consentOutcome) &&
      <p role="alert">{t(consentMessages[consentOutcome])}</p>}
    {access === "owner" && <p>{t("Ouvre ta session propriétaire dans Paramètres → Applications connectées → Canva, puis rouvre cette rubrique.")}</p>}
    {access === "authorize" && <button type="button" className={styles.primary} disabled={busy} onClick={() => void run(async (signal) => {
      const response = await send("authorize", {}, signal);
      const { url } = await response.json();
      window.location.assign(url);
    })}>{t("Autoriser Canva pour mon CV")}</button>}
    {access === "ready" && <>
      <p>{t("Utilise les informations de ")}<a href="#career-profile-title">{t("Mon profil")}</a>{t(" et le texte libre ou importé au-dessus.")}</p>
      <label>{t("Offre favorite pour ce CV")}<select value={selected?.id ?? ""} disabled={busy} onChange={(event) => chooseApplication(event.target.value)}>
        <option value="">{t("CV sans dossier de candidature")}</option>
        {favorites.map(({ id, offer }) => <option key={id} value={id}>{t(offerTitle(offer))}</option>)}
      </select></label>
      {selected && <div className={styles.row}>
        <a className={styles.action} href={dossierHref(selected.id, "#dossier")}>{t("Ouvrir la fiche du poste")}</a>
        <a className={styles.action} href={selected.offer.url} target="_blank" rel="noopener noreferrer">{t("Voir l’offre originale")}</a>
      </div>}
      <details open>
        <summary>{t("Mon style")}</summary>
        <div className={styles.stack}>
          <div className={styles.fields}>
            <label>Style<select value={style.preset} onChange={(event) => patch("preset", event.target.value as ResumeStyle["preset"])}>
              {resumeStyles.map((name) => <option key={name} value={name}>{t(name)}</option>)}
            </select></label>
            <label>{t("Colonnes")}<select disabled={style.ats} value={style.ats ? 1 : style.columns} onChange={(event) => patch("columns", Number(event.target.value) as 1 | 2)}>
              <option value="1">{t("Une")}</option><option value="2">{t("Deux")}</option>
            </select></label>
            <label>{t("Pages")}<select value={style.pages} onChange={(event) => patch("pages", Number(event.target.value) as 1 | 2)}>
              <option value="1">{t("Une")}</option><option value="2">{t("Deux")}</option>
            </select></label>
            <label>{t("Langue des rubriques")}<select value={style.language} onChange={(event) => patch("language", event.target.value as "fr" | "en")}>
              <option value="fr">{t("Français")}</option><option value="en">English</option>
            </select></label>
            <label>{t("Couleur personnalisée")}<input type="color" value={color} onChange={(event) => setColor(event.target.value)} /></label>
          </div>
          <div className={styles.row}>
            <button type="button" disabled={style.colors.length >= 3 || style.colors.includes(color)} onClick={() => patch("colors", [...style.colors, color])}>{t("Ajouter la couleur")}</button>
            {style.colors.map((hex) => <button type="button" key={hex} onClick={() => patch("colors", style.colors.filter((item) => item !== hex))}>
              <span className={styles.resumeColor} style={{ backgroundColor: hex }} />{t(" Retirer ")}{t(hex)}
            </button>)}
          </div>
          <label>{t("Instructions graphiques")}<textarea rows={4} maxLength={1800} value={style.instructions}
            onChange={(event) => patch("instructions", event.target.value)} placeholder={t("Par exemple, bleu marine, titres contrastés et beaucoup d’espace.")} /></label>
          <label>{t("Poste ciblé ou offre d’emploi")}<textarea rows={3} maxLength={4000} value={style.target}
            onChange={(event) => patch("target", event.target.value)} /></label>
          <label className={styles.check}><input type="checkbox" checked={style.ats} onChange={(event) => patch("ats", event.target.checked)} />{t("Mode ATS · une colonne, sans photo ni décoration")}</label>
          <label className={styles.check}><input type="checkbox" disabled={style.ats} checked={!style.ats && style.photo}
            onChange={(event) => patch("photo", event.target.checked)} />{t(" Prévoir un emplacement pour ma photo")}</label>
        </div>
      </details>
      <label className={styles.check}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />{t("J’autorise Cappy à analyser mon parcours avec Groq.")}</label>
      <button type="button" className={styles.primary} disabled={busy || !consent} onClick={() => void run(async (signal) => {
        setPending(undefined); setEditUrl(undefined); await prepare(signal);
      })}>{t("Analyser mon parcours")}</button>
      {draft && <details open>
        <summary>{t("Relire le texte préparé")}</summary>
        <div className={styles.documentPreview}>
          <h3>{t(draft.copy.title)}</h3>
          {draft.copy.headline && <p>{t(draft.copy.headline)}</p>}
          {draft.copy.contact.length > 0 && <p>{t(draft.copy.contact.join(" · "))}</p>}
          {draft.copy.sections.map((section) => <div key={section.key} className={styles.stack}>
            <h4>{t(section.title)}</h4>
            {section.entries.map((entry) => <div key={entry.heading + entry.detail}>
              <strong>{t(entry.heading)}</strong>{entry.detail && <p>{t(entry.detail)}</p>}
              {entry.lines.length > 0 && <ul>{entry.lines.map((line, index) => <li key={index}>{t(line)}</li>)}</ul>}
            </div>)}
          </div>)}
          {draft.copy.missing.length > 0 && <p>{t("À compléter si disponible · ")}{t(draft.copy.missing.join(", "))}</p>}
        </div>
        <button type="button" className={styles.primary} disabled={busy || Boolean(pending)}
          onClick={() => void run((signal) => generate(draft, "create", signal))}>{t("Créer la maquette éditable dans Canva")}</button>
      </details>}
      {pending && !busy && <button type="button" onClick={() => void run((signal) => generate(pending.draft, pending.stage, signal))}>
        {t(pending.stage === "export" ? "Reprendre l’export PDF" : "Reprendre la création")}
      </button>}
      {stage && <p role="status">{t(stage)}</p>}
      {(ready || editUrl || (draft && message)) && <form className={styles.stack} onSubmit={(event) => {
        event.preventDefault();
        void run(async (signal) => {
          setPending(undefined); setEditUrl(undefined);
          const next = await prepare(signal, revision.trim());
          setRevision("");
          await generate(next, "create", signal);
        });
      }}>
        <label>{t("Demander une modification à Cappy")}<textarea value={revision} maxLength={1000}
          placeholder={t("Fais tenir le CV sur une seule page et mets en avant mes expériences internationales.")}
          onChange={(event) => setRevision(event.target.value)} /></label>
        <button disabled={busy || !consent || !revision.trim()}>{t("Régénérer et exporter avec Canva")}</button>
      </form>}
      {ready && <div className={styles.stack}>
        <iframe className={styles.resumePreview} title={t("Prévisualisation du CV exporté par Canva")} src={ready.url} />
        <button className={styles.primary} type="button" onClick={() => downloadBlob(ready.blob, ready.filename)}><Download size={16} />{t(" Télécharger mon CV")}</button>
        {ready.linked ? ready.draft.applicationId &&
          <a className={styles.action} href={dossierHref(ready.draft.applicationId, "#dossier")}>{t("Retrouver ce CV dans le dossier")}</a> :
          <button type="button" disabled={busy} onClick={() => void run(() => attach(ready))}>{t("Réessayer d’enregistrer le CV")}</button>}
      </div>}
      {(editUrl ?? ready?.editUrl) && <a className={styles.action} href={editUrl ?? ready?.editUrl} target="_blank" rel="noreferrer">
        <ExternalLink size={16} />{t(" Modifier dans Canva")}</a>}
    </>}
    {message && <p role="alert">{t(message)}</p>}
  </section>;
}
