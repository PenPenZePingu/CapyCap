import { withLocale, localizeApiMessage } from "../../../lib/i18n/request";
import { isRecord } from "../../../lib/cappy-chat/contract";
import { cleanText, researchRights, researchShopping, SupportError } from "../../../lib/student-support/research";
import { stores, type ShoppingRequest } from "../../../lib/student-support/research-contract";

export const runtime = "nodejs";
export const maxDuration = 45;
const hits = new Map<string, number>();
let nextWindow = 0;
let total = 0;

function json(value: unknown, status = 200) {
  return Response.json(localizeApiMessage(value), { status, headers: { "Cache-Control": "private, no-store" } });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > 8192) throw new RangeError();
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function allowed(request: Request) {
  const now = Date.now();
  if (nextWindow <= now) { nextWindow = now + 60_000; hits.clear(); total = 0; }
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) || "shared" : "local";
  const used = hits.get(ip) ?? 0;
  if (used >= 6 || total >= 35) return false;
  hits.set(ip, used + 1);
  total++;
  return true;
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function selected(value: unknown) {
  return Array.isArray(value) ? [...new Set(value.filter((entry): entry is string => typeof entry === "string" && Object.hasOwn(stores, entry)))].slice(0, 10) : [];
}

function shopping(input: Record<string, unknown>): ShoppingRequest {
  const city = cleanText(input.city, 70), postcode = cleanText(input.postcode, 5);
  const request = cleanText(input.request, 450);
  if (!city || !request || (postcode && !/^\d{5}$/.test(postcode))) throw new SupportError("Indique une commune et ce que tu recherches.", 400);
  const mode = input.mode === "laundry" || input.mode === "general" ? input.mode : "groceries";
  const category = mode === "general" ? cleanText(input.category, 42) || "Autres" : mode === "laundry" ? "Laverie" : "Alimentation";
  return { city, postcode, request, mode, category,
    diet: cleanText(input.diet, 95), days: inRange(input.days, 1, 14) ? input.days : 7,
    people: inRange(input.people, 1, 12) ? input.people : 1, budget: inRange(input.budget, 1, 10000000) ? input.budget : null,
    preferred: selected(input.preferred), excluded: selected(input.excluded), website: typeof input.website === "string" ? input.website.slice(0, 280).trim() : "",
  };
}

export const POST = withLocale(async function(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const codespace = process.env.CODESPACE_NAME, domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site" ||
      !(origin === url.origin || (host && origin === (process.env.VERCEL ? "https:" : url.protocol) + "//" + host) ||
        (codespace && domain && origin === "https://" + codespace + "-3000." + domain))) {
    return json({ error: "Ouvre cet outil depuis CapyCap." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return json({ error: "Requête JSON requise." }, 415);
  let data: unknown;
  try { data = await readBody(request); }
  catch (error) { return json({ error: "La demande est invalide ou trop longue." }, error instanceof RangeError ? 413 : 400); }
  if (!isRecord(data)) return json({ error: "Requête invalide." }, 400);
  if (!allowed(request)) return json({ error: "Trop de recherches à la suite. Réessaie dans une minute." }, 429);
  try {
    if (data.action === "shopping") return json(await researchShopping(shopping(data), request.signal));
    const question = cleanText(data.question, 650);
    const context = cleanText(data.context, 350);
    if (data.action === "aids") return json(await researchRights("Quels dispositifs nationaux et locaux vérifier ?", context, true, request.signal));
    if (data.action === "rights" && question) return json(await researchRights(question, context, false, request.signal));
    return json({ error: "Écris une question ou choisis un outil de recherche." }, 400);
  } catch (error) {
    return error instanceof SupportError ? json({ error: error.message }, error.status) :
      json({ error: "La recherche est momentanément indisponible. Tu peux réessayer." }, 502);
  }
});
