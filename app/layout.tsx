import { getT } from "../lib/i18n/server";
import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";
import "./liquid-pop.css";
import "./painted-worlds.css";
import "./pop-seventies.css";
import "./chat-ui.css";
import "./section-cards.css";
import "./settings.css";
import { LanguageProvider } from "../lib/i18n/client";
import { AppShell } from "../components/app-shell";

const bagel = localFont({
  src: "./fonts/bagel-fat-one.woff2",
  variable: "--font-bagel",
  weight: "400",
  display: "swap",
});

const syne = localFont({
  src: "./fonts/syne.woff2",
  variable: "--font-syne",
  weight: "400 650",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: { default: "CappyCap", template: "%s | CappyCap" },
    description: t("Trouve ton cap, on s’occupe du reste. Ton tableau de bord étudiant."),
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <html lang={t.locale} className={bagel.variable + " " + syne.variable}>
      <body>
        <LanguageProvider initial={t.locale}><AppShell>{children}</AppShell></LanguageProvider>
      </body>
    </html>
  );
}
