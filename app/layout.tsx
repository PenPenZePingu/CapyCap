import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import "./liquid-pop.css";
import { AppShell } from "../components/app-shell";

export const metadata: Metadata = {
  title: { default: "CapyCap", template: "%s | CapyCap" },
  description: "Trouve ton cap, on s’occupe du reste. Ton tableau de bord étudiant.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
