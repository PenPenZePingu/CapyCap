export const localeCookie = "cappycap-language";
export const defaultLocale = "en";
export type Locale = "en" | "fr";

export function resolveLocale(value?: string | null): Locale {
  return value === "fr" ? "fr" : defaultLocale;
}

export function formatLocale(locale: Locale) {
  return locale === "fr" ? "fr-FR" : "en-GB";
}
