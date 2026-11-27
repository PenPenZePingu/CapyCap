"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { isRecord, maxQuestionLength, maxReplyLength, readCitations, readQuestion, recentExchanges, type Citation, type ReplySource } from "../lib/cappy-chat/contract";
import { getChatSnapshot, getServerChatSnapshot, readTurns, rememberTurn, subscribeToChat } from "../lib/cappy-chat/history";
import { readNdjson } from "../lib/cappy-chat/ndjson";
import { isChecklistProgressQuestion, summarizeProject } from "../lib/cappy-chat/project";
import { getPlanSnapshot, readPlan } from "../lib/mobility/storage";
import { sections } from "../lib/sections";
import { AnimatedLink as Link } from "./animated-link";
import { ChapterScenery, PaintedAvatar } from "./botanical-artwork";

const suggestions = [
  "Trouver un logement", "Chercher un stage", "Découvrir les aides", "Où en suis-je de ma checklist ?",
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

function SectionPointers({ question, source }: { question: string; source: ReplySource }) {
  if (source === "project") return <Link href="/rubriques/mobilite#mobility-checklist-title">Ouvrir ma checklist</Link>;

  const questionWords = searchWords(question);
  const matches = sections.filter((section) => {
    const sectionWords = searchWords(section.title + " " + section.keywords);
    return questionWords.some((word) => sectionWords.includes(word));
  });

  if (matches.length === 0) return null;
  return (
    <ul aria-label="Rubriques liées">
      {matches.map(({ slug, title }) => (
        <li key={slug}><Link href={"/rubriques/" + slug}>{title}</Link></li>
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
  return (
    <div className="assistant-turn">
      <PaintedAvatar />
      <div className="assistant-message" aria-live={streaming ? "off" : undefined} data-source={source}>
        <strong className="conversation-source">
          {source === "project" ? "Données du projet" : "Proposition IA · à vérifier"}
        </strong>
        <p className="conversation-reply">{text}</p>
        {citations && (
          <div className="conversation-citations">
            <strong>Résultats de recherche Web</strong>
            {citations.length > 0 ? (
              <ol>
                {citations.map(({ title, url }, index) => (
                  <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{index + 1}. {title}</a></li>
                ))}
              </ol>
            ) : <p>Aucune source exploitable pour cette recherche.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function AssistantSearch() {
  const [query, setQuery] = useState("");
  const [web, setWeb] = useState(false);
  const [pending, setPending] = useState<PendingReply | null>(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const snapshot = useSyncExternalStore(subscribeToChat, getChatSnapshot, getServerChatSnapshot);
  const turns = useMemo(() => readTurns(snapshot), [snapshot]);
  const opened = useSyncExternalStore(subscribeToHash, () => window.location.hash === "#assistant", () => false);
  const feed = useRef<HTMLDivElement>(null);
  const inflight = useRef<AbortController | null>(null);
  const followLatest = useRef(true);
  const busy = pending !== null && !pending.error;

  useEffect(() => () => {
    const request = inflight.current;
    inflight.current = null;
    request?.abort();
  }, []);

  useEffect(() => {
    const log = feed.current;
    if (log && followLatest.current) log.scrollTop = log.scrollHeight;
  }, [turns, pending]);

  async function ask(text: string, search = web) {
    const question = readQuestion(text);
    if (!question || inflight.current) return;

    const request = new AbortController();
    inflight.current = request;
    followLatest.current = true;

    let source: ReplySource = isChecklistProgressQuestion(question) ? "project" : "model";
    let reply = "";
    let citations: Citation[] | undefined;
    setPending({ question, reply, source, web: search, citations });
    setQuery("");

    try {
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
    : opened && !pending && turns.length === 0 ? "welcome" : "idle";

  return (
    <section id="assistant" className="conversation painted-chapter painted-chat" aria-labelledby="assistant-title">
      <ChapterScenery scene="candidatures" />
      <div className="conversation-heading">
        <span className="conversation-avatar" data-mood={mood}><PaintedAvatar /></span>
        <div>
          <h2 id="assistant-title">Discuter avec Capy</h2>
          <p>IA avec GroqCloud. Confirme les informations administratives auprès de l’organisme compétent.</p>
        </div>
      </div>
      <div className="conversation-feed" role="log" aria-label="Conversation avec Capy" tabIndex={0} ref={feed}
        onScroll={({ currentTarget }) => {
          followLatest.current = currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 45;
        }}>
        <div className="assistant-turn"><PaintedAvatar />
          <p className="assistant-message">Salut, moi c’est Cappy ! Dis-moi ce que tu prépares ou demande-moi où en est ta checklist.</p>
        </div>
        {turns.map(({ id, question, reply, source, citations }) => (
          <div className="contents" key={id}>
            <p className="student-message"><span className="sr-only">Toi. </span>{question}</p>
            <Reply text={reply} source={source} citations={citations} />
            <div className="conversation-pointers"><SectionPointers question={question} source={source} /></div>
          </div>
        ))}
        {pending && (
          <div className="contents">
            <p className="student-message"><span className="sr-only">Toi. </span>{pending.question}</p>
            {pending.reply && <Reply text={pending.reply} source={pending.source} citations={pending.citations} streaming />}
            {pending.error && (
              <div className="assistant-message conversation-error" role="alert">
                <p>{pending.error}{pending.reply ? " La réponse affichée est partielle." : ""}</p>
                <button type="button" className="sticker-button" onClick={() => { void ask(pending.question, pending.web); }}>Réessayer</button>
                <SectionPointers question={pending.question} source={pending.source} />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="conversation-controls">
        {busy && (
          <div className="conversation-state">
            <p role="status">{pending.source === "project" ? "Lecture du projet…" : pending.reply ? "Cappy écrit…" : pending.web ? "Cappy prépare la réponse avec recherche Web…" : "Cappy prépare sa réponse…"}</p>
            <button type="button" className="sticker-button" onClick={() => inflight.current?.abort()}>Arrêter</button>
          </div>
        )}
        {storageWarning && <p role="status">Le stockage du navigateur est indisponible. L’historique reste accessible jusqu’au rechargement.</p>}
        <div className="prompt-stickers" role="group" aria-label="Suggestions de questions">
          {suggestions.map((suggestion) => (
            <button key={suggestion} type="button" disabled={busy} onClick={() => { void ask(suggestion); }}>{suggestion}</button>
          ))}
        </div>
        <label className="conversation-web">
          <input type="checkbox" checked={web} disabled={busy} onChange={(event) => setWeb(event.target.checked)} />
          <span>Rechercher sur le Web <small>Seule la question est envoyée à Tavily.</small></span>
        </label>
        <form onSubmit={submit} className="conversation-form" aria-label="Envoyer une question à Cappy">
          <label className="sr-only" htmlFor="assistant-query">Ta question pour Cappy</label>
          <input id="assistant-query" type="search" value={query}
            onChange={(event) => setQuery(event.target.value)} placeholder="Ex. trouver un stage à Lyon"
            autoComplete="off" maxLength={maxQuestionLength} required />
          <button type="submit" className="sticker-button sticker-button-ink" disabled={busy || !query.trim()}>Envoyer</button>
        </form>
      </div>
    </section>
  );
}
