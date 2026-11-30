import { withLocale, localizeApiMessage } from "../../../lib/i18n/request";
import { isRecord } from "../../../lib/cappy-chat/contract";
import { readProfile } from "../../../lib/mobility/profile";
import { MobilityResearchError, researchMobility } from "../../../lib/mobility/research";

export const runtime = "nodejs";
export const maxDuration = 45;
const limit = 4096;
const hits = new Map<string, number>();
let startedAt = 0;
let total = 0;

function allowed(request: Request) {
  const now = Date.now();
  if (now - startedAt >= 60_000) { hits.clear(); total = 0; startedAt = now; }
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) || "shared" : "local";
  const count = hits.get(ip) ?? 0;
  if (count >= 7 || total >= 45) return false;
  hits.set(ip, count + 1);
  total++;
  return true;
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  const current = new URL(request.url);
  const host = request.headers.get("host");
  const codespace = process.env.CODESPACE_NAME;
  const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  return origin === current.origin || Boolean(host && origin === (process.env.VERCEL ? "https:" : current.protocol) + "//" + host) ||
    Boolean(codespace && domain && origin === "https://" + codespace + "-3000." + domain);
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
      if (bytes > limit) throw new RangeError("Corps trop volumineux");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function json(value: unknown, status = 200) {
  return Response.json(localizeApiMessage(value), { status, headers: { "Cache-Control": "private, no-store" } });
}

export const POST = withLocale(async function(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Ouvre la recherche officielle depuis CapyCap." }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return json({ error: "Requête JSON requise." }, 415);
  let input: unknown;
  try { input = await readBody(request); }
  catch (error) { return json({ error: "La demande de mobilité est invalide." }, error instanceof RangeError ? 413 : 400); }
  if (!isRecord(input) || typeof input.question !== "string" || !input.question.trim() || input.question.length > 300) {
    return json({ error: "Écris une question de 300 caractères maximum." }, 400);
  }
  const profile = readProfile(input.profile);
  if (!profile) return json({ error: "Complète ton dossier pour chercher les règles de ton séjour." }, 400);
  if (!allowed(request)) return json({ error: "Trop de recherches à la suite. Réessaie dans une minute." }, 429);
  try { return json(await researchMobility(input.question, profile, request.signal)); }
  catch (error) {
    return error instanceof MobilityResearchError ? json({ error: error.message }, error.status) :
      json({ error: "La recherche officielle est momentanément indisponible. Réessaie dans un instant." }, 502);
  }
});
