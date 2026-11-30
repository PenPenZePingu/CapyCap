"use client";
import { useT } from "../lib/i18n/client";


import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { decorativeMotionAllowed, subscribeToMotionPreference } from "../lib/preferences";
import { sectionArtwork } from "../lib/capy-sections";
import { liquidTiming } from "../lib/liquid-motion";
import { LiquidPageTransition, type LiquidPhase } from "./liquid-page-transition";

type NavigationOptions = { replace?: boolean; scroll?: boolean };
type RequestNavigation = (href: string, options: NavigationOptions) => boolean;

type Transition = {
  key: number;
  from: string;
  to: string;
  accent: string;
  scrollbar: number;
  navigate?: () => void;
};

const NavigationContext = createContext<RequestNavigation>(() => false);


function routeAccent(path: string) {
  if (path === "/") return "lavender";
  const slug = path.split("/")[2];
  if (slug === "emploi" || slug === "candidatures") return "orange";
  if (slug === "mobilite") return "lavender";
  const { accent } = sectionArtwork(slug);
  return accent === "cream" ? "pink" : accent;
}

export function useLiquidNavigation() {
  return useContext(NavigationContext);
}

export function MotionProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  const active = useRef<Transition | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const sequence = useRef(0);
  const [overlay, setOverlay] = useState<{ transition: Transition; phase: LiquidPhase } | null>(null);

  useEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);

  const finish = useCallback((focusContent: boolean) => {
    window.clearTimeout(timer.current);
    active.current = null;
    setOverlay(null);
    if (focusContent) {
      window.requestAnimationFrame(() => document.getElementById("contenu")?.focus({ preventScroll: true }));
    }
  }, []);

  const begin = useCallback((to: string, navigate?: () => void, scrollToTop = false) => {
    window.clearTimeout(timer.current);
    const scrollbar = active.current?.scrollbar ?? (window.innerWidth - document.documentElement.clientWidth);
    const transition = { key: ++sequence.current, from: currentPath.current, to, accent: routeAccent(to), scrollbar, navigate };
    active.current = transition;
    setOverlay({ transition, phase: "cover" });

    timer.current = window.setTimeout(() => {
      if (active.current !== transition) return;
      setOverlay({ transition, phase: "greeting" });
      transition.navigate?.();
      transition.navigate = undefined;
      const deadline = performance.now() + 5000;

      function revealWhenReady() {
        if (active.current !== transition) return;
        const routeReady = currentPath.current === transition.to || currentPath.current !== transition.from;
        if (!routeReady && performance.now() < deadline) {
          timer.current = window.setTimeout(revealWhenReady, 50);
          return;
        }
        if (routeReady && scrollToTop) window.scrollTo({ top: 0, behavior: "instant" });
        setOverlay({ transition, phase: "reveal" });
        timer.current = window.setTimeout(() => finish(routeReady && Boolean(navigate)), liquidTiming.reveal);
      }

      timer.current = window.setTimeout(revealWhenReady, liquidTiming.greeting);
    }, liquidTiming.cover);
  }, [finish]);

  const request = useCallback<RequestNavigation>((href, options) => {
    if (!href.startsWith("/") || href.startsWith("//") || !decorativeMotionAllowed()) return false;
    const target = new URL(href, window.location.origin);
    if (target.pathname === window.location.pathname) return false;
    if (active.current) return true;
    begin(target.pathname, () => {
      if (options.replace) router.replace(href, { scroll: options.scroll });
      else router.push(href, { scroll: options.scroll });
    }, options.scroll !== false && !target.hash);
    return true;
  }, [begin, router]);

  useEffect(() => {
    function skip() {
      if (!active.current) return;
      const navigate = active.current.navigate;
      finish(false);
      navigate?.();
    }

    function followHistory() {
      const to = window.location.pathname;
      if (to === currentPath.current || !decorativeMotionAllowed()) {
        if (active.current) finish(false);
      } else {
        begin(to);
      }
    }

    function useKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape" && active.current) skip();
    }

    function onPreferenceChange() {
      if (!decorativeMotionAllowed()) skip();
    }

    window.addEventListener("popstate", followHistory, true);
    window.addEventListener("keydown", useKeyboard);
    const unsubscribe = subscribeToMotionPreference(onPreferenceChange);
    return () => {
      window.removeEventListener("popstate", followHistory, true);
      window.removeEventListener("keydown", useKeyboard);
      unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, [begin, finish]);

  return (
    <NavigationContext.Provider value={request}>
      <div className="liquid-content" data-revealing={overlay?.phase === "reveal" ? true : undefined}
        inert={overlay ? true : undefined} style={overlay ? { paddingInlineEnd: overlay.transition.scrollbar } : undefined}>
        {t(children)}
      </div>
      {overlay && <LiquidPageTransition key={overlay.transition.key} phase={overlay.phase} accent={overlay.transition.accent} />}
    </NavigationContext.Provider>
  );
}
