"use client";

import { useT } from "../../lib/i18n/client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { answerPlanningChat } from "../../lib/planning/chat-client";
import { answerWatchChat, watchCommand, type WatchChatState } from "../../lib/career/watch-client";
import { localMobilityAssistant, sampleQuestions } from "../../lib/mobility/assistant";
import type { MobilityContext } from "../../lib/mobility/profile";
import { officialChecklistQuestion, officialContactsQuestion, sourceNames, type MobilityResearch } from "../../lib/mobility/research-contract";
import { CapyMascot } from "../capy-mascot";
import styles from "./mobility.module.css";

type Message = { id: number; role: "student"; text: string } |
  { id: number; role: "assistant"; text: string; research?: MobilityResearch };

const topicNames = { immigration: "Formalités de séjour", institution: "Dossier de l’établissement", other: "Autres démarches" } as const;

function Sources({ research }: { research: MobilityResearch }) {
  const t = useT();
  const pages = research.sources.length ? research.sources : research.suggested ?? [];
  return <div className={styles.researchReply}>
    {Object.entries(topicNames).map(([topic, heading]) => {
      const entries = research.items.filter((item) => item.topic === topic);
      return entries.length > 0 && <section key={topic}>
        <h3>{t(heading)}</h3>
        <ul>{entries.map(({ source, text }) => {
          const page = research.sources[source - 1];
          return <li key={text}>{t(text)} {page && <a href={page.url} target="_blank" rel="noopener noreferrer"
            aria-label={t("Source " + source + " · " + page.title)}>[{t(source)}]</a>}</li>;
        })}</ul>
      </section>;
    })}
    {Boolean(research.contacts?.length) && <section className={styles.contacts}>
      <h3>{t("Contacts officiels")}</h3>
      <ul>{research.contacts?.map(({ service, email, phone, address, source }) => {
        const page = research.sources[source - 1];
        return <li key={[source, service, email, phone].join(":")}>
          <strong>{t(service)}</strong>
          <div className={styles.contactLinks}>
            {email && <a href={"mailto:" + email}>{t(email)}</a>}
            {phone && (phone.startsWith("+") ?
              <a href={"tel:+" + phone.replace(/\D/g, "")}>{t(phone)}</a> : <span>{t("Tél. ")}{t(phone)}</span>)}
          </div>
          {address && <div>{t(address)}</div>}
          {page && <a href={page.url} target="_blank" rel="noopener noreferrer">{t("Page officielle · ")}{t(sourceNames[page.kind])}</a>}
        </li>;
      })}</ul>
    </section>}
    {research.notice && <p>{t(research.notice)}</p>}
    {pages.length > 0 && <details className={styles.sources}>
      <summary>{t(research.sources.length ? "Pages officielles consultées" : "Pages officielles à ouvrir")} ({t(pages.length)})</summary>
      {research.sources.length > 0 && <p>{t("Consultation du ")}{t(new Date(research.checkedAt).toLocaleDateString(t.formatLocale, { timeZone: "UTC", dateStyle: "medium" }))}.</p>}
      <ol>{pages.map(({ title, url, kind }) => <li key={url}>
        <a href={url} target="_blank" rel="noopener noreferrer">{t(title)}</a> <small>· {t(sourceNames[kind])} · {t(new URL(url).hostname)}</small>
      </li>)}</ol>
    </details>}
  </div>;
}

