import { withLocale } from "../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { CanvaError, failure, json, requestObject } from "../../../lib/canva/server";
import { CareerError } from "../../../lib/career/opportunities";
import { readEventCriteria } from "../../../lib/events/contract";
import { eventsFromChat, searchEvents } from "../../../lib/events/search";
import { SupportError } from "../../../lib/student-support/research";
import { isRecord } from "../../../lib/cappy-chat/contract";

export const runtime = "nodejs";
export const maxDuration = 45;
const requests = new Map<string, number>();
let windowEnd = 0;
let total = 0;

function withinQuota(request: NextRequest) {
  const now = Date.now();
  if (now >= windowEnd) { requests.clear(); total = 0; windowEnd = now + 60_000; }
  const key = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) || "shared" : "local";
  const used = requests.get(key) ?? 0;
  if (used >= 12 || total >= 60) return false;
  requests.set(key, used + 1);
  total++;
  return true;
}

export const POST = withLocale(async function(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    const sender = origin && URL.canParse(origin) ? new URL(origin) : undefined;
    const host = request.headers.get("host")?.toLowerCase();
    const codespace = process.env.CODESPACE_NAME;
    const forwardingDomain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
    const codespaceOrigin = process.env.CODESPACES === "true" && codespace && forwardingDomain
      ? `https://${codespace}-3000.${forwardingDomain}` : undefined;
    if (!sender || !["https:", "http:"].includes(sender.protocol) || request.headers.get("sec-fetch-site") === "cross-site" ||
      (sender.origin !== request.nextUrl.origin && sender.host !== host && sender.origin !== codespaceOrigin)) {
      throw new CanvaError(403, "Ouvre la recherche depuis cette adresse CappyCap.");
    }
    const body = await requestObject(request, 7000);
    if (!withinQuota(request)) throw new CanvaError(429, "Trop de recherches. Réessaie dans un instant.");
    if (body.action === "interpret" && typeof body.question === "string" && body.question.trim() && body.question.length <= 1500) {
      const prior = readEventCriteria(body.criteria);
      const city = isRecord(body.criteria) && body.criteria.city;
      if (city && !prior) throw new CanvaError(400, "Vérifie les critères renseignés dans le formulaire.");
      return json({ criteria: await eventsFromChat(body.question, prior ?? {}, request.signal) });
    }
    if (body.action !== "search") throw new CanvaError(400, "Action de recherche invalide.");
    const criteria = readEventCriteria(body.criteria);
    if (!criteria) throw new CanvaError(400, "Renseigne une ville et des dates ou un prix valides.");
    return json(await searchEvents(criteria, AbortSignal.any([request.signal, AbortSignal.timeout(30_000)])));
  } catch (error) {
    if (error instanceof SupportError || error instanceof CareerError) return json({ error: error.message }, error.status);
    return error instanceof CanvaError ? failure(error) : json({ error: "La recherche d’événements est momentanément indisponible." }, 503);
  }
});
