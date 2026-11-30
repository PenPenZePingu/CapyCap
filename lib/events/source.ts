import "server-only";
import { createHash } from "node:crypto";
import { normalizeText } from "../career/dates";
import { moneyCents } from "../student-support/budget";

export const fold = (value: string) => normalizeText(value.normalize("NFKC")).replace(/\s+/gu, " ").trim();

export function eventId(title: string, city: string, start: string) {
  const identifier = [fold(title).replace(/[^\p{L}\p{N}]+/gu, " "), fold(city), start].join("\n");
  return createHash("sha256").update(identifier).digest("hex").slice(0, 24);
}

export function currency(evidence: string) {
  const amounts = [...evidence.matchAll(/(?<![\d.,])(\d{1,5}(?:[,.]\d{1,2})?)\s*(?:€|eur(?:os)?\b)/gi)]
    .map((match) => moneyCents(match[1])).filter((amount): amount is number => amount !== null);
  return [...new Set(amounts)];
}
