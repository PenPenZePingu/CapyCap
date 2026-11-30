"use client";
import { useT } from "../../lib/i18n/client";


import { ArrowUpRight, FileText, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { careerApi } from "../../lib/career/client";
import type { CareerIntent } from "../../lib/career/assistant";
import { ongoingCareerStatuses, readCareerCriteria, type CareerCriteria, type CareerResults, type Opportunity } from "../../lib/career/contract";
import { describeDeadline, dueGroup, extractDeadline, normalizeText } from "../../lib/career/dates";
import { shortenLetter } from "../../lib/career/document";
import { includesTerm, matchOpportunity } from "../../lib/career/matching";
import { answerPlanningChat } from "../../lib/planning/chat-client";
import { answerWatchChat, watchCommand, type WatchChatState } from "../../lib/career/watch-client";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { favoriteKey, patchTask, saveDocument, saveOpportunity, saveTask, setFavorite,
  workspaceErrorEvent, type DocumentKind } from "../../lib/personal/workspace";
import { CapyMascot } from "../capy-mascot";
import { PaintedAvatar } from "../botanical-artwork";
import { Applications, type ApplicationView } from "./applications";
import { Documents } from "./documents";
import { CareerWatchResults, CareerWatchSearch, useCareerWatch } from "./career-watch";
import { SearchModeSwitch, type SearchMode } from "../search-mode-switch";
import { explanation, OpportunityCard } from "./opportunity-card";
import { OpportunityMap } from "./opportunity-map";
import { FilterFields, SearchFields } from "./search-fields";
import styles from "./career.module.css";

const tabs = { explorer: "Explorer les offres", dossiers: "Mes favoris et candidatures",
  documents: "Mon profil et mes documents" } as const;
type Tab = keyof typeof tabs;
const sorts = { relevance: "Pertinence", date: "Publication", salary: "Rémunération", due: "Deadline la plus proche", duration: "Durée" };
type Sort = keyof typeof sorts;
const perPage = 6;

function salary(offer: Opportunity) {
  const salary = offer.salary;
  // Avoid comparing incompatible currencies or hourly rates.
  if (!salary || salary.currency !== "EUR" || salary.period === "hour") return -1;
  return salary.min / (salary.period === "year" ? 12 : 1);
}

export function CareerWorkspace({ initial = "explorer" }: { initial?: Tab }) {
  const t = useT();
  const workspace = useWorkspace();
  const params = useSearchParams();
  const linkedApp = params.get("dossier") || "";
  const requested = params.get("onglet");
  const locationKey = params.toString();
  const [tabChoice, setTabChoice] = useState<{ tab: Tab; location: string } | null>(null);
  const tab = tabChoice?.location === locationKey ? tabChoice.tab : null;
  const setTab = (tab: Tab) => setTabChoice({ tab, location: locationKey });
  const active = tab ?? (requested === "documents" ? "documents" : requested === "veille" ? "explorer" : linkedApp ? "dossiers" : initial);
  const linkedMode = requested === "veille" ? "watch" : "manual";
  const [searchChoice, setSearchChoice] = useState<{ mode: SearchMode; location: string }>();
  const [resultChoice, setResultChoice] = useState<{ mode: SearchMode; location: string }>();
  const searchMode = searchChoice?.location === locationKey ? searchChoice.mode : linkedMode;
  const resultMode = resultChoice?.location === locationKey ? resultChoice.mode : linkedMode;
  const setSearchMode = (mode: SearchMode) => setSearchChoice({ mode, location: locationKey });
  const setResultMode = (mode: SearchMode) => setResultChoice({ mode, location: locationKey });
  const watch = useCareerWatch(active === "explorer");
  const [appId, setAppId] = useState<string | null>(null);
  const [applicationView, setApplicationView] = useState<ApplicationView>("all");
  const selectedId = appId ?? linkedApp;
  const selected = Object.hasOwn(workspace.applications, selectedId) ? workspace.applications[selectedId] : undefined;
  const [kind, setKind] = useState<DocumentKind>("cv");
  const [docChoice, setDocId] = useState<string>();
  const docId = docChoice ?? params.get("document") ?? "";
  const editor = Object.hasOwn(workspace.documents, docId) ? workspace.documents[docId] : undefined;
  const [profileText, setProfileText] = useState<string>();
  const watchChat = useRef<WatchChatState>({});
  const [awaitingWatch, setAwaitingWatch] = useState(false);
  const [criteria, setCriteria] = useState<CareerCriteria>({});
  const [searched, setSearched] = useState<CareerCriteria>();
  const [result, setResult] = useState<CareerResults>();
  const [filters, setFilters] = useState<CareerCriteria>({});
  const [deadlineOnly, setDeadlineOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("relevance");
  const [limit, setLimit] = useState(perPage);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [focused, setFocused] = useState<Opportunity>();
  const [question, setQuestion] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<{ label: string; run: () => boolean }>();
  const [turns, setTurns] = useState<{ question: string; text: string }[]>([]);

  useEffect(() => {
    const listener = () => setError("Le navigateur n’a pas pu enregistrer cette modification.");
    window.addEventListener(workspaceErrorEvent, listener);
    return () => window.removeEventListener(workspaceErrorEvent, listener);
  }, []);
  const linkedEditorId = editor?.id;
  useEffect(() => {
    if (((linkedApp && selected) || (requested === "documents" && linkedEditorId)) && !tab && window.location.hash) {
      const hash = window.location.hash.slice(1);
      try {
        const target = decodeURIComponent(hash);
        requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: "start" }));
      } catch { /* Leave malformed external anchors inactive. */ }
    }
  }, [linkedApp, selected, linkedEditorId, requested, tab]);

  const list = (result?.offers ?? []).flatMap((offer) => {
    if (deadlineOnly && !offer.deadline?.date) return [];
    if (matchOpportunity(offer, filters, {}, true).excluded) return [];
    return [{ offer, match: matchOpportunity(offer, { ...searched, ...filters }, workspace.profile) }];
  }).sort((a, b) => {
    if (sort === "date") return (b.offer.published ?? "").localeCompare(a.offer.published ?? "");
    if (sort === "duration") return (b.offer.duration ?? -1) - (a.offer.duration ?? -1);
    if (sort === "salary") return salary(b.offer) - salary(a.offer);
    if (sort === "due") return (a.offer.deadline?.date ?? "~").localeCompare(b.offer.deadline?.date ?? "~");
    return b.match.score - a.match.score;
  });
  const visible = list.slice(0, limit);

  async function run(operation: () => Promise<void>) {
    if (running.current) return;
    running.current = true; setBusy(true); setError(""); setMessage("");
    try { await operation(); }
    catch (error) { setError(error instanceof Error ? error.message : "La demande a échoué."); }
    finally { running.current = false; setBusy(false); }
  }

  async function search(next: CareerCriteria) {
    const validated = readCareerCriteria(next);
    if (!validated) throw new Error("Vérifie les critères saisis.");
    setResultMode("manual");
    const data = await careerApi<CareerResults>({ action: "search", criteria: validated });
    if (result) setFilters({});
    setResult(data); setSearched(validated); setDeadlineOnly(false); setLimit(perPage); setTab("explorer");
  }

  function openDocs(id: string) { setDocId(id); setTab("documents"); }
  function prepare(next: DocumentKind) { setKind(next); setDocId(""); setTab("documents"); }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const command = question.trim();
    if (!command || (!watchCommand(command) && !awaitingWatch && !consent)) return;
    await run(async () => {
      const planning = consent && !watchCommand(command) && await answerPlanningChat(command, { locale: t.locale });
      if (planning) {
        setQuestion("");
        setTurns((items) => [...items.slice(-7), { question: command, text: planning.text }]);
        return;
      }
      const watchReply = await answerWatchChat(command, watchChat.current, { kind: "career", career: criteria });
      setAwaitingWatch(Boolean(watchChat.current.pending));
      if (watchReply) {
        if (watchReply.startsWith("Veille stages et emplois activée")) {
          setTab("explorer");
          setSearchMode("watch");
          setResultMode("watch");
        }
        setQuestion("");
        setTurns((items) => [...items.slice(-7), { question: command, text: watchReply }]);
        return;
      }
      const current = readCareerCriteria(criteria);
      if (!current) throw new Error("Vérifie les critères du formulaire.");
      const intent = await careerApi<CareerIntent>({ action: "interpret", question: command, criteria: current });
      setPending(undefined);
      const position = intent.position;
      const pointed = position ? visible[position - 1]?.offer :
        (active === "dossiers" || active === "documents" ? selected?.offer : focused) ??
        selected?.offer ?? (visible.length === 1 ? visible[0].offer : undefined);
      const localApp = pointed ? workspace.applications[pointed.id] : position ? undefined : selected;
      let reply = "";
      switch (intent.action) {
        case "search": {
          const next = { ...current, ...intent.criteria };
          setCriteria(next);
          setSearchMode("manual");
          await search(next);
          reply = "Les résultats de la recherche sont dans Explorer les offres.";
          break;
        }
        case "filter":
          setFilters({ ...filters, ...intent.criteria }); setLimit(perPage); setTab("explorer"); setResultMode("manual");
          reply = result ? "J’ai appliqué les filtres aux résultats chargés." : "Filtres préparés. Lance une recherche pour charger des offres.";
          break;
        case "explain":
          reply = pointed ? explanation(matchOpportunity(pointed, { ...searched, ...filters }, workspace.profile)) : "Sélectionne une offre ou indique son numéro.";
          break;
        case "save":
          if (pointed) setPending({ label: "Enregistrer « " + pointed.title + " » et ouvrir son dossier", run: () => {
            if (!saveOpportunity(pointed)) return false;
            setAppId(pointed.id); setTab("dossiers"); return true;
          } });
          reply = pointed ? "Confirme l’enregistrement de cette offre." : "Sélectionne l’offre à sauvegarder.";
          break;
        case "requirements":
          if (localApp) {
            setAppId(localApp.id); setTab("dossiers");
            const missing = Object.values(workspace.tasks).filter((task) => task.applicationId === localApp.id && !task.done);
            reply = missing.length ? missing.map(({ title, origin }) => title + (origin === "source" ? " (exigé par l’annonce)" : "")).join("\n") : "La checklist est terminée.";
          } else reply = pointed?.requirements.map(({ title }) => title).join("\n") || "Sélectionne une offre ou un dossier.";
          break;
        case "addTask": {
          const title = intent.title;
          if (localApp && title) {
            const evidenced = extractDeadline(command.replace(/\b(?:avant le|au plus tard le)\b/gi, "date limite :"), localApp.offer.url)?.date;
            const date = (intent.date && command.includes(intent.date)) ? intent.date : evidenced;
            setPending({ label: "Ajouter « " + title + " »" + (date ? " pour le " + date : ""), run: () => saveTask(localApp.id,
              { title, description: "", priority: "Normale", due: date ? { date, origin: "manual" } : undefined }, false) });
            reply = date ? "Confirme cette tâche et sa date." : "Confirme la tâche. Tu peux préciser la date dans la checklist.";
          } else reply = "Ouvre un dossier et précise le titre de la tâche.";
          break;
        }
        case "starTask":
        case "completeTask": {
          const requested = intent.task ?? "";
          const choices = requested ? Object.values(workspace.tasks).filter((task) => (!localApp || task.applicationId === localApp.id) &&
            (includesTerm(task.title, requested) || normalizeText(task.title) === normalizeText(requested))) : [];
          const target = choices.length === 1 ? choices[0] : undefined;
          if (target) {
            setPending({ label: (intent.action === "starTask" ? "Mettre en favori « " : "Cocher « ") + target.title + " »",
              run: () => intent.action === "starTask" ? setFavorite("task", target.id, true) : patchTask(target.id, { done: true }) });
            reply = "Confirme la modification de cette tâche.";
          } else reply = "Précise le titre exact dans le dossier concerné.";
          break;
        }
        case "cv":
        case "letter":
          if (localApp) { setAppId(localApp.id); prepare(intent.action); reply = "L’éditeur est ouvert. Vérifie le profil avant de préparer le document."; }
          else reply = "Enregistre d’abord l’offre concernée.";
          break;
        case "revise": {
          const docs = Object.values(workspace.documents).filter((doc) => doc.kind === "letter" && (!localApp || doc.applicationId === localApp.id));
          const editor = docs.find((doc) => doc.id === docId) ?? (docs.length === 1 ? docs[0] : undefined);
          if (editor) {
            const draft = shortenLetter(editor.draft);
            if (!draft) {
              openDocs(editor.id);
              reply = "La lettre est déjà concise. Tu peux la relire dans l’éditeur.";
              break;
            }
            setPending({ label: "Créer une proposition plus concise pour « " + editor.draft.title + " »", run: () => {
              const id = "document:" + crypto.randomUUID(), now = new Date().toISOString();
              if (!saveDocument({ ...editor, id, draft, created: now, updated: now, versions: [] })) return false;
              openDocs(id); return true;
            } });
            reply = "Confirme la création d’une nouvelle proposition.";
          } else reply = "Ouvre la lettre à réviser dans Mes documents.";
          break;
        }
        case "deadlines": {
          const rows = [...Object.values(workspace.tasks).filter((task) => !task.done && task.due?.date).map((task) => ({ title: task.title, due: task.due })),
            ...Object.values(workspace.applications).filter((app) => app.interview?.date).map((app) => ({ title: "Entretien · " + app.offer.employer, due: app.interview }))];
          const thisWeek = rows.filter((row) => { const group = dueGroup(row.due); return group >= 1 && group <= 3; })
            .sort((a, b) => (a.due?.date ?? "").localeCompare(b.due?.date ?? ""));
          reply = thisWeek.map((row) => row.title + " · " + describeDeadline(row.due)).join("\n") || "Aucune échéance enregistrée cette semaine.";
          break;
        }
        case "applications": {
          const ongoing = intent.inProgress || includesTerm(command, "en cours");
          setApplicationView(ongoing ? "ongoing" : "all");
          setAppId("");
          setTab("dossiers");
          reply = Object.values(workspace.applications).filter((app) => !ongoing || ongoingCareerStatuses.has(app.status))
            .map((app) => app.offer.title + " · " + app.status).join("\n") || (ongoing ? "Aucune candidature en cours." : "Aucun dossier enregistré.");
          break;
        }
        case "profile":
          setProfileText(command); setTab("documents"); reply = "Relis ton texte dans Mon profil, puis confirme la demande d’analyse.";
          break;
        default: reply = "Indique l’offre, la tâche ou les critères sur lesquels tu veux travailler.";
      }
      setTurns((old) => [...old.slice(-8), { question: command, text: reply }]);
      setQuestion(""); setConsent(false);
    });
  }

  return <div className={styles.root}>
    <nav className={styles.tabs} aria-label={t("Emploi et stages")}>{(Object.entries(tabs) as [Tab, string][]).map(([id, label]) =>
      <button key={id} type="button" aria-pressed={active === id} onClick={() => { setTab(id); setProfileText(undefined); }}>{t(label)}</button>)}</nav>
    {error && <p role="alert" className={styles.alert}>{t(error)}</p>}
    {message && <p role="status">{t(message)}</p>}
    {active === "explorer" && <div className={styles.stack}>
      <section className={styles.panel} aria-labelledby="career-search-title">
        <div className={styles.header}><Search size={25} aria-hidden="true" /><h2 id="career-search-title">{t("Explorer les offres")}</h2></div>
        <SearchModeSwitch label={t("Mode de recherche")} value={searchMode} onChange={setSearchMode} />
        <div hidden={searchMode !== "manual"}>
          <SearchFields criteria={criteria} set={setCriteria} search={(value) => void run(() => search(value))} busy={busy} />
        </div>
        <div hidden={searchMode !== "watch"}>
          <CareerWatchSearch watch={watch} initialCriteria={criteria} showResults={() => setResultMode("watch")} />
        </div>
      </section>
      <section className={styles.panel} aria-labelledby="career-results-title" id="career-watch">
        <div className={styles.header} id="career-results">
          <h2 id="career-results-title">{t("Résultats")}</h2>
          <SearchModeSwitch label={t("Source des résultats")} value={resultMode} onChange={setResultMode} />
        </div>
        {resultMode === "watch" ? <CareerWatchResults watch={watch} select={setFocused} showStatus={searchMode !== "watch"} /> : result ? <>
        <div className={styles.header}><h3>{t("Offres vérifiées")}</h3><span className={styles.counter} role="status">{t(list.length)}{t(" offre")}{t(list.length === 1 ? "" : "s")}</span></div>
        {result.notice && <p>{t(result.notice)}</p>}
        <FilterFields criteria={filters} set={(next) => { setFilters(next); setLimit(perPage); }} deadline={deadlineOnly} setDeadline={setDeadlineOnly} />
        <div className={styles.row}><label>{t("Trier par")}<select value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
          {Object.entries(sorts).map(([value, label]) => <option value={value} key={value}>{t(label)}</option>)}</select></label>
          <button type="button" onClick={() => { setFilters({}); setDeadlineOnly(false); setLimit(perPage); }}>{t("Effacer les filtres")}</button>
          <button type="button" disabled={busy} onClick={() => void run(() => search(criteria))}>{t("Relancer la recherche Web")}</button></div>
        <OpportunityMap offers={list.map(({ offer }) => offer)} />
        {visible.length ? <div className={styles.gallery} aria-label={t("Galerie des offres")}>{visible.map(({ offer, match }, index) =>
          <OpportunityCard key={offer.id} offer={offer} match={match} index={index + 1} select={() => setFocused(offer)}
            favorite={!!workspace.favorites[favoriteKey("career", offer.id)]} toggle={() => {
              setFocused(offer);
              const done = workspace.favorites[favoriteKey("career", offer.id)] ? setFavorite("career", offer.id, false) : saveOpportunity(offer);
              if (done) setMessage("Favoris mis à jour.");
            }} />)}</div> : <div className={styles.empty}><CapyMascot role="professionnel" size="sm" /><div><h3>{t("Aucune offre vérifiée")}</h3>
              <p>{t("Élargis un critère ou consulte les pistes disponibles.")}</p></div></div>}
        {limit < list.length && <button type="button" onClick={() => setLimit(limit + perPage)}>{t("Voir plus d’offres")}</button>}
        {result.leads.length > 0 && <section className={styles.leads}><h3>{t("Pistes à consulter")}</h3><div className={styles.grid}>{result.leads.map((lead) =>
          <article className={styles.tile} key={lead.url}><span className={styles.tag}>{t(lead.source)}</span><h4>{t(lead.title)}</h4>
            <a href={lead.url} target="_blank" rel="noopener noreferrer" className={styles.action}>{t("Explorer ")}<ArrowUpRight size={16} /></a></article>)}</div></section>}
        </> : <p>{t("Lance une recherche manuelle pour afficher ses résultats ici.")}</p>}
      </section>
    </div>}
    {active === "dossiers" && <Applications selected={selected} select={(id) => { setAppId(id); setFocused(undefined); }} generate={prepare}
      openDocument={openDocs} view={applicationView} setView={setApplicationView} />}
    {active === "documents" && <Documents key={docId + selectedId + kind} selected={selected} editor={editor}
      kind={kind} selectApplication={(id) => { setAppId(id); setDocId(""); }} open={openDocs} profileText={profileText} />}
    <section className={styles.chat} aria-labelledby="career-chat-title">
      <div className={styles.header}><PaintedAvatar scene="emploi" /><h2 id="career-chat-title">{t("Parle carrière avec Cappy")}</h2></div>
      {focused && <p>{t("Offre sélectionnée · ")}{t(focused.title)}</p>}
      <div aria-live="polite" className={styles.transcript}>{turns.map((turn, index) => <article key={index}><p><strong>{t("Toi")}</strong> · {t(turn.question)}</p>
        <p className={styles.description}><strong>Cappy</strong> · {t(turn.text)}</p></article>)}</div>
      {pending && <div className={styles.confirm}><p>{t(pending.label)}</p><div className={styles.row}>
        <button className={styles.primary} type="button" onClick={() => { if (pending.run()) { setPending(undefined); setMessage("Modification enregistrée."); } }}>{t("Confirmer")}</button>
        <button type="button" onClick={() => setPending(undefined)}>{t("Annuler")}</button></div></div>}
      <form className={styles.stack} onSubmit={ask}>
        <label>{t("Ton message à Cappy")}<textarea maxLength={1200} value={question} onChange={(event) => setQuestion(event.target.value)}
          placeholder={t("Trouve-moi des stages en analyse de données à Paris.")} /></label>
        <label className={styles.check}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />{t("J’autorise l’envoi de ce message à Groq pour interpréter ma demande.")}</label>
        <button className={styles.primary} type="submit" disabled={(!consent && !awaitingWatch && !watchCommand(question)) || !question.trim() || busy}><FileText size={16} aria-hidden="true" />{t(" Envoyer à Cappy")}</button>
      </form>
    </section>
  </div>;
}
