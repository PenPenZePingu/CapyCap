import { getT } from "../lib/i18n/server";
import type { ReactNode } from "react";
import { AnimatedNav } from "./animated-nav";
import { SettingsProvider } from "./settings-panel";
import { MotionProvider } from "./motion-provider";

export async function AppShell({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <MotionProvider>
      <SettingsProvider>
        <a className="skip-link" href="#contenu">{t("Aller au contenu")}</a>
        <AnimatedNav />
        <main id="contenu" className="main-content" tabIndex={-1}>
          {t(children)}
        </main>
      </SettingsProvider>
    </MotionProvider>
  );
}
