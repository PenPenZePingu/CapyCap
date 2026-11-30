import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import { defaultLocale, localeCookie, resolveLocale, type Locale } from "./locale";
import { getCopy } from "./translate";

const currentRequest = new AsyncLocalStorage<Locale>();
const languagePattern = new RegExp("(?:^|;\\s*)" + localeCookie + "=([^;]+)");

export function requestLocale() {
  return currentRequest.getStore() ?? defaultLocale;
}

export function withLocale<Incoming extends Request, Args extends unknown[], Result>(handler: (request: Incoming, ...rest: Args) => Result) {
  return (request: Incoming, ...rest: Args): Result => currentRequest.run(
    resolveLocale(languagePattern.exec(request.headers.get("cookie") ?? "")?.[1]),
    handler,
    request,
    ...rest,
  );
}

export function requestText(text: string) {
  return getCopy(requestLocale())(text);
}

export function languageInstruction() {
  const language = requestLocale() === "fr" ? "French" : "English";
  return "\nUse " + language + " for user-facing prose unless the person explicitly requests a different language. " +
    "This applies only to explanations and suggestions. Honour an explicit document language. Preserve all JSON keys, " +
    "canonical enum values, exact source quotes, named locations, official institution names, prices in euros and French market coverage.";
}

export function localizeApiMessage<T>(value: T): T {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  const messages = Object.fromEntries(["message", "error", "notice", "reply", "answer", "summary", "warning"].flatMap((key) =>
    typeof record[key] === "string" ? [[key, requestText(record[key])]] : []));
  return { ...value, ...messages };
}
