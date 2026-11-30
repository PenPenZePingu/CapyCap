import { localizeApiMessage } from "../i18n/request";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const listScope = "design:meta:read";
export const createScope = "design:content:write";
export const contentScope = "design:content:read";
export const resumeScopes = [createScope, contentScope];
const sessionCookie = "__Host-cappy-canva";
const sessionSeconds = 28800;
const callbackPath = "/api/canva/callback";

export class CanvaError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function secret() { return randomBytes(32).toString("base64url"); }
export function digest(value: string) { return createHash("sha256").update(value).digest("base64url"); }

function validKey(value: string) {
  return /^[\w-]{43}$/.test(value) && Buffer.from(value, "base64url").toString("base64url") === value;
}

function required(name: string) {
  const value = process.env[name];
  const environment = process.env.VERCEL_ENV === "production" ? "Production" : "Preview";
  if (!value?.trim()) throw new CanvaError(503, `Ajoute ${name} aux variables d’environnement ${environment} de Vercel, puis redéploie.`);
  if (value !== value.trim()) throw new CanvaError(503, `Retire les espaces autour de ${name} dans Vercel, puis redéploie.`);
  return value;
}

function secureUrl(name: string) {
  const value = required(name);
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new CanvaError(503, `Vérifie que ${name} contient une URL HTTPS sans identifiants ni paramètres, puis redéploie.`);
  return url;
}

function configuration() {
  if (process.env.VERCEL_ENV === "production" && process.env.CANVA_ENABLE_PRODUCTION !== "true")
    throw new CanvaError(503, "La connexion Canva est disponible sur la Preview. Elle attend son activation en Production.");
  const clientId = required("CANVA_CLIENT_ID");
  const clientSecret = required("CANVA_CLIENT_SECRET");
  const owner = required("CANVA_OWNER_KEY");
  const encrypted = required("CANVA_TOKEN_KEY");
  if (!validKey(owner)) throw new CanvaError(503, "CANVA_OWNER_KEY doit être une clé de 32 octets encodée en base64url, sans signe = final.");
  if (!validKey(encrypted) || owner === encrypted)
    throw new CanvaError(503, "CANVA_TOKEN_KEY doit être une clé distincte de 32 octets encodée en base64url, sans signe = final.");
  const redirect = secureUrl("CANVA_REDIRECT_URI");
  if (redirect.pathname !== callbackPath)
    throw new CanvaError(503, "CANVA_REDIRECT_URI doit se terminer par /api/canva/callback.");
  const store = secureUrl("CANVA_STORE_URL");
  const storeToken = required("CANVA_STORE_TOKEN");
  return { clientId, clientSecret, owner, key: Buffer.from(encrypted, "base64url"), redirect, store, storeToken,
    namespace: "cappy:canva:" + digest(redirect.origin + "/" + clientId) + ":",
    ownerVersion: digest(owner) };
}

export type Config = ReturnType<typeof configuration>;

export function resumeConfig(config: Config): Config {
  return { ...config, namespace: config.namespace + "resume-rest:" };
}

export function getConfig(request: NextRequest) {
  const config = configuration();
  if (request.headers.get("host") !== config.redirect.host) throw new CanvaError(404, "Cette adresse n’est pas configurée pour Canva.");
  return config;
}

export function sameOrigin(request: NextRequest, config: Config) {
  if (request.headers.get("origin") !== config.redirect.origin) throw new CanvaError(403, "Origine non autorisée.");
}

export async function redis<T>(config: Config, ...command: (string | number)[]): Promise<T> {
  const response = await fetch(config.store, {
    method: "POST",
    headers: { Authorization: "Bearer " + config.storeToken, "Content-Type": "application/json" },
    body: JSON.stringify(command), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
  }).catch(() => {
    throw new CanvaError(503, "Le stockage Canva est inaccessible. Vérifie CANVA_STORE_URL et la disponibilité d’Upstash.");
  });
  if (response.status === 401 || response.status === 403)
    throw new CanvaError(503, "Upstash refuse l’accès au stockage Canva. Vérifie que CANVA_STORE_TOKEN est le jeton REST de la base configurée.");
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || data.error || !Object.hasOwn(data, "result"))
    throw new CanvaError(503, "Le stockage Canva est momentanément indisponible.");
  return data.result as T;
}

// Upstash can serve GET from a lagging replica. EVAL routes these reads through
// the same primary as session revocation and refresh-token rotation.
export function readPrimary(config: Config, key: string) {
  return redis<string | null>(config, "EVAL", "return redis.call('GET', KEYS[1])", 1, key);
}

export function seal(config: Config, purpose: string, data: object) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", config.key, nonce);
  cipher.setAAD(Buffer.from(config.namespace + purpose));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

export function unseal<T>(config: Config, purpose: string, data: string): T {
  const bytes = Buffer.from(data, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", config.key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(config.namespace + purpose));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as T;
}

export async function requestObject(request: NextRequest, maxBytes = 2048): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json" || !request.body)
    throw new CanvaError(400, "Requête invalide.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error();
      text += decoder.decode(value, { stream: true });
    }
    const body = JSON.parse(text + decoder.decode());
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body;
  } catch { throw new CanvaError(400, "Requête invalide."); }
  finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

function sessionStoreKey(config: Config, id: string) { return config.namespace + "session:" + digest(id); }

export async function getSession(request: NextRequest, config: Config) {
  const id = request.cookies.get(sessionCookie)?.value;
  if (!id || !validKey(id)) return null;
  const saved = await readPrimary(config, sessionStoreKey(config, id));
  return saved === config.ownerVersion ? id : null;
}

export async function requireSession(request: NextRequest, config: Config) {
  const id = await getSession(request, config);
  if (!id) throw new CanvaError(401, "Ouvre une session propriétaire.");
  return id;
}

const bumpLimit = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";

export async function login(request: NextRequest, config: Config) {
  const body = await requestObject(request);
  const key = typeof body.key === "string" ? body.key : "";
  if (!validKey(key) || !timingSafeEqual(Buffer.from(digest(key)), Buffer.from(config.ownerVersion))) {
    const attempts = await redis<number>(config, "EVAL", bumpLimit, 1, config.namespace + "login:failed", 300);
    throw new CanvaError(attempts > 10 ? 429 : 401,
      attempts > 10 ? "Trop de tentatives. Réessaie dans quelques minutes." : "Clé propriétaire incorrecte.");
  }
  const old = request.cookies.get(sessionCookie)?.value;
  if (old && validKey(old)) await redis(config, "DEL", sessionStoreKey(config, old));
  const id = secret();
  await redis(config, "SET", sessionStoreKey(config, id), config.ownerVersion, "EX", sessionSeconds);
  const response = json({ owner: true });
  response.cookies.set(sessionCookie, id, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: sessionSeconds });
  return response;
}

export async function logout(request: NextRequest, config: Config) {
  const id = await getSession(request, config);
  if (id) await redis(config, "DEL", sessionStoreKey(config, id));
  const response = json({ owner: false });
  response.cookies.set(sessionCookie, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}

export function json(body: object, status = 200) {
  return NextResponse.json(localizeApiMessage(body), { status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}

export function failure(error: unknown) {
  return error instanceof CanvaError ? json({ error: error.message }, error.status)
    : json({ error: "Le service Canva est momentanément indisponible." }, 503);
}
