"use client";
import { useT } from "../lib/i18n/client";


import Image from "next/image";
import { usePathname } from "next/navigation";
import { Bookmark, BriefcaseBusiness, CalendarDays, ChevronDown, Compass, FileText, House, Menu, MessageCircle, Sparkles, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { sections } from "../lib/sections";
import { SettingsButton } from "./settings-panel";
import { AnimatedLink } from "./animated-link";

const mainLinks = [
  { href: "/", text: "Accueil", icon: House },
  { href: "/#projets", text: "Mes projets", icon: Compass },
  { href: "/rubriques/mobilite", text: "Mobilité", icon: Compass },
  { href: "/rubriques/emploi", text: "Carrière", icon: BriefcaseBusiness },
  { href: "/#assistant", text: "Capy IA", icon: MessageCircle },
  { href: "/#planning", text: "Planning", icon: CalendarDays },
];

const illustratedDestinations = [
  { scene: "accueil", to: "/", title: "Accueil", icon: House, dock: "Accueil" },
  { scene: "logement", to: "/rubriques/logement", title: "Logement", icon: House, dock: "Logement" },
  { scene: "emploi", to: "/rubriques/emploi", title: "Stages et emplois", icon: BriefcaseBusiness, dock: "Emploi" },
  { scene: "candidatures", to: "/rubriques/candidatures", title: "Candidatures", icon: FileText },
  { scene: "rappels", to: "/#rappels", title: "Favoris et rappels", icon: Bookmark, dock: "Rappels" },
  { scene: "planning", to: "/#planning", title: "Mon planning", icon: CalendarDays },
  { scene: "mobilite", to: "/rubriques/mobilite", title: "Mobilité", icon: Compass },
  { scene: "projets", to: "/#projets", title: "Mes projets", icon: Sparkles, dock: "Projets" },
];

export function PaintedNavigation({ scene, dock = false }: { scene: string; dock?: boolean }) {
  const t = useT();
  const destinations = dock ? illustratedDestinations.filter((destination) => destination.dock) : illustratedDestinations;
  return <nav className={dock ? "painting-dock" : "painting-index"} aria-label={t(dock ? "Dock des univers" : "Univers peints")}>
    {destinations.map(({ scene: name, to, title, icon: Icon, dock: label }) =>
      <AnimatedLink key={name} href={to} aria-current={scene === name ? "page" : undefined}>
        <Icon size={20} aria-hidden="true" /><span>{t(dock ? label : title)}</span>
      </AnimatedLink>)}
  </nav>;
}

function Brand({ onClick }: { onClick?: () => void }) {
  const t = useT();
  return <AnimatedLink href="/" className="pop-brand" aria-label={t("CappyCap, accueil")} onClick={onClick}>
    <Image className="pop-brand-icon" src="/capy/brand/cappycap-64.png" width={40} height={40} alt="" unoptimized />
    <span>CappyCap</span>
  </AnimatedLink>;
}

function SectionLinks({ pathname, close }: { pathname: string; close: () => void }) {
  const t = useT();
  return sections.map(({ slug, menuLabel, icon: Icon }) => {
    const href = "/rubriques/" + slug;
    return (
      <AnimatedLink key={slug} href={href} className="pop-nav-link" onClick={close}
        aria-current={pathname === href ? "page" : undefined}>
        <Icon size={17} aria-hidden="true" />{t(menuLabel)}
      </AnimatedLink>
    );
  });
}

export function AnimatedNav() {
  const t = useT();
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
    const desktop = window.matchMedia("(min-width: 1024px)");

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
          <nav className="pop-desktop-nav" aria-label={t("Navigation principale")}>
            {mainLinks.map(({ href, text }) => {
              const isCurrent = href === pathname || (href === "/rubriques/emploi" && pathname === "/rubriques/candidatures");
              return (
                <AnimatedLink key={href} href={href} className="pop-nav-link"
                  aria-current={isCurrent ? "page" : undefined} onClick={closeDropdown}>{t(text)}</AnimatedLink>
              );
            })}
            <details className="pop-disclosure" ref={dropdown} onKeyDown={(event) => {
              if (event.key === "Escape") {
                closeDropdown();
                dropdown.current?.querySelector("summary")?.focus();
              }
            }}>
              <summary className="pop-nav-link">{t("Rubriques ")}<ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="pop-dropdown"><SectionLinks pathname={pathname} close={closeDropdown} /></div>
            </details>
          </nav>
          <SettingsButton iconOnly />
          <button className="pop-menu-trigger icon-button" type="button" aria-label={t("Ouvrir le menu")}
            aria-haspopup="dialog" aria-controls="menu-mobile" onClick={() => drawer.current?.showModal()}>
            <Menu size={23} aria-hidden="true" />
          </button>
        </div>
      </header>
      <dialog className="mobile-drawer" id="menu-mobile" ref={drawer} aria-label={t("Menu CappyCap")}>
        <div className="pop-drawer-heading">
          <Brand onClick={closeDrawer} />
          <button className="icon-button" type="button" aria-label={t("Fermer le menu")} onClick={closeDrawer}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <nav className="pop-mobile-nav" aria-label={t("Navigation mobile")}>
          {[mainLinks[0], mainLinks[1], mainLinks[4], mainLinks[5]].map(({ href, text, icon: Icon }) => (
            <AnimatedLink key={href} href={href} className="pop-nav-link" onClick={closeDrawer}
              aria-current={href === pathname ? "page" : undefined}>
              <Icon size={17} aria-hidden="true" />{t(text)}
            </AnimatedLink>
          ))}
          <SectionLinks pathname={pathname} close={closeDrawer} />
        </nav>
      </dialog>
    </>
  );
}
