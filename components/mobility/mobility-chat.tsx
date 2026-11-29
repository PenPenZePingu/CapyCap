import { useEffect, useRef, useState, type FormEvent } from "react";
import { stopWatchFromChat, watchCommand } from "../../lib/career/watch-client";
import { localMobilityAssistant, sampleQuestions } from "../../lib/mobility/assistant";
import type { MobilityContext } from "../../lib/mobility/profile";
import { CapyMascot } from "../capy-mascot";
import styles from "./mobility.module.css";

type Message = { id: number; role: "student" | "assistant"; text: string };

export function MobilityChat({ context }: { context: MobilityContext | null }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isReplying, setIsReplying] = useState(false);
  const [retryQuestion, setRetryQuestion] = useState<string | null>(null);
  const nextId = useRef(0);
  const history = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = history.current;
    log?.scrollTo({ top: log.scrollHeight });
  }, [messages]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || isReplying) return;

    const userMessage: Message = { id: ++nextId.current, role: "student", text: trimmed };
    setMessages((current) => [...current, userMessage]);
    setQuestion("");
    setIsReplying(true);
    setRetryQuestion(null);

    let response: string;
    try {
      const watch = watchCommand(trimmed);
      response = watch === "stop" ? await stopWatchFromChat() :
        watch === "setup" ? "Choisis tes critères ou ton profil dans l’onglet Veille Cappy, dans Stages et emplois." :
        await localMobilityAssistant.reply(trimmed, context);
    } catch (error) {
      response = watchCommand(trimmed) === "stop" && error instanceof Error ? error.message :
        "La réponse n’a pas pu être affichée. Vous pouvez renvoyer votre question.";
      setRetryQuestion(trimmed);
    } finally {
      setIsReplying(false);
    }
    const reply: Message = { id: ++nextId.current, role: "assistant", text: response };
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
        <h2 id="mobility-chat-title">Capy · Assistant mobilité</h2>
      </div>
      <p className={styles.description}>Prototype sans modèle d’IA. Les réponses sont prédéfinies et restent sur cette page.</p>

      <div className={styles.chatLog} role="log" aria-label="Conversation mobilité" tabIndex={0} ref={history}>
        {messages.length === 0 && <p className={styles.emptyChat}>Prêt pour le départ ? Pose-moi une question sur ta mobilité.</p>}
        {messages.map((message) => (
          <div className={styles.message} data-role={message.role} key={message.id}>
            <span className="sr-only">{message.role === "student" ? "Vous. " : "Assistant. "}</span>
            {message.text}
          </div>
        ))}
      </div>

      {retryQuestion && (
        <button type="button" className="sticker-button mt-3" onClick={() => { void ask(retryQuestion); }}>
          Réessayer
        </button>
      )}
      <div className={styles.chatSuggestions}>
        {sampleQuestions.map((sample) => (
          <button type="button" key={sample} onClick={() => { void ask(sample); }} disabled={isReplying}>
            {sample}
          </button>
        ))}
      </div>
      <form className={styles.chatForm} onSubmit={submit}>
        <label htmlFor="mobility-question" className="sr-only">Votre question sur la mobilité</label>
        <input id="mobility-question" name="question" value={question} onChange={(event) => setQuestion(event.target.value)}
          maxLength={300} placeholder="Votre question…" required />
        <button className={styles.primaryButton} type="submit" disabled={isReplying || !question.trim()}>Envoyer</button>
      </form>
    </section>
  );
}