export function MobilityChat({ context }: { context: MobilityContext | null }) {
  const t = useT();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isReplying, setIsReplying] = useState(false);
  const [retryQuestion, setRetryQuestion] = useState<string | null>(null);
  const pending = useRef(false);
  const nextId = useRef(0);
  const watchChat = useRef<WatchChatState>({});
  const history = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = history.current;
    const last = log?.lastElementChild;
    if (!log || !last) return;
    const start = log.scrollTop + last.getBoundingClientRect().top - log.getBoundingClientRect().top;
    log.scrollTo({ top: messages.at(-1)?.role === "assistant" ? start : log.scrollHeight });
  }, [messages]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 300 || pending.current) return;
    pending.current = true;

    const userMessage: Message = { id: ++nextId.current, role: "student", text: trimmed };
    setMessages((current) => [...current, userMessage]);
    setQuestion("");
    setIsReplying(true);
    setRetryQuestion(null);

    let response = "";
    let research: MobilityResearch | undefined;
    try {
      const planning = !watchCommand(trimmed) && await answerPlanningChat(trimmed, { locale: t.locale });
      const actionReply = planning ? planning.text : await answerWatchChat(trimmed, watchChat.current);
      if (actionReply) response = actionReply;
      else if (!context) {
        response = "Pour vérifier les sources officielles de ton séjour, complète d’abord ton dossier de mobilité. " +
          await localMobilityAssistant.reply(trimmed, null, t.locale);
      } else {
        const request = await fetch("/api/mobility", {
          method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: trimmed, profile: context.profile }), signal: AbortSignal.timeout(42_000),
        });
        const result = await request.json().catch(() => null);
        if (!request.ok || !Array.isArray(result?.sources) || !Array.isArray(result?.items)) {
          throw new Error(typeof result?.error === "string" ? result.error : "La recherche officielle est indisponible. Tu peux réessayer.");
        }
        research = result as MobilityResearch;
      }
    } catch (error) {
      response = error instanceof Error ? error.message :
        "La réponse n’a pas pu être affichée. Vous pouvez renvoyer votre question.";
      setRetryQuestion(trimmed);
    } finally {
      pending.current = false;
      setIsReplying(false);
    }
    const reply: Message = { id: ++nextId.current, role: "assistant", text: response, research };
    setMessages((current) => [...current, reply]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <section id="mobilite-discussion" className={"module-card " + styles.panel} aria-labelledby="mobility-chat-title">
      <div className={styles.sectionHeading}>
        <span className={styles.chatAvatar}><CapyMascot role="voyageur" size="xs" /></span>
        <h2 id="mobility-chat-title">{t("Capy · Assistant mobilité")}</h2>
      </div>
      <p className={styles.description}>{t("Cappy cherche les démarches et contacts officiels, avec leurs sources. Pour une recherche, ta question et les informations utiles du dossier sont transmises à Tavily et Groq. Évite d’y inclure des identifiants ou des copies de documents.")}</p>

      <div className={styles.chatLog} role="log" aria-label={t("Conversation mobilité")} tabIndex={0} ref={history}>
        {messages.length === 0 && <p className={styles.emptyChat}>{t("Prêt pour le départ ? Pose-moi une question sur ta mobilité.")}</p>}
        {messages.map((message) => (
          <div className={styles.message} data-role={message.role} key={message.id}>
            <span className="sr-only">{t(message.role === "student" ? "Vous. " : "Assistant. ")}</span>
            {message.role === "assistant" && message.research ? <Sources research={message.research} /> : message.text}
          </div>
        ))}
      </div>
      {isReplying && <p className={styles.description} role="status">{t("Cappy consulte les sources officielles…")}</p>}

      {retryQuestion && (
        <button type="button" className="sticker-button mt-3" onClick={() => { void ask(retryQuestion); }}>{t("Réessayer")}</button>
      )}
      <div className={styles.chatSuggestions}>
        {context && <button type="button" onClick={() => { void ask(officialChecklistQuestion); }} disabled={isReplying}>{t("Vérifier les démarches et les pièces")}</button>}
        {context && <button type="button" onClick={() => { void ask(officialContactsQuestion); }} disabled={isReplying}>{t("Trouver les contacts officiels")}</button>}
        {sampleQuestions.map((sample) => (
          <button type="button" key={sample} onClick={() => { void ask(sample); }} disabled={isReplying}>
            {t(sample)}
          </button>
        ))}
      </div>
      <form className={styles.chatForm} onSubmit={submit}>
        <label htmlFor="mobility-question" className="sr-only">{t("Votre question sur la mobilité")}</label>
        <input id="mobility-question" name="question" value={question} onChange={(event) => setQuestion(event.target.value)}
          maxLength={300} placeholder={t("Votre question…")} required />
        <button className={styles.primaryButton} type="submit" disabled={isReplying || !question.trim()}>{t("Envoyer")}</button>
      </form>
    </section>
  );
}
