export const maxQuestionLength = 2000;
export const maxReplyLength = 4000;
export const maxStoredTurns = 20;
export const maxContextTurns = 6;
const maxContextLength = 4500;

export type ReplySource = "model" | "project";
export type ChatExchange = { question: string; reply: string };
export type Citation = { title: string; url: string };
export type ChatTurn = ChatExchange & { id: string; source: ReplySource; citations?: Citation[] };
export type ChatEvent =
  | { type: "delta"; text: string }
  | { type: "sources"; sources: Citation[] }
  | { type: "done"; limited?: boolean }
  | { type: "error"; message: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function readCitation(value: unknown): Citation | null {
  if (!isRecord(value) || typeof value.url !== "string" || value.url.length > 2000) return null;
  try {
    const url = new URL(value.url);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) return null;
    const title = typeof value.title === "string" ? value.title.trim().slice(0, 180) : "";
    return { url: url.href, title: title || url.hostname };
  } catch {
    return null;
  }
}

export function readCitations(value: unknown): Citation[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.slice(0, 4).map(readCitation).filter((item) => item !== null);
}

export function readQuestion(value: unknown) {
  if (typeof value !== "string" || value.length > maxQuestionLength) return null;
  return value.trim() || null;
}

export function readExchange(value: unknown): ChatExchange | null {
  if (!isRecord(value)) return null;
  const question = readQuestion(value.question);
  const reply = value.reply;
  if (!question || typeof reply !== "string" || reply.length > maxReplyLength || !reply.trim()) return null;
  return { question, reply };
}

export function recentExchanges(exchanges: ChatExchange[]) {
  const kept: ChatExchange[] = [];
  let length = 0;

  for (const { question, reply } of exchanges.slice(-maxContextTurns).reverse()) {
    length += question.length + reply.length;
    if (length > maxContextLength) break;
    kept.unshift({ question, reply });
  }

  return kept;
}
