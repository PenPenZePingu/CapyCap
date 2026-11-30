import { withLocale, requestLocale } from "../../../lib/i18n/request";
import { isRecord, maxContextTurns, readExchange, readQuestion, recentExchanges } from "../../../lib/cappy-chat/contract";
import { chatError, projectStream, runCloudChat } from "../../../lib/cappy-chat/providers";
import { checklistReply, isChecklistProgressQuestion, readProjectSummary } from "../../../lib/cappy-chat/project";

export const runtime = "nodejs";
export const maxDuration = 60;

const maxBodyBytes = 64 * 1024;

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;

  try {
    const sender = new URL(origin);
    if (sender.protocol !== "https:" && sender.protocol !== "http:") return false;
    if (sender.origin === new URL(request.url).origin || sender.host === request.headers.get("host")?.toLowerCase()) return true;

    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0].trim().toLowerCase();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
    if (sender.host === forwardedHost && sender.protocol === forwardedProto + ":") return true;

    const name = process.env.CODESPACE_NAME;
    const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
    return process.env.CODESPACES === "true" && Boolean(name && domain) &&
      sender.origin === "https://" + name + "-3000." + domain;
  } catch {
    return false;
  }
}

async function readBody(request: Request): Promise<unknown> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) throw new RangeError("Request is too large");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export const POST = withLocale(async function(request: Request) {
  if (!isSameOrigin(request)) return chatError("Ouvre le chat depuis cette adresse CapyCap.", 403);
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return chatError("La requête doit être au format JSON.", 415);

  let payload: unknown;
  try {
    payload = await readBody(request);
  } catch (error) {
    return error instanceof RangeError
      ? chatError("La conversation envoyée est trop volumineuse.", 413)
      : chatError("La requête du chat est invalide.", 400);
  }

  if (!isRecord(payload)) return chatError("La requête du chat est invalide.", 400);

  const question = readQuestion(payload.question);
  if (!question) return chatError("Écris une question de 1 à 2 000 caractères.", 400);

  if (!Array.isArray(payload.history) || payload.history.length > maxContextTurns) {
    return chatError("L’historique de la conversation est invalide.", 400);
  }
  const history = payload.history.map(readExchange);
  const cleanHistory = history.filter((exchange) => exchange !== null);
  if (cleanHistory.length !== history.length) return chatError("L’historique de la conversation est invalide.", 400);

  const project = readProjectSummary(payload.project);
  if (payload.project != null && !project) return chatError("Le résumé du projet est invalide.", 400);

  if (isChecklistProgressQuestion(question)) return projectStream(checklistReply(project, requestLocale()));
  if (payload.web !== undefined && typeof payload.web !== "boolean") return chatError("L’option de recherche est invalide.", 400);
  return runCloudChat(question, recentExchanges(cleanHistory), project, payload.web === true, request.signal);
});
