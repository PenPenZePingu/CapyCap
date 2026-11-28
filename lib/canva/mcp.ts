import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { CanvaError, mcpResource } from "./server";

const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const labels: Record<string, string> = {
  initialize: "connexion au service",
  "notifications/initialized": "ouverture de la session",
  "tools/list": "liste des outils",
  "create-design": "création du CV",
  "get-create-design-async-job": "suivi de la création",
  "get-export-formats": "formats d’export",
  "export-design": "export PDF",
};
const stage = (name: string) => labels[name] ?? "opération";

class McpHttpError extends CanvaError {
  constructor(readonly providerStatus: number, phase: string) {
    super(502, `Canva MCP a refusé l’étape « ${stage(phase)} » (HTTP ${providerStatus}).`);
  }
}

function matchingResponse(value: unknown, id: number): value is Record<string, unknown> {
  return isRecord(value) && (value.id === id || value.id === String(id));
}

function jsonRecord(text: string) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  try {
    const value: unknown = JSON.parse(cleaned);
    if (isRecord(value)) return value;
  } catch { /* An SSE heartbeat and an explanatory text block can contain no JSON. */ }
}

async function eventResponse(response: Response, id: number) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "", size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      size += value?.length ?? 0;
      if (size > 1_048_576) return;
      buffer += decoder.decode(value, { stream: !done });
      const events = buffer.split(/\r?\n\r?\n|\r\r/);
      buffer = done ? "" : events.pop() ?? "";
      for (const event of events) {
        const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        const item = jsonRecord(data);
        if (matchingResponse(item, id)) return item;
      }
      if (done) return;
    }
  } finally { void reader.cancel().catch(() => undefined); }
}

function toolError(value: unknown, phase: string) {
  // Provider messages can contain the brief, so only expose a fixed diagnostic.
  const code = JSON.stringify(value).slice(0, 2500).toLowerCase();
  if (/license_required|premium/.test(code)) return new CanvaError(422, "Le design contient des éléments payants. Demande une version avec des éléments gratuits.");
  if (/rate.limit|quota|credit/.test(code)) return new CanvaError(429, "Quota Canva atteint. Réessaie plus tard.");
  if (/insufficient.scope|forbidden|permission/.test(code)) return new CanvaError(403, "Canva MCP refuse cette action. Vérifie son activation et les autorisations.");
  const codeNumber = isRecord(value) && typeof value.code === "number" && Number.isInteger(value.code) ? value.code : undefined;
  return new CanvaError(502, `Canva MCP a refusé l’étape « ${stage(phase)} »${codeNumber === undefined ? "" : ` (code MCP ${codeNumber})`}.`);
}

export async function withCanvaMcp<T>(access: string, action: (call: (name: string, args: object) => Promise<Record<string, unknown>>) => Promise<T>) {
  let sequence = 0;
  const deadline = AbortSignal.timeout(57_000);
  const headers = new Headers({
    Authorization: "Bearer " + access, "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });

  async function send(method: string, params?: object, notification = false, phase = method) {
    const id = notification ? undefined : ++sequence;
    const response = await fetch(mcpResource, {
      method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", method, params, id }),
      cache: "no-store", redirect: "error", signal: AbortSignal.any([deadline, AbortSignal.timeout(method === "tools/call" ? 55_000 : 7000)]),
    }).catch(() => { throw new CanvaError(502, `Canva MCP ne répond pas pendant l’étape « ${stage(phase)} ». Réessaie plus tard.`); });
    if (!response.ok) {
      const error = response.headers.get("content-type")?.includes("application/json") ?
        await response.json().catch(() => undefined) : undefined;
      void response.body?.cancel().catch(() => undefined);
      if (response.status === 401) throw new CanvaError(401, "Autorisation Canva MCP expirée.");
      if (response.status === 403) throw new CanvaError(403, "Active Canva MCP dans Canva Developers et renouvelle le consentement CV.");
      if (response.status === 429) throw new CanvaError(429, "Quota Canva atteint. Réessaie plus tard.");
      if (method !== "initialize" && isRecord(error) && isRecord(error.error)) throw toolError(error.error, phase);
      throw new McpHttpError(response.status, phase);
    }
    const session = response.headers.get("mcp-session-id");
    if (session) headers.set("Mcp-Session-Id", session);
    if (id === undefined) {
      void response.body?.cancel().catch(() => undefined);
      return {};
    }
    const envelope: unknown = await (response.headers.get("content-type")?.includes("text/event-stream") ?
      eventResponse(response, id) : response.json()).catch(() => undefined);
    if (!matchingResponse(envelope, id)) throw new CanvaError(502, `Canva MCP n’a pas renvoyé de réponse identifiable pour « ${stage(phase)} ».`);
    if (envelope.error) throw toolError(envelope.error, phase);
    if (!isRecord(envelope.result)) throw new CanvaError(502, `Canva MCP a renvoyé un résultat vide pour « ${stage(phase)} ».`);
    return envelope.result;
  }

  const initialize = (protocolVersion: string) => send("initialize", { protocolVersion, capabilities: {},
    clientInfo: { name: "CappyCap", version: "1.0" } });
  const init = await initialize(versions[0]).catch(async (error: unknown) => {
    if (!(error instanceof McpHttpError) || (error.providerStatus !== 400 && error.providerStatus < 500)) throw error;
    // Only initialization can be retried here. No tool has received the CV or started a design yet.
    if (error.providerStatus >= 500) await new Promise((resolve) => setTimeout(resolve, 600));
    return initialize(versions[2]);
  });
  if (typeof init.protocolVersion !== "string" || !versions.includes(init.protocolVersion))
    throw new CanvaError(502, "Canva MCP n’a pas négocié de version de protocole compatible.");
  headers.set("MCP-Protocol-Version", init.protocolVersion);
  await send("notifications/initialized", undefined, true);
  try {
    const listed = await send("tools/list");
    if (!Array.isArray(listed.tools)) throw new CanvaError(502, "Canva MCP n’a pas renvoyé la liste des outils disponibles.");
    const installed = new Set(listed.tools.flatMap((tool: unknown) => isRecord(tool) && typeof tool.name === "string" ? [tool.name] : []));
    return await action(async (name, args) => {
      if (!installed.has(name) && !listed.nextCursor)
        throw new CanvaError(403, `Ton autorisation Canva MCP ne donne pas accès à l’étape « ${stage(name)} ».`);
      const result = await send("tools/call", { name, arguments: args }, false, name);
      if (result.isError) throw toolError(result, name);
      if (isRecord(result.structuredContent)) return result.structuredContent;
      if (Array.isArray(result.content)) for (const item of result.content) {
        if (!isRecord(item) || item.type !== "text" || typeof item.text !== "string") continue;
        const decoded = jsonRecord(item.text);
        if (decoded) return decoded;
      }
      throw new CanvaError(502, `Canva MCP n’a pas renvoyé de données structurées pour « ${stage(name)} ».`);
    });
  } finally {
    if (headers.has("Mcp-Session-Id")) {
      await fetch(mcpResource, { method: "DELETE", headers, redirect: "error", signal: AbortSignal.timeout(2000) })
        .then((response) => response.body?.cancel()).catch(() => undefined);
    }
  }
}
