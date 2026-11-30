"use client";
import { useLanguage, useT } from "../lib/i18n/client";


import { ArrowLeft, ArrowRight, BriefcaseBusiness, ChevronRight, FileText, HardDrive, Heart, Mail, Palette, Settings, SlidersHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useDecorativeMotion, usePreference, writePreference, type Preference } from "../lib/preferences";

import { CanvaSettings } from "./canva-settings";
import { SettingsDocuments, SettingsFavorites } from "./settings-library";

const services = {
  gmail: {
    name: "Gmail", icon: Mail,
    purpose: "Retrouver les échanges de candidature et préparer des e-mails à la demande.",
    permissions: [
      ["Consulter les messages", "Lecture du contenu autorisé par Google.", "gmail.readonly"],
      ["Identifier les réponses aux candidatures", "Analyse à la demande des messages consultés.", "gmail.readonly"],
      ["Retrouver les échanges avec les recruteurs", "Recherche à la demande dans les messages consultés.", "gmail.readonly"],
      ["Préparer des brouillons Gmail", "Google inclut l’envoi dans le scope des brouillons. CappyCap devra bloquer l’envoi côté serveur pour ce réglage.", "gmail.compose"],
      ["Envoyer après confirmation", "Validation explicite du destinataire et du message.", "gmail.send"],
      ["Envoi autonome", "Indisponible dans cette version.", ""],
    ],
  },
  drive: {
    name: "Google Drive", icon: HardDrive,
    purpose: "Utiliser les documents sélectionnés pour tes candidatures.",
    permissions: [
      ["Sélectionner des fichiers", "Choix explicite avec Google Picker.", "drive.file"],
      ["Lire les fichiers sélectionnés", "Lecture limitée aux fichiers accessibles à CappyCap.", "drive.file"],
      ["Créer des documents", "Création à la demande.", "drive.file"],
      ["Modifier les fichiers autorisés", "Autorisation distincte dans CappyCap et confirmation des modifications importantes.", "drive.file"],
      ["Exporter ou télécharger", "Selon le type de fichier et les droits Google Drive.", "drive.file"],
    ],
  },
  canva: {
    name: "Canva", icon: Palette,
    purpose: "Créer ou ouvrir un CV dans Canva. Le générateur PDF de CappyCap reste disponible.",
    permissions: [
      ["Consulter les designs", "Lister les designs accessibles.", "design:meta:read"],
      ["Créer un design de CV", "Création via l’API Canva.", "design:content:write"],
      ["Importer du contenu", "Import d’assets compatibles.", "asset:write"],
      ["Ouvrir dans l’éditeur Canva", "Le lien d’édition est fourni pour les designs accessibles.", "design:meta:read"],
      ["Modifier librement un design par API", "Indisponible pour l’édition arbitraire. Les modifications se font dans l’éditeur Canva.", ""],
      ["Exporter en PDF", "Selon les formats disponibles pour le design.", "design:content:read"],
    ],
  },
  linkedin: {
    name: "LinkedIn", icon: BriefcaseBusiness,
    purpose: "Associer un profil et publier un contenu validé dans le périmètre autorisé par LinkedIn.",
    permissions: [
      ["Associer le profil", "Identité du compte et informations de profil exposées par OpenID Connect.", "openid · profile"],
      ["Préparer une publication", "La rédaction locale ne demande aucun accès LinkedIn.", ""],
      ["Publier après confirmation", "Publication pour le compte de l’utilisateur, avec le produit Share on LinkedIn.", "w_member_social"],
      ["Chercher des stages ou offres dans LinkedIn", "Indisponible — accès API requis. La recherche Carrière de CappyCap reste disponible.", ""],
    ],
  },
} as const;

type Service = keyof typeof services;
const settingsPages = { general: "Préférences générales", applications: "Applications connectées", favorites: "Mes favoris", documents: "Mes documents" } as const;
type Page = keyof typeof settingsPages | Service;
type OpenSettings = (trigger: HTMLButtonElement) => void;
const SettingsContext = createContext<OpenSettings | null>(null);

