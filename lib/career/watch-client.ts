import { normalizeText } from "./dates";

export const watchEvent = "capycap:career-watch-changed";
const endpoint = "/api/career/watch";

export class WatchRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function watchApi<T>(body?: object, query = "", signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint + query, {
    cache: "no-store", signal,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const value = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401) throw new WatchRequestError(401, "Ouvre ta session propriétaire pour gérer la veille.");
    throw new WatchRequestError(response.status, typeof value?.error === "string" ? value.error : "La veille carrière est indisponible.");
  }
  return value as T;
}

export function watchCommand(question: string) {
  const text = normalizeText(question.trim()).replace(/[’']/g, " ");
  if (/\bveille\s+(?:immobiliere|logement)\b/.test(text)) return;
  if (/\b(?:je ne veux plus|je veux arreter)\s+(?:de\s+|la\s+)veille\b/.test(text)) return "stop";
  if (/\b(?:ne|n)\s+(?:la\s+)?(?:desactive|arrete|coupe|suspends)\s+pas\b|\b(?:ne|n)\s+(?:veux|faut)\s+pas\b|\b(?:comment|pourquoi)\s+(?:la\s+)?(?:desactiver|arreter|stopper)\b/.test(text)) return;
  const watch = /\bveille\b|\brecherch(?:es?|er)\s+(?:d[e ]+|de\s+mes\s+)?(?:stages?|emplois?)\b|\b(?:job|career)\s+watch\b/.test(text);
  if ((watch && /\b(?:desactiv\w*|arret\w*|suspens\w*|suspend\w*|stopp?\w*|coupe\w*|pause|disable|turn off)\b/.test(text)) ||
      /\b(?:arrete|stoppe)\s+de\s+chercher\s+(?:des?|les)\s+(?:stages?|emplois?)\b/.test(text)) return "stop";
  if (watch && /\b(?:active|lance|demarre|configure|activer|lancer|demarrer|programm\w*|enable|start)\b/.test(text)) return "setup";
}

export async function stopWatchFromChat(signal?: AbortSignal) {
  await watchApi({ action: "stop" }, "", signal);
  window.dispatchEvent(new Event(watchEvent));
  return "J’ai désactivé la veille stages et emplois. Les offres déjà trouvées restent dans l’onglet Veille Cappy.";
}
