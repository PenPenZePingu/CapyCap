import { withLocale, localizeApiMessage } from "../../../lib/i18n/request";
import { isRecord } from "../../../lib/cappy-chat/contract";
import { readCareerCriteria } from "../../../lib/career/contract";
import { interpretCareer, proposeProfile, selectDocumentFacts } from "../../../lib/career/assistant";
import { CareerError, searchCareerOpportunities } from "../../../lib/career/opportunities";

export const runtime = "nodejs";
export const maxDuration = 30;

const hits = new Map<string, { end: number; count: number }>();
let total = { end: 0, count: 0 };
function allowed(request: Request) {
  const now = Date.now();
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) || "global" : "local";
  if (total.end <= now) total = { end: now + 60_000, count: 0 };
  if (total.count >= 70) return false;
  for (const [key, item] of hits) if (item.end <= now) hits.delete(key);
  const counter = hits.get(ip) ?? { end: now + 60_000, count: 0 };
  if (counter.count >= 14) return false;
  counter.count++;
  total.count++;
  hits.set(ip, counter);
  return true;
}
function json(value: unknown, status = 200) {
  return Response.json(localizeApiMessage(value), { status, headers: { "Cache-Control": "no-store" } });
}
async function boundedBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new CareerError("Requête vide.", 400);
  let size = 0, body = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode()) as unknown;
      size += value.byteLength;
      if (size > 32_000) throw new CareerError("Requête trop volumineuse.", 413);
      body += decoder.decode(value, { stream: true });
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

export const POST = withLocale(async function(request: Request) {
  const origin = request.headers.get("origin");
  const name = process.env.CODESPACE_NAME, domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site" ||
      ![new URL(request.url).origin, "https://" + request.headers.get("host"), "http://" + request.headers.get("host"),
        name && domain ? "https://" + name + "-3000." + domain : null].includes(origin)) return json({ message: "Ouvre CapyCap pour utiliser cet outil." }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return json({ message: "Format JSON attendu." }, 415);
  try {
    const payload = await boundedBody(request);
    if (!isRecord(payload)) return json({ message: "Requête invalide." }, 400);
    if (!allowed(request)) return json({ message: "Trop de demandes. Réessaie dans une minute." }, 429);
    if (payload.action === "search" || payload.action === "interpret") {
      const criteria = readCareerCriteria(payload.criteria);
      if (!criteria) return json({ message: "Vérifie les critères de recherche." }, 400);
      if (payload.action === "search") {
        if (!Object.values(criteria).some((value) => typeof value === "string" ? value : Array.isArray(value) ? value.length : value)) {
          return json({ message: "Choisis au moins un critère ou un mot-clé." }, 400);
        }
        return json(await searchCareerOpportunities(criteria));
      }
      if (typeof payload.question === "string" && payload.question.trim() && payload.question.length <= 1200) {
        return json(await interpretCareer(payload.question.trim(), criteria, request.signal));
      }
    }
    if (payload.action === "profile" && payload.consent === true && typeof payload.source === "string" &&
        payload.source.trim() && payload.source.length <= 6500) {
      return json(await proposeProfile(payload.source, request.signal));
    }
    if (payload.action === "document" && payload.consent === true && typeof payload.offer === "string" && payload.offer.length <= 1200 &&
        Array.isArray(payload.facts) && payload.facts.length <= 35 && payload.facts.every((value) => typeof value === "string" && value.length <= 280) &&
        Array.isArray(payload.missions) && payload.missions.length <= 5 && payload.missions.every((value) => typeof value === "string" && value.length <= 220)) {
      return json(await selectDocumentFacts(payload.facts, payload.missions, payload.offer, request.signal));
    }
    return json({ message: "Vérifie la demande et le consentement au partage." }, 400);
  } catch (error) {
    if (error instanceof CareerError) return json({ message: error.message }, error.status);
    if (error instanceof SyntaxError) return json({ message: "Requête illisible." }, 400);
    return json({ message: "Le service carrière est momentanément indisponible." }, 502);
  }
});
