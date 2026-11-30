"use client";
import { useT } from "../lib/i18n/client";


import { Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { isRecord, maxQuestionLength, maxReplyLength, readCitations, readQuestion, recentExchanges, type Citation, type ReplySource } from "../lib/cappy-chat/contract";
import { getChatSnapshot, getServerChatSnapshot, readTurns, rememberTurn, subscribeToChat } from "../lib/cappy-chat/history";
import { readNdjson } from "../lib/cappy-chat/ndjson";
import { isChecklistProgressQuestion, summarizeProject } from "../lib/cappy-chat/project";
import { answerWatchChat, watchCommand, watchKind, type WatchChatState } from "../lib/career/watch-client";
import { eventsWatchHref, type EventCriteria } from "../lib/events/contract";
import { EventRequestError, eventCriteriaFromChat, eventResultsHref, eventSearchQuestion, eventSearchReply, searchEventList } from "../lib/events/client";
import { answerPlanningChat } from "../lib/planning/chat-client";
import { housingWatchHref, watchHref } from "../lib/career/watch-contract";
import { getPlanSnapshot, readPlan } from "../lib/mobility/storage";
import { sections } from "../lib/sections";
import { AnimatedLink as Link } from "./animated-link";
import { ChapterScenery, PaintedAvatar } from "./botanical-artwork";
import { ChatReplyText } from "./chat-reply-text";
import { CappySummary, useHomeCappyPanel } from "./home-cappy";
import { useChatSounds } from "./use-chat-sounds";

const suggestions = [
  "Trouver un logement", "Chercher un stage", "Découvrir les aides", "Trouver des événements", "Où en suis-je de ma checklist ?",
];

type PendingReply = {
  question: string;
  reply: string;
  source: ReplySource;
  web: boolean;
  citations?: Citation[];
  error?: string;
};

function searchWords(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 || word === "cv" || word === "ia")
    .map((word) => word.length > 3 ? word.replace(/[sx]$/, "") : word);
}

function SectionPointers({ question, source, reply = "" }: { question: string; source: ReplySource; reply?: string }) {
  const t = useT();
  if (/^(?:\d+ créneau(?:x)? ajouté(?:s)? au planning|Ces créneaux figurent déjà dans ton planning|\d+ appointments? added to your calendar|These appointments are already in your calendar)/.test(reply)) return <Link href="/#planning">{t("Voir mon planning")}</Link>;
  if (reply.startsWith("Recherche d’événements") || reply.startsWith("Event search")) return <Link href={eventResultsHref}>{t("Voir les événements")}</Link>;
  if (/^Veille événements (?:activée|désactivée)/.test(reply)) return <Link href={eventsWatchHref}>{t("Voir la veille événements")}</Link>;
  if (/^Veille (?:logement|stages et emplois) (?:activée|désactivée)/.test(reply)) {
    return reply.startsWith("Veille logement") ? <Link href={housingWatchHref}>{t("Voir la veille logement")}</Link> :
      <Link href={watchHref}>{t("Voir la veille stages et emplois")}</Link>;
  }
  if (watchCommand(question)) {
    const kind = watchKind(question);
    if (kind) return <Link href={kind === "housing" ? housingWatchHref : kind === "events" ? eventsWatchHref : watchHref}>{t("Voir la veille")}</Link>;
    return null;
  }
  if (source === "project") return <Link href="/rubriques/mobilite#mobility-checklist-title">{t("Ouvrir ma checklist")}</Link>;

  const questionWords = searchWords(question);
  const matches = sections.filter((section) => {
    const sectionWords = searchWords(section.title + " " + section.keywords + (t.locale === "en" ? " " + t(section.title) + " " + t(section.keywords) : ""));
    return questionWords.some((word) => sectionWords.includes(word));
  });

  if (matches.length === 0) return null;
  return (
    <ul aria-label={t("Rubriques liées")}>
      {matches.map(({ slug, title }) => (
        <li key={slug}><Link href={"/rubriques/" + slug}>{t(title)}</Link></li>
      ))}
    </ul>
  );
}

function subscribeToHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

