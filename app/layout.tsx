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

export const metadata: Metadata = {
  title: { default: "CappyCap", template: "%s | CappyCap" },
  description: "Trouve ton cap, on s’occupe du reste. Ton tableau de bord étudiant.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={bagel.variable + " " + syne.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
