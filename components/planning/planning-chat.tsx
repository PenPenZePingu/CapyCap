"use client";

import { useT } from "../../lib/i18n/client";
import { Sparkles } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { answerPlanningChat, type PlanningReply } from "../../lib/planning/chat-client";
import { ChatReplyText } from "../chat-reply-text";
import styles from "./planning.module.css";

export function PlanningChat({ showDate }: { showDate: (date: string) => void }) {
  const t = useT();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<{ question: string; reply: PlanningReply }[]>([]);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || running.current) return;
    running.current = true;
    setBusy(true);
    setQuestion("");
    let reply: PlanningReply | undefined;
    try { reply = await answerPlanningChat(text, { direct: true, locale: t.locale }); }
    catch (error) { reply = { text: t(error instanceof Error ? error.message : "Cappy n’a pas pu répondre.") }; }
    finally {
      running.current = false;
      setBusy(false);
    }
    if (reply) {
      if (reply.date) showDate(reply.date);
      setTurns((current) => [...current.slice(-5), { question: text, reply }]);
    }
  }

  return <section className={styles.chat} aria-labelledby="planning-chat-title">
    <h3 id="planning-chat-title"><Sparkles size={20} aria-hidden="true" /> {t("Parle de ton planning avec Cappy")}</h3>
    <div role="log" aria-label={t("Conversation du planning")} className={styles.chatLog}>
      {turns.map(({ question, reply }, index) => <article key={index}>
        <p><strong>{t("Toi")}</strong> · {question}</p>
        <ChatReplyText text={reply.text} />
      </article>)}
    </div>
    <form onSubmit={submit}>
      <label>{t("Ton message pour le planning")}<textarea rows={2} required value={question} maxLength={2000}
        placeholder={t("Ex. Boxe mardi 10–12h, resto 19–23h")} onChange={(event) => setQuestion(event.target.value)} /></label>
      <button type="submit" className={styles.weekButton} disabled={busy || !question.trim()}>{t("Envoyer à Cappy")}</button>
    </form>
    {busy && <p role="status">{t("Cappy prépare tes créneaux…")}</p>}
  </section>;
}