const preferences: ReadonlyArray<{ key: Preference; title: string; description: string }> = [
  { key: "animations", title: "Animations", description: "Mouvements décoratifs et transitions entre les rubriques. Le réglage de mouvement réduit de ton appareil reste prioritaire." },
  { key: "sounds", title: "Sons", description: "Sons d’envoi et de réponse dans le chat Cappy." },
  { key: "location", title: "Localisation", description: "Autorise l’utilisation de ta position lorsque tu le demandes. L’autorisation de ton navigateur et de ton appareil reste nécessaire. Tu peux toujours chercher par ville ou adresse." },
];

function Switch({ id, checked, onChange }: { id: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <input className="settings-switch" type="checkbox" role="switch" aria-labelledby={id}
    checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} />;
}

function PreferenceRow({ entry }: { entry: (typeof preferences)[number] }) {
  const t = useT();
  const id = useId();
  const enabled = usePreference(entry.key);
  return <label className="settings-row">
    <span><strong id={id}>{t(entry.title)}</strong><small>{t(entry.description)}</small></span>
    <Switch id={id} checked={enabled} onChange={(value) => writePreference(entry.key, value)} />
  </label>;
}

function SettingsDialog({ close, canvaOutcome }: { close: () => void; canvaOutcome?: string }) {
  const t = useT();
  const { locale, changeLocale } = useLanguage();
  const [page, setPage] = useState<Page>(canvaOutcome ? "canva" : "general");
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLElement>(null);
  const animated = useDecorativeMotion();

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    content.current?.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [page]);

  const service = Object.hasOwn(services, page) ? services[page as Service] : undefined;
  const title = service?.name ?? settingsPages[page as keyof typeof settingsPages];
  const Icon = service?.icon ?? (page === "documents" ? FileText : page === "favorites" ? Heart : undefined);

  return <motion.dialog id="cappy-settings" ref={dialog} className="settings-dialog" aria-labelledby="settings-title"
    initial={animated ? { x: "-100%" } : false} animate={{ x: 0 }} exit={animated ? { x: "-100%" } : undefined}
    transition={{ duration: animated ? .3 : 0, ease: [.23, .72, .34, 1] }}
    onCancel={(event) => { event.preventDefault(); close(); }}
    onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } }}>
    <div className="settings-layout">
      <header className="settings-header">
        <div className="settings-brand"><Settings size={22} aria-hidden="true" /><span id="settings-title">{t("Paramètres")}</span></div>
        <button type="button" className="settings-close" aria-label={t("Fermer les paramètres")} onClick={close}><X size={22} aria-hidden="true" /></button>
      </header>
      <nav className="settings-navigation" aria-label={t("Navigation des paramètres")}>
        <button type="button" aria-current={page === "general" ? "page" : undefined} onClick={() => setPage("general")}>
          <SlidersHorizontal size={19} aria-hidden="true" />{t(" Préférences")}</button>
        <button type="button" aria-current={page === "applications" || service ? "page" : undefined} onClick={() => setPage("applications")}>
          <HardDrive size={19} aria-hidden="true" />{t(" Applications connectées")}</button>
        <button type="button" aria-current={page === "favorites" ? "page" : undefined} onClick={() => setPage("favorites")}>
          <Heart size={19} aria-hidden="true" />{t(" Mes favoris")}</button>
        <button type="button" aria-current={page === "documents" ? "page" : undefined} onClick={() => setPage("documents")}>
          <FileText size={19} aria-hidden="true" />{t(" Mes documents")}</button>
      </nav>
      <section className="settings-content" ref={content} aria-labelledby="settings-section-title">
        <div className="settings-inner">
          {service && <button type="button" className="settings-back" onClick={() => setPage("applications")}>
            <ArrowLeft size={18} aria-hidden="true" />{t(" Applications connectées")}</button>}
          <h2 id="settings-section-title" ref={heading} tabIndex={-1}>{Icon && <Icon size={28} aria-hidden="true" />} {t(title)}</h2>
          {page === "favorites" && <SettingsFavorites close={close} />}
          {page === "documents" && <SettingsDocuments close={close} />}
          {page === "general" && <>
            <p className="settings-lead">{t("Tes choix s’appliquent à CappyCap sur ce navigateur.")}</p>
            <div className="settings-card">
              <label className="settings-row">
                <span><strong>{t("Langue de l’application")}</strong></span>
                <select value={locale} onChange={(event) => changeLocale(event.currentTarget.value === "fr" ? "fr" : "en")}>
                  <option value="en" lang="en">English</option>
                  <option value="fr" lang="fr">Français</option>
                </select>
              </label>
              {preferences.map((entry) => <PreferenceRow key={entry.key} entry={entry} />)}
            </div>
          </>}
          {page === "applications" && <>
            <p className="settings-lead">{t("Consulte les accès proposés pour chaque service.")}</p>
            <div className="settings-card">{Object.entries(services).map(([id, entry]) => (
              <button type="button" className="settings-row settings-service" key={id} onClick={() => setPage(id as Service)}>
                <span className="settings-service-icon"><entry.icon size={21} aria-hidden="true" /></span>
                <span><strong>{t(entry.name)}</strong><small>{t(id === "canva" ? "Accès propriétaire" : "Intégration indisponible")}</small></span>
                <ChevronRight size={19} aria-hidden="true" />
              </button>
            ))}</div>
          </>}
          {service && <>
            <p className="settings-lead">{t(service.purpose)}</p>
            {page === "canva" ? <CanvaSettings outcome={canvaOutcome} /> : <div className="settings-card settings-account">
              <div><strong>{t("Intégration indisponible")}</strong><p>{t("La connexion requiert un compte CappyCap et un stockage sécurisé des autorisations côté serveur.")}</p></div>
              <button className="settings-connect" type="button" disabled>{t("Connecter ")}<ArrowRight size={17} aria-hidden="true" /></button>
            </div>}
            {page !== "canva" && <><h3>{t("Autorisations")}</h3>
            <div className="settings-card">{service.permissions.map(([name, description, scope]) => (
              <label className="settings-row" key={name}>
                <span><strong>{t(name)}</strong><small>{t(description)}</small>{scope && <code>{t(scope)}</code>}</span>
                <input className="settings-switch" type="checkbox" role="switch" aria-label={t(name)} checked={false} disabled />
              </label>
            ))}</div></>}
          </>}
        </div>
      </section>
    </div>
  </motion.dialog>;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const animated = useDecorativeMotion();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [outcome, setOutcome] = useState<string>();

  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get("canva");
    if (!result || !["connected", "refused", "failed", "session"].includes(result)) return;
    const task = requestAnimationFrame(() => {
      url.searchParams.delete("canva");
      window.history.replaceState(window.history.state, "", url);
      setOutcome(result);
      setOpen(true);
    });
    return () => cancelAnimationFrame(task);
  }, []);

  return <SettingsContext.Provider value={(button) => { trigger.current = button; setOutcome(undefined); setOpen(true); }}>
    <div className="app-shell" data-animations={animated ? "on" : "off"}>{t(children)}</div>
    <AnimatePresence onExitComplete={() => {
      const target = trigger.current?.isConnected ? trigger.current : document.querySelector<HTMLButtonElement>(".settings-trigger");
      target?.focus({ preventScroll: true });
    }}>
      {open && <SettingsDialog close={() => setOpen(false)} canvaOutcome={outcome} />}
    </AnimatePresence>
  </SettingsContext.Provider>;
}

export function SettingsButton({ label = "Paramètres", iconOnly = false }: { label?: string; iconOnly?: boolean }) {
  const t = useT();
  const show = useContext(SettingsContext);
  return <button type="button" className={iconOnly ? "settings-trigger icon-button" : undefined} aria-label={t(label)}
    aria-haspopup="dialog" onClick={(event) => show?.(event.currentTarget)}>
    <Settings size={19} aria-hidden="true" />{!iconOnly && <> {t(label)}</>}
  </button>;
}
