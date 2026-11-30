import { withLocale, localizeApiMessage } from "../../../lib/i18n/request";
import { isRecord } from "../../../lib/cappy-chat/contract";
import { readCriteria } from "../../../lib/housing/contract";
import { HousingError, geocodeHousingReference, interpretHousing, reverseHousingLocation, searchHousingListings } from "../../../lib/housing/providers";

export const runtime = "nodejs";
export const maxDuration = 30;

const limits = new Map<string, { until: number; used: number }>();
let total = { until: 0, used: 0 };

function allow(key: string) {
  const now = Date.now();
  if (total.until <= now) total = { until: now + 60_000, used: 0 };
  if (total.used >= 60) return false;
  for (const [client, entry] of limits) if (entry.until <= now) limits.delete(client);
  const entry = limits.get(key) ?? { until: now + 60_000, used: 0 };
  if (entry.used >= 12) return false;
  entry.used++;
  total.used++;
  limits.set(key, entry);
  return true;
}

function json(value: unknown, status = 200) {
  return Response.json(localizeApiMessage(value), { status, headers: { "Cache-Control": "no-store" } });
}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new HousingError("Requête vide.", 400);
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > 8192) throw new HousingError("Requête trop volumineuse.", 413);
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export const POST = withLocale(async function(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const name = process.env.CODESPACE_NAME;
  const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  const codespaceOrigin = name && domain ? "https://" + name + "-3000." + domain : null;
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site" ||
      ![new URL(request.url).origin, "https://" + host, "http://" + host, codespaceOrigin].includes(origin)) {
    return json({ message: "Ouvre la recherche depuis CapyCap." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return json({ message: "La requête doit être au format JSON." }, 415);
  }
  let payload: unknown;
  try {
    payload = await readBody(request);
  } catch (error) {
    return error instanceof HousingError ? json({ message: error.message }, error.status) : json({ message: "Requête invalide." }, 400);
  }
  if (!isRecord(payload)) return json({ message: "Requête invalide." }, 400);
  const client = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.slice(0, 80) ?? "shared" : "local";
  try {
    if (payload.action === "locate") {
      const { lat, lon } = payload;
      if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon) ||
          Math.abs(lat) > 90 || Math.abs(lon) > 180 || payload.consent !== true) {
        return json({ message: "Une position approximative autorisée est nécessaire." }, 400);
      }
      if (!allow(client)) return json({ message: "Trop de demandes. Réessaie dans une minute." }, 429);
      return json(await reverseHousingLocation(lat, lon, request.signal));
    }
    if (payload.action === "reference" && payload.consent === true &&
        typeof payload.reference === "string" && payload.reference.trim() && payload.reference.length <= 160) {
      if (!allow(client)) return json({ message: "Trop de demandes. Réessaie dans une minute." }, 429);
      return json(await geocodeHousingReference(payload.reference.trim(), request.signal));
    }
    const criteria = readCriteria(payload.criteria);
    if (!criteria) return json({ message: "Vérifie les critères du formulaire." }, 400);
    if (payload.action === "search" && (criteria.city || criteria.area)) {
      if (!allow(client)) return json({ message: "Trop de demandes. Réessaie dans une minute." }, 429);
      return json(await searchHousingListings(criteria));
    }
    if (payload.action === "interpret" && typeof payload.question === "string" &&
        payload.question.trim() && payload.question.length <= 1000) {
      if (!allow(client)) return json({ message: "Trop de demandes. Réessaie dans une minute." }, 429);
      return json(await interpretHousing(payload.question.trim(), criteria, request.signal));
    }
    return json({ message: "Précise une ville ou une zone géographique pour rechercher." }, 400);
  } catch (error) {
    return error instanceof HousingError ? json({ message: error.message }, error.status) :
      json({ message: "Le service logement est momentanément indisponible." }, 502);
  }
});
