import { CanvaError, createScope, digest, listScope, readPrimary, redis, resumeConfig, resumeScopes, seal, secret, unseal, type Config } from "./server";

type Tokens = { access: string; refresh: string; until: number; scopes: string[] };
type OAuthAttempt = { owner: string; verifier: string; generation: string; create: boolean; resume?: "rest" | true };
type State = { lease: string; key: string };

const api = "https://api.canva.com/rest/v1";
const tokenKey = "tokens";
const replaceWhileLocked = "if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end; if ARGV[2]=='' then redis.call('DEL',KEYS[2]) else redis.call('SET',KEYS[2],ARGV[2]) end; if ARGV[3]~='' then redis.call('SET',KEYS[3],ARGV[3]) end; return 1";
const unlock = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0";

async function locked<T>(config: Config, task: (state: State) => Promise<T>) {
  const state = { lease: secret(), key: config.namespace + "lock" };
  if (await redis(config, "SET", state.key, state.lease, "NX", "EX", 75) !== "OK")
    throw new CanvaError(409, "Une opération Canva est en cours. Réessaie.");
  try { return await task(state); }
  finally { await redis(config, "EVAL", unlock, 1, state.key, state.lease).catch(() => undefined); }
}

async function storeTokens(config: Config, state: State, tokens: Tokens | null, invalidateAttempts = false) {
  const changed = await redis(config, "EVAL", replaceWhileLocked, 3, state.key, config.namespace + tokenKey,
    config.namespace + "generation", state.lease, tokens ? seal(config, tokenKey, tokens) : "", invalidateAttempts ? secret() : "");
  if (changed !== 1) throw new CanvaError(409, "La session de connexion Canva a changé. Réessaie.");
}

export async function readTokens(config: Config) {
  const encrypted = await readPrimary(config, config.namespace + tokenKey);
  return encrypted ? unseal<Tokens>(config, tokenKey, encrypted) : null;
}

function basic(config: Config) {
  return { Authorization: "Basic " + Buffer.from(config.clientId + ":" + config.clientSecret).toString("base64") };
}

async function exchange(config: Config, fields: Record<string, string>, requestedScopes: string[]): Promise<Tokens> {
  const response = await fetch(api + "/oauth/token", {
    method: "POST", headers: basic(config), body: new URLSearchParams(fields),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (fields.grant_type === "refresh_token" && response.status === 400 &&
      (data?.error === "invalid_grant" || data?.code === "invalid_grant"))
      throw new CanvaError(410, "L’autorisation Canva a expiré. Reconnecte ton compte.");
    throw new CanvaError(502, "Canva a refusé l’autorisation. Vérifie les réglages de ton application.");
  }
  if (typeof data?.access_token !== "string" || !data.access_token.trim() ||
      typeof data.refresh_token !== "string" || !data.refresh_token.trim() ||
      typeof data.expires_in !== "number" || !Number.isFinite(data.expires_in) || data.expires_in <= 0 ||
      (data.scope !== undefined && typeof data.scope !== "string")) {
    if (fields.grant_type === "refresh_token")
      throw new CanvaError(410, "Canva n’a pas fourni de nouveaux jetons utilisables. Réautorise la connexion.");
    throw new CanvaError(502, "Canva a renvoyé une autorisation incomplète.");
  }
  // OAuth omits scope when the grant is unchanged. A returned scope can only narrow local access.
  const scope = typeof data.scope === "string" ? data.scope.split(/\s+/) : requestedScopes;
  return { access: data.access_token, refresh: data.refresh_token, until: Date.now() + data.expires_in * 1000,
    scopes: requestedScopes.filter((item) => scope.includes(item)) };
}

async function generation(config: Config) {
  return await readPrimary(config, config.namespace + "generation") ?? "";
}

export async function authorization(config: Config, session: string, create: boolean, resume = false) {
  const state = secret();
  const verifier = secret();
  const key = "attempt:" + digest(state);
  const target = resume ? resumeConfig(config) : config;
  const attempt: OAuthAttempt = { owner: digest(session), verifier, generation: await generation(target), create, resume: resume ? "rest" : undefined };
  await redis(config, "SET", config.namespace + key, seal(config, key, attempt), "EX", 600);
  const url = new URL("https://www.canva.com/api/oauth/authorize");
  url.search = new URLSearchParams({
    response_type: "code", client_id: config.clientId, redirect_uri: config.redirect.href, state,
    code_challenge_method: "s256", code_challenge: digest(verifier),
    scope: resume ? resumeScopes.join(" ") : create ? listScope + " " + createScope : listScope,
  }).toString();
  return url.href;
}

export async function complete(config: Config, session: string, params: URLSearchParams) {
  const state = params.get("state");
  if (!state || !/^[\w-]{43}$/.test(state)) throw new CanvaError(400, "Session d’autorisation invalide.");
  const key = "attempt:" + digest(state);
  const storageKey = config.namespace + key;
  const value = await readPrimary(config, storageKey);
  if (!value) throw new CanvaError(400, "Session d’autorisation expirée.");
  const attempt = unseal<OAuthAttempt>(config, key, value);
  if (attempt.owner !== digest(session) ||
      await redis(config, "EVAL", unlock, 1, storageKey, value) !== 1) {
    throw new CanvaError(400, "Session d’autorisation invalide.");
  }
  if (attempt.resume === true) return "failed";
  const isResume = attempt.resume === "rest";
  const oauthError = params.get("error");
  if (oauthError) {
    if (!isResume) return "refused";
    return oauthError === "invalid_scope" ? "resume-scope" : "resume-refused";
  }
  const code = params.get("code");
  if (!code || code.length > 2048) throw new CanvaError(400, "Code Canva invalide.");
  const target = isResume ? resumeConfig(config) : config;
  const exchangeAttempt = locked(target, async (lease) => {
    if (attempt.generation !== await generation(target)) return isResume ? "resume-failed" : "failed";
    const allowed = isResume ? resumeScopes : attempt.create ? [listScope, createScope] : [listScope];
    const tokens = await exchange(target, { grant_type: "authorization_code", code,
      code_verifier: attempt.verifier, redirect_uri: config.redirect.href }, allowed);
    if (isResume && !allowed.every((scope) => tokens.scopes.includes(scope))) return "resume-scope";
    if (!isResume && !tokens.scopes.includes(listScope)) throw new CanvaError(403, "L’autorisation de lecture Canva est nécessaire.");
    await storeTokens(target, lease, tokens, true);
    return isResume ? "resume-connected" : "connected";
  });
  return isResume ? exchangeAttempt.catch(() => "resume-failed") : exchangeAttempt;
}

export async function disconnect(config: Config) {
  return locked(config, async (lease) => {
    const tokens = await readTokens(config);
    await storeTokens(config, lease, null, true);
    if (!tokens) return true;
    try {
      const response = await fetch(api + "/oauth/revoke", {
        method: "POST", headers: basic(config), body: new URLSearchParams({ token: tokens.refresh }),
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(9000),
      });
      return response.ok;
    } catch { return false; }
  });
}

export async function resumeAccess<T>(config: Config, task: (access: string) => Promise<T>) {
  return locked(config, async (lease) => {
    let tokens = await readTokens(config);
    if (!tokens || !resumeScopes.every((scope) => tokens?.scopes.includes(scope)))
      throw new CanvaError(409, "Autorise Canva pour le CV depuis cet onglet.");
    if (tokens.until <= Date.now() + 60_000) {
      try {
        tokens = await exchange(config, { grant_type: "refresh_token", refresh_token: tokens.refresh }, tokens.scopes);
      } catch (error) {
        if (error instanceof CanvaError && error.status === 410) await storeTokens(config, lease, null, true);
        throw error;
      }
      await storeTokens(config, lease, tokens);
      if (!resumeScopes.every((scope) => tokens?.scopes.includes(scope)))
        throw new CanvaError(410, "Les permissions Canva ont changé. Autorise à nouveau Canva pour le CV.");
    }
    try { return await task(tokens.access); }
    catch (error) {
      if (error instanceof CanvaError && error.status === 401) {
        await storeTokens(config, lease, { ...tokens, until: 0 });
        throw new CanvaError(409, "Renouvelle la session Canva en réessayant cette étape. Si l’erreur persiste, réautorise Canva pour le CV.");
      }
      throw error;
    }
  });
}

function canvaLink(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && (url.hostname === "www.canva.com" || url.hostname === "canva.com") &&
        !url.username && !url.password && !url.port) return url.href;
  } catch { /* Keep the design visible when a link is unavailable. */ }
}

