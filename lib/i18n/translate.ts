import english from "./en.json";
import { formatLocale, type Locale } from "./locale";

const messages = new Map(Object.entries(english));
const placeholder = /\{(\d+)\}/g;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const templates = [...messages.entries()].flatMap(([source, translated]) => {
  if (!placeholder.test(source)) {
    placeholder.lastIndex = 0;
    return [];
  }
  placeholder.lastIndex = 0;
  const pieces = source.split(placeholder);
  const staticLength = pieces.filter((_, index) => index % 2 === 0).join("").length;
  if (staticLength < 6) return [];
  const pattern = pieces.map((piece, index) => index % 2 ? "(.+?)" : escapeRegex(piece)).join("");
  const captures = pieces.filter((_, index) => index % 2 === 1).map(Number);
  return [{ pattern: new RegExp("^" + pattern + "$", "s"), translated, captures, staticLength }];
}).sort((first, second) => second.staticLength - first.staticLength);

function translateEnglish(input: string): string {
  const text = input.trim();
  if (!text) return input;
  let translated = messages.get(text);
  if (translated === undefined && text.length <= 500) {
    for (const template of templates) {
      const match = template.pattern.exec(text);
      if (!match) continue;
      const values = new Map(template.captures.map((key, index) => [key, match[index + 1]]));
      translated = template.translated.replace(placeholder, (_, rawIndex) => {
        const value = values.get(Number(rawIndex)) ?? "";
        return messages.get(value) ?? value;
      });
      break;
    }
  }
  if (translated === undefined) return input;
  return input.slice(0, input.indexOf(text)) + translated + input.slice(input.indexOf(text) + text.length);
}

export function translator(locale: Locale) {
  return Object.assign(<T>(value: T): T => {
    if (locale === "fr") return value;
    if (typeof value === "string") return translateEnglish(value) as T;
    if (Array.isArray(value)) return value.map((item) => typeof item === "string" ? translateEnglish(item) : item) as T;
    return value;
  }, { locale, formatLocale: formatLocale(locale) });
}

const translators = { en: translator("en"), fr: translator("fr") };

export function getCopy(locale: Locale) {
  return translators[locale];
}
