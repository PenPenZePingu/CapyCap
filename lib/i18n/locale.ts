export const localeCookie = "cappycap-language";
export const defaultLocale = "fr";
export type Locale = "en" | "fr";

export function resolveLocale(value?: string | null): Locale {
  return value === "en" ? "en" : defaultLocale;
}

export function formatLocale(locale: Locale) {
  return locale === "fr" ? "fr-FR" : "en-GB";
}