async function serverError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  return isRecord(body) && typeof body.message === "string"
    ? body.message : "Le chat n’a pas pu répondre. Réessaie dans un instant.";
}

function Reply({ text, source, citations, streaming = false }: {
  text: string;
  source: ReplySource;
  citations?: Citation[];
  streaming?: boolean;
}) {
  const t = useT();
  return (
    <div className="assistant-turn">
      <PaintedAvatar />
      <div className="assistant-message" data-bubble="cloud" aria-live={streaming ? "off" : undefined} data-source={source}>
        <strong className="conversation-source">
          {t(source === "project" ? "Données du projet" : "Proposition IA · à vérifier")}
        </strong>
        <ChatReplyText text={t(text)} />
        {citations && (
          <div className="conversation-citations">
            <strong>{t("Résultats de recherche Web")}</strong>
            {citations.length > 0 ? (
              <ol>
                {citations.map(({ title, url }) => (
                  <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{t(title)}</a></li>
                ))}
              </ol>
            ) : <p>{t("Aucune source exploitable pour cette recherche.")}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function AssistantSearch() {
  const t = useT();
  const panel = useHomeCappyPanel();
  const sounds = useChatSounds();
  const [query, setQuery] = useState("");
  const [web, setWeb] = useState(false);
  const [pending, setPending] = useState<PendingReply | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const snapshot = useSyncExternalStore(subscribeToChat, getChatSnapshot, getServerChatSnapshot);
  const turns = useMemo(() => readTurns(snapshot), [snapshot]);
  const opened = useSyncExternalStore(subscribeToHash, () => window.location.hash === "#assistant", () => false);
  const dialog = useRef<HTMLDialogElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const inflight = useRef<AbortController | null>(null);
  const watchChat = useRef<WatchChatState>({});
  const eventCriteria = useRef<EventCriteria | undefined>(undefined);
  const pendingEventQuestion = useRef("");
  const followLatest = useRef(true);
  const lastFeedTop = useRef(0);
  const busy = pending !== null && !pending.error;

  useEffect(() => () => {
    const request = inflight.current;
    inflight.current = null;
    request?.abort();
  }, []);

  useEffect(() => {
    const drawer = dialog.current;
    if (!drawer || !panel.open) return;
    drawer.showModal();
    composer.current?.focus({ preventScroll: true });
    return () => drawer.close();
  }, [panel.open]);

  useEffect(() => {
    const log = feed.current;
    if (log) log.scrollTop = followLatest.current ? log.scrollHeight : lastFeedTop.current;
  }, [turns, pending, panel.open]);

  async function ask(text: string, search = web) {
    const question = readQuestion(text);
    if (!question || inflight.current) return;

    const request = new AbortController();
    inflight.current = request;
    followLatest.current = true;

    let source: ReplySource = isChecklistProgressQuestion(question) ? "project" : "model";
    let reply = "";
    let citations: Citation[] | undefined;
    let replyAppeared = false;
    setPending({ question, reply, source, web: search, citations });
    setQuery("");
    sounds.play("sent");

    try {
      const planning = !watchCommand(question) && await answerPlanningChat(question, { signal: request.signal, locale: t.locale });
      if (planning) {
        setStorageWarning(!rememberTurn({ id: crypto.randomUUID(), question, reply: planning.text, source: "model" }));
        setPending(null);
        sounds.play("reply");
        return;
      }
      const watchReply = await answerWatchChat(question, watchChat.current, { signal: request.signal });
      if (watchReply) {
        setStorageWarning(!rememberTurn({ id: crypto.randomUUID(), question, reply: watchReply, source: "project" }));
        setPending(null);
        sounds.play("reply");
        return;
      }
      if (eventSearchQuestion(question) || pendingEventQuestion.current) {
        const prompted = [pendingEventQuestion.current, question].filter(Boolean).join(". ").slice(-1500);
        let reply: string;
        try {
          if (/^(?:annule|laisse tomber|non merci)[.!\s]*$/i.test(question.trim())) {
            pendingEventQuestion.current = "";
            reply = t("D’accord, j’arrête cette recherche d’événements.");
          } else {
            pendingEventQuestion.current = "";
            eventCriteria.current = await eventCriteriaFromChat(prompted, eventCriteria.current, request.signal);
            reply = eventSearchReply(await searchEventList(eventCriteria.current, request.signal), t.locale);
          }
        } catch (error) {
          if (!request.signal.aborted && error instanceof EventRequestError && error.status === 400) {
            pendingEventQuestion.current = prompted;
            reply = error.message;
          } else throw error;
        }
        setStorageWarning(!rememberTurn({ id: crypto.randomUUID(), question, reply, source: "model" }));
        setPending(null);
        sounds.play("reply");
        return;
      }
      const project = summarizeProject(readPlan(getPlanSnapshot()));
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history: recentExchanges(readTurns(getChatSnapshot())), project, web: search }),
        signal: request.signal,
      });
      if (!response.ok) throw new Error(await serverError(response));
      if (!response.body) throw new Error("Le serveur a renvoyé une réponse vide.");

      source = response.headers.get("x-cappy-source") === "project" ? "project" : "model";
      let complete = false;

      for await (const event of readNdjson(response.body)) {
        if (inflight.current !== request) return;
        if (!isRecord(event)) throw new Error("La réponse reçue est invalide.");
        if (event.type === "error" && typeof event.message === "string") throw new Error(event.message);
        if (event.type === "sources") {
          citations = readCitations(event.sources);
          if (!citations) throw new Error("La liste des sources reçue est invalide.");
          setPending({ question, reply, source, web: search, citations });
          continue;
        }
        if (event.type === "done") {
          if (event.limited === true) {
            const notice = "\n\nRéponse limitée. Tu peux demander la suite.";
            reply = reply.slice(0, maxReplyLength - notice.length) + notice;
          }
          complete = true;
          break;
        }
        if (event.type !== "delta" || typeof event.text !== "string") throw new Error("La réponse reçue est invalide.");
        reply += event.text;
        if (reply.length > maxReplyLength) throw new Error("La réponse reçue est trop longue.");
        setPending({ question, reply, source, web: search, citations });
        if (!replyAppeared && reply.trim()) {
          replyAppeared = true;
          sounds.play("reply");
        }
      }

      if (inflight.current !== request) return;
      if (!complete || !reply.trim()) throw new Error("La réponse est incomplète. Tu peux réessayer.");

      setStorageWarning(!rememberTurn({ id: crypto.randomUUID(), question, reply, source, citations }));
      setPending(null);
    } catch (error) {
      if (inflight.current !== request) return;
      const message = request.signal.aborted ? "Réponse interrompue."
        : error instanceof TypeError ? "Le serveur CapyCap est inaccessible. Vérifie ta connexion, puis réessaie."
        : error instanceof Error ? error.message : "Une erreur est survenue. Tu peux réessayer.";
      setPending({ question, reply, source, web: search, citations, error: message });
    } finally {
      if (inflight.current === request) inflight.current = null;
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(query);
  }

  const mood = busy && pending.source === "model" ? "thinking"
    : (opened || panel.open) && !pending && turns.length === 0 ? "welcome" : "idle";
  const SoundIcon = sounds.enabled ? Volume2 : VolumeX;

  const conversation = (
    <>
      <div className="conversation-heading">
        <div className="conversation-heading-row">
          <span className="conversation-avatar" data-mood={mood}><PaintedAvatar /></span>
          <h2 id="assistant-title">{t("Discuter avec Cappy")}</h2>
          <div className="conversation-actions">
            <button type="button" aria-label={t("Sons du chat")} aria-pressed={sounds.enabled}
              onClick={() => sounds.setEnabled(!sounds.enabled)}>
              <SoundIcon size={18} aria-hidden="true" />
            </button>
            {panel.open && <button type="button" aria-label={t("Fermer la conversation")} onClick={() => panel.close()}>
              <X size={21} aria-hidden="true" />
            </button>}
          </div>
        </div>
        <p>{t("IA avec GroqCloud. Confirme les informations administratives auprès de l’organisme compétent.")}</p>
        {panel.open && <details className="conversation-summary">
          <summary>{t("Mon point avec Cappy")}</summary>
          <CappySummary />
        </details>}
      </div>
      <div className="conversation-feed" role="log" aria-label={t("Conversation avec Cappy")} tabIndex={0} ref={feed}
        onScroll={({ currentTarget }) => {
          lastFeedTop.current = currentTarget.scrollTop;
          followLatest.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 45;
        }}>
        <div className="assistant-turn"><PaintedAvatar />
          <p className="assistant-message" data-bubble="cloud">{t("Salut, moi c’est Cappy ! Dis-moi ce que tu prépares ou demande-moi où en est ta checklist.")}</p>
        </div>
        {turns.map(({ id, question, reply, source, citations }) => (
          <div className="contents" key={id}>
            <p className="student-message"><span className="sr-only">{t("Toi. ")}</span>{t(question)}</p>
            <Reply text={t(reply)} source={source} citations={citations} />
            <div className="conversation-pointers"><SectionPointers question={question} source={source} reply={reply} /></div>
          </div>
        ))}
        {pending && (
          <div className="contents">
            <p className="student-message"><span className="sr-only">{t("Toi. ")}</span>{t(pending.question)}</p>
            {pending.reply && <Reply text={t(pending.reply)} source={pending.source} citations={pending.citations} streaming />}
            {pending.error && (
              <div className="assistant-message conversation-error" role="alert">
                <p>{t(pending.error)}{t(pending.reply ? " La réponse affichée est partielle." : "")}</p>
                <button type="button" className="sticker-button" onClick={() => { void ask(pending.question, pending.web); }}>{t("Réessayer")}</button>
                <SectionPointers question={pending.question} source={pending.source} />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="conversation-controls">
        {busy && (
          <div className="conversation-state">
            <p role="status">{t(pending.source === "project" ? "Lecture du projet…" : pending.reply ? "Cappy écrit…" : pending.web ? "Cappy prépare la réponse avec recherche Web…" : "Cappy prépare sa réponse…")}</p>
            <button type="button" className="sticker-button" onClick={() => inflight.current?.abort()}>{t("Arrêter")}</button>
          </div>
        )}
        {storageWarning && <p role="status">{t("Le stockage du navigateur est indisponible. L’historique reste accessible jusqu’au rechargement.")}</p>}
        <div className="prompt-stickers" role="group" aria-label={t("Suggestions de questions")}>
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" disabled={busy} onClick={() => { void ask(suggestion); }}>{t(suggestion)}</button>
          ))}
        </div>
        <label className="conversation-web">
          <input type="checkbox" checked={web} disabled={busy} onChange={(event) => setWeb(event.target.checked)} />
          <span>{t("Rechercher sur le Web ")}<small>{t("Seule la question est envoyée à Tavily.")}</small></span>
        </label>
        <form onSubmit={submit} className="conversation-form" aria-label={t("Envoyer une question à Cappy")}>
          <label className="sr-only" htmlFor="assistant-query">{t("Ta question pour Cappy")}</label>
          <input ref={composer} id="assistant-query" type="search" value={query}
            onChange={(event) => setQuery(event.target.value)} placeholder={t("Ex. trouver un stage à Lyon")}
            autoComplete="off" maxLength={maxQuestionLength} required />
          <button type="submit" className="sticker-button sticker-button-ink" disabled={busy || !query.trim()}>{t("Envoyer")}</button>
        </form>
      </div>
    </>
  );

  if (panel.open) {
    return <dialog ref={dialog} id="cappy-inline-chat" className="painted-chat cappy-inline-chat" aria-labelledby="assistant-title"
      onCancel={(event) => { event.preventDefault(); panel.close(); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        panel.close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) panel.close();
        } else if (event.target instanceof Element && event.target.closest("a[href^='/']:not([target]), a[href^='#']:not([target])")
          && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          panel.close(false);
        }
      }}>
      {t(conversation)}
    </dialog>;
  }

  return (
    <section id="assistant" className="conversation painted-chapter painted-chat" aria-labelledby="assistant-title">
      <ChapterScenery scene="candidatures" />
      {t(conversation)}
    </section>
  );
}
