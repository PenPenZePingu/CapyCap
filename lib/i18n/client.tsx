"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { defaultLocale, localeCookie, type Locale } from "./locale";
import { getCopy } from "./translate";

type LanguageSettings = { locale: Locale; changeLocale: (locale: Locale) => void };
const LanguageContext = createContext<LanguageSettings>({ locale: defaultLocale, changeLocale: () => undefined });

export function LanguageProvider({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [selected, setSelected] = useState<Locale>();
  const router = useRouter();
  const locale = selected ?? initial;
  function changeLocale(next: Locale) {
    if (next === locale) return;
    document.cookie = localeCookie + "=" + next + "; Path=/; Max-Age=31536000; SameSite=Lax" +
      (window.location.protocol === "https:" ? "; Secure" : "");
    document.documentElement.lang = next;
    setSelected(next);
    router.refresh();
  }
  return <LanguageContext.Provider value={{ locale, changeLocale }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useT() {
  return getCopy(useLanguage().locale);
}
