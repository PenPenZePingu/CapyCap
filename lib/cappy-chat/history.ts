import { isRecord, maxStoredTurns, readCitations, readExchange, type ChatTurn } from "./contract";

const storageKey = "capycap.chat.v1";
const changeEvent = "capycap:chat-history";
let sessionHistory: string | null = null;

export function getChatSnapshot() {
  try {
    return sessionHistory ?? window.localStorage.getItem(storageKey);
  } catch {
    return sessionHistory;
  }
}

export function getServerChatSnapshot() {
  return null;
}

export function subscribeToChat(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) notify();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, notify);
  };
}

export function readTurns(snapshot: string | null): ChatTurn[] {
  if (!snapshot) return [];
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (!Array.isArray(parsed)) return [];
    const turns: ChatTurn[] = [];

    for (const entry of parsed.slice(-maxStoredTurns)) {
      if (!isRecord(entry) || typeof entry.id !== "string" || entry.id.length > 64) continue;
      if (entry.source !== "model" && entry.source !== "project") continue;
      const exchange = readExchange(entry);
      if (exchange) turns.push({ ...exchange, id: entry.id, source: entry.source, citations: readCitations(entry.citations) });
    }
    return turns;
  } catch {
    return [];
  }
}

function saveTurns(turns: ChatTurn[]) {
  const snapshot = JSON.stringify(turns.slice(-maxStoredTurns));

  try {
    window.localStorage.setItem(storageKey, snapshot);
    sessionHistory = null;
  } catch {
    sessionHistory = snapshot;
  }
  window.dispatchEvent(new Event(changeEvent));
  return sessionHistory === null;
}

export function rememberTurn(turn: ChatTurn) {
  return saveTurns([...readTurns(getChatSnapshot()), turn]);
}

export function mergeTurns(incoming: ChatTurn[]) {
  const current = readTurns(getChatSnapshot());
  const known = new Set(current.map(({ id }) => id));
  const restored: ChatTurn[] = [];

  for (const turn of incoming) {
    if (known.has(turn.id)) continue;
    known.add(turn.id);
    restored.push(turn);
  }

  return saveTurns([...restored, ...current]);
}
