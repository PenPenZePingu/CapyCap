import type { ReactNode } from "react";
import { AnimatedNav } from "./animated-nav";
import { SettingsProvider } from "./settings-panel";
import { MotionProvider } from "./motion-provider";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <SettingsProvider>
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <AnimatedNav />
        <main id="contenu" className="main-content" tabIndex={-1}>
          {children}
        </main>
      </SettingsProvider>
    </MotionProvider>
  );
}
