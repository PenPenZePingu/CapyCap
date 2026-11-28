import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { CanvaError, mcpResource } from "./server";

const version = "2025-06-18";
const unreadable = () => new CanvaError(502, "Canva MCP a renvoyé une réponse illisible.");

async function eventResponse(response: Response, id: number): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw unreadable();
  const decoder = new TextDecoder();
  let buffer = "", size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw unreadable();
      size += value.length;
      if (size > 1_048_576) throw unreadable();
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      for (const event of events) {
        const data = event.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data) continue;
        const item: unknown = JSON.parse(data);
        if (isRecord(item) && item.id === id) return item;
      }
    }
  } finally { void reader.cancel().catch(() => undefined); }
}

function toolError(value: unknown) {
  // Provider messages can contain the brief, so only expose a fixed diagnostic.
  const code = JSON.stringify(value).slice(0, 2500).toLowerCase();
  if (/license_required|premium/.test(code)) return new CanvaError(422, "Le design contient des éléments payants. Demande une version avec des éléments gratuits.");
  if (/rate.limit|quota|credit/.test(code)) return new CanvaError(429, "Quota Canva atteint. Réessaie plus tard.");
  if (/insufficient.scope|forbidden|permission/.test(code)) return new CanvaError(403, "Canva MCP refuse cette action. Vérifie son activation et les autorisations.");
  return new CanvaError(502, "Canva MCP n’a pas pu terminer cette opération.");
}

export async function withCanvaMcp<T>(access: string, action: (call: (name: string, args: object) => Promise<Record<string, unknown>>) => Promise<T>) {
  let sequence = 0;
  const deadline = AbortSignal.timeout(57_000);
  const headers = new Headers({
    Authorization: "Bearer " + access, "Content-Type": "application/json",
    Accept: "application/json, text/event-stream", "MCP-Protocol-Version": version,
  });

  async function send(method: string, params?: object, notification = false) {
    const id = notification ? undefined : ++sequence;
    const response = await fetch(mcpResource, {
      method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", method, params, id }),
      cache: "no-store", redirect: "error", signal: AbortSignal.any([deadline, AbortSignal.timeout(method === "tools/call" ? 55_000 : 7000)]),
    }).catch(() => { throw new CanvaError(502, "Canva MCP ne répond pas. Réessaie plus tard."); });
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      if (response.status === 401) throw new CanvaError(401, "Autorisation Canva MCP expirée.");
      if (response.status === 403) throw new CanvaError(403, "Active Canva MCP dans Canva Developers et renouvelle le consentement CV.");
      if (response.status === 429) throw new CanvaError(429, "Quota Canva atteint. Réessaie plus tard.");
      throw unreadable();
    }
    const session = response.headers.get("mcp-session-id");
    if (session) headers.set("Mcp-Session-Id", session);
    if (id === undefined) {
      void response.body?.cancel().catch(() => undefined);
      return {};
    }
    const envelope: unknown = await (response.headers.get("content-type")?.includes("text/event-stream") ?
      eventResponse(response, id) : response.json()).catch(() => { throw unreadable(); });
    if (!isRecord(envelope) || envelope.id !== id) throw unreadable();
    if (envelope.error) throw toolError(envelope.error);
    if (!isRecord(envelope.result)) throw unreadable();
    return envelope.result;
  }

  const init = await send("initialize", { protocolVersion: version, capabilities: {}, clientInfo: { name: "CappyCap", version: "1.0" } });
  if (typeof init.protocolVersion !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(init.protocolVersion)) throw unreadable();
  headers.set("MCP-Protocol-Version", init.protocolVersion);
  await send("notifications/initialized", undefined, true);
  try {
    return await action(async (name, args) => {
      const result = await send("tools/call", { name, arguments: args });
      if (result.isError) throw toolError(result);
      if (isRecord(result.structuredContent)) return result.structuredContent;
      if (Array.isArray(result.content)) for (const item of result.content) {
        if (!isRecord(item) || item.type !== "text" || typeof item.text !== "string") continue;
        try {
          const decoded: unknown = JSON.parse(item.text);
          if (isRecord(decoded)) return decoded;
        } catch { /* Other content items can carry the structured result. */ }
      }
      throw unreadable();
    });
  } finally {
    if (headers.has("Mcp-Session-Id")) {
      await fetch(mcpResource, { method: "DELETE", headers, redirect: "error", signal: AbortSignal.timeout(2000) })
        .then((response) => response.body?.cancel()).catch(() => undefined);
    }
  }
}
