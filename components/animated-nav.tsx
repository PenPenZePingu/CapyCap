"use client";

import { usePathname } from "next/navigation";
import { BriefcaseBusiness, ChevronDown, Compass, Flower2, House, Menu, MessageCircle, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { sections } from "../lib/sections";
import { AnimatedLink } from "./animated-link";

const mainLinks = [
  { href: "/", text: "Accueil", icon: House },
  { href: "/#projets", text: "Mes projets", icon: Compass },
  { href: "/rubriques/mobilite", text: "Mobilité", icon: Compass },
  { href: "/rubriques/emploi", text: "Carrière", icon: BriefcaseBusiness },
  { href: "/#assistant", text: "Capy IA", icon: MessageCircle },
];

function Brand({ onClick }: { onClick?: () => void }) {
  return <AnimatedLink href="/" className="pop-brand" aria-label="CappyCap, accueil" onClick={onClick}>
    <Flower2 size={23} aria-hidden="true" /> CappyCap
  </AnimatedLink>;
}

function SectionLinks({ pathname, close }: { pathname: string; close: () => void }) {
  return sections.map(({ slug, menuLabel, icon: Icon }) => {
    const href = "/rubriques/" + slug;
    return (
      <AnimatedLink key={slug} href={href} className="pop-nav-link" onClick={close}
        aria-current={pathname === href ? "page" : undefined}>
        <Icon size={17} aria-hidden="true" />{menuLabel}
      </AnimatedLink>
    );
  });
}

export function AnimatedNav() {
  const pathname = usePathname();
  const dropdown = useRef<HTMLDetailsElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);

  function closeDropdown() {
    if (dropdown.current) dropdown.current.open = false;
  }

  function closeDrawer() {
    drawer.current?.close();
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 850px)");

    function onDesktop(event: MediaQueryListEvent) {
      if (event.matches) closeDrawer();
      else closeDropdown();
    }

    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !dropdown.current?.contains(event.target)) closeDropdown();
    }

    desktop.addEventListener("change", onDesktop);
    document.addEventListener("pointerdown", outside);
    return () => {
      desktop.removeEventListener("change", onDesktop);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="pop-desktop-nav" aria-label="Navigation principale">
            {mainLinks.map(({ href, text }) => {
              const isCurrent = href === pathname || (href === "/rubriques/emploi" && pathname === "/rubriques/candidatures");
              return (
                <AnimatedLink key={href} href={href} className="pop-nav-link"
                  aria-current={isCurrent ? "page" : undefined} onClick={closeDropdown}>{text}</AnimatedLink>
              );
            })}
            <details className="pop-disclosure" ref={dropdown} onKeyDown={(event) => {
              if (event.key === "Escape") {
                closeDropdown();
                dropdown.current?.querySelector("summary")?.focus();
              }
            }}>
              <summary className="pop-nav-link">Rubriques <ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="pop-dropdown"><SectionLinks pathname={pathname} close={closeDropdown} /></div>
            </details>
          </nav>
          <button className="pop-menu-trigger icon-button" type="button" aria-label="Ouvrir le menu"
            aria-haspopup="dialog" aria-controls="menu-mobile" onClick={() => drawer.current?.showModal()}>
            <Menu size={23} aria-hidden="true" />
          </button>
        </div>
      </header>
      <dialog className="mobile-drawer" id="menu-mobile" ref={drawer} aria-label="Menu CappyCap">
        <div className="pop-drawer-heading">
          <Brand onClick={closeDrawer} />
          <button className="icon-button" type="button" aria-label="Fermer le menu" onClick={closeDrawer}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <nav className="pop-mobile-nav" aria-label="Navigation mobile">
          {[mainLinks[0], mainLinks[1], mainLinks[4]].map(({ href, text, icon: Icon }) => (
            <AnimatedLink key={href} href={href} className="pop-nav-link" onClick={closeDrawer}
              aria-current={href === pathname ? "page" : undefined}>
              <Icon size={17} aria-hidden="true" />{text}
            </AnimatedLink>
          ))}
          <SectionLinks pathname={pathname} close={closeDrawer} />
        </nav>
      </dialog>
    </>
  );
}