function displayDesign(value: unknown) {
  if (!value || typeof value !== "object" || !("id" in value) || typeof value.id !== "string") return null;
  const data = value as { id: string; title?: unknown; urls?: { edit_url?: unknown; view_url?: unknown } };
  return { id: data.id, title: typeof data.title === "string" ? data.title : "Design sans titre",
    url: canvaLink(data.urls?.edit_url) ?? canvaLink(data.urls?.view_url) };
}

export async function designs(config: Config, input: { continuation?: string; title?: string }) {
  return locked(config, async (lease) => {
    let tokens = await readTokens(config);
    const scope = input.title === undefined ? listScope : createScope;
    if (!tokens) throw new CanvaError(409, "Connecte ton compte Canva.");
    if (!tokens.scopes.includes(scope)) throw new CanvaError(403, "Autorise cette action dans Canva.");
    if (tokens.until <= Date.now() + 60000) {
      try {
        tokens = await exchange(config, { grant_type: "refresh_token", refresh_token: tokens.refresh }, tokens.scopes);
      }
      catch (error) {
        if (error instanceof CanvaError && error.status === 410) await storeTokens(config, lease, null);
        throw error;
      }
      await storeTokens(config, lease, tokens);
      if (!tokens.scopes.includes(scope)) throw new CanvaError(403, "Autorise à nouveau cette action dans Canva.");
    }
    const url = new URL(api + "/designs");
    if (input.continuation) url.searchParams.set("continuation", input.continuation);
    const response = await fetch(url, {
      method: input.title === undefined ? "GET" : "POST",
      headers: { Authorization: "Bearer " + tokens.access, "Content-Type": "application/json" },
      body: input.title === undefined ? undefined : JSON.stringify({
        type: "type_and_asset", design_type: { type: "preset", name: "doc" }, title: input.title,
      }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000),
    });
    if (response.status === 401) {
      await storeTokens(config, lease, { ...tokens, until: 0 });
      throw new CanvaError(409, "Le jeton Canva doit être renouvelé. Réessaie cette action.");
    }
    if (response.status === 429) throw new CanvaError(429, "Canva limite le nombre de requêtes. Réessaie plus tard.");
    if (!response.ok) throw new CanvaError(502, "Canva a refusé l’opération.");
    const data = await response.json();
    if (input.title !== undefined) return { design: displayDesign(data.design) };
    if (!Array.isArray(data.items)) throw new CanvaError(502, "Réponse Canva inattendue.");
    return { designs: data.items.map(displayDesign).filter(Boolean),
      continuation: typeof data.continuation === "string" ? data.continuation : undefined };
  });
}
