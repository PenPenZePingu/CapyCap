import type { ReactNode } from "react";
import { AnimatedNav } from "./animated-nav";
import { MotionProvider } from "./motion-provider";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <div className="app-shell">
        <a className="skip-link" href="#contenu">Aller au contenu</a>
        <AnimatedNav />
        <main id="contenu" className="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </MotionProvider>
  );
}
