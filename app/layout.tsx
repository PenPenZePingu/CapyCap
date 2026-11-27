import type { Metadata } from "next";
import { Fraunces, Nunito_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";
import "./liquid-pop.css";
import "./painted-worlds.css";
import { AppShell } from "../components/app-shell";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });
const nunito = Nunito_Sans({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CappyCap", template: "%s | CappyCap" },
  description: "Trouve ton cap, on s’occupe du reste. Ton tableau de bord étudiant.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={fraunces.variable + " " + nunito.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
