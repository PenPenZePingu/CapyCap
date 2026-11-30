"use client";
import { useT } from "../../lib/i18n/client";


import { useEffect, useRef, useState } from "react";
import { watchApi, watchEvent, WatchRequestError } from "../../lib/career/watch-client";
import { isWatchFrequency, watchFrequencies, watchFrequencyLabel, type WatchView } from "../../lib/career/watch-contract";
import { fields, matchListing, type Criteria, type Field, type HousingWatchResult, type Listing } from "../../lib/housing/contract";
import { SettingsButton } from "../settings-panel";
import { HousingField } from "./housing-fields";
import { HousingLeads } from "./housing-leads";
import { ListingCard } from "./listing-card";
import styles from "./housing.module.css";
import cards from "../career/career.module.css";

type View = WatchView<Criteria, HousingWatchResult>;
const primary: Field[] = ["country", "city", "area", "district", "neighborhood", "budget", "type", "furnished", "surface", "moveIn"];

export function useHousingWatch() {
  const [view, setView] = useState<View>();
  const [draft, setDraft] = useState<Criteria>();
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [message, setMessage] = useState("");
  const [offset, setOffset] = useState(0);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      const active = new AbortController();
      controller = active;
      void watchApi<View>(undefined, "", active.signal, "housing").then((result) => {
        if (!active.signal.aborted) { setView(result); setOffset(result.offers.length); setLocked(false); setHidden(false); }
      }).catch((error) => {
        if (active.signal.aborted) return;
        if (error instanceof WatchRequestError && error.status === 401) { setView(undefined); setLocked(true); }
        else if (error instanceof WatchRequestError && error.status === 404) setHidden(true);
        else setMessage(error instanceof Error ? error.message : "Impossible de charger la veille logement.");
      });
    };
    refresh();
    window.addEventListener(watchEvent, refresh);
    return () => { controller?.abort(); request.current?.abort(); window.removeEventListener(watchEvent, refresh); };
  }, []);

  async function submit(action: object, interrupt = false) {
    if (request.current && !interrupt) return;
    if (interrupt) request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const result = await watchApi<View & { outcome?: string }>(action, "", controller.signal, "housing");
      if (controller.signal.aborted) return;
      setView(result);
      setOffset(result.offers.length);
      if (result.outcome === "busy" || result.outcome === "early") setMessage("Une recherche est déjà en cours ou vient de terminer.");
      if ("action" in action && action.action === "start") setDraft(undefined);
      window.dispatchEvent(new Event(watchEvent));
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof WatchRequestError && error.status === 401) { setView(undefined); setLocked(true); }
        setMessage(error instanceof Error ? error.message : "La veille logement est indisponible.");
      }
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  async function loadMore() {
    if (!view || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const page = await watchApi<View>(undefined, "?offset=" + offset, controller.signal, "housing");
      if (controller.signal.aborted) return;
      setView({ ...page, offers: [...new Map([...view.offers, ...page.offers].map((item) => [item.offer.url, item])).values()] });
      setOffset(offset + page.offers.length);
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Impossible de charger la suite.");
    } finally {
      if (request.current === controller) { request.current = null; setBusy(false); }
    }
  }

  return { view, draft, setDraft, busy, locked, hidden, message, offset, submit, loadMore };
}

type Watch = ReturnType<typeof useHousingWatch>;

function WatchStatus({ watch }: { watch: Watch }) {
  const t = useT();
  if (watch.hidden) return <p>{t("La veille logement est disponible sur Vercel.")}</p>;
  if (watch.locked) return <div className={styles.note}>
    <p>{t("Ouvre ta session propriétaire dans Paramètres → Applications connectées → Canva pour utiliser la veille.")}</p>
    <SettingsButton label={t("Ouvrir les paramètres")} />
  </div>;
  if (watch.message) return <p role="status">{t(watch.message)}</p>;
  if (!watch.view) return <p role="status">{t("Chargement de la veille…")}</p>;
  return null;
}

export function HousingWatchSearch({ watch, initial, showResults }: { watch: Watch; initial: Criteria; showResults: () => void }) {
  const t = useT();
  const { view, draft, setDraft, busy, locked, hidden, submit } = watch;
  if (!view || locked || hidden) return <WatchStatus watch={watch} />;
  const criteria = draft ?? view.criteria ?? initial;
  return <div className={styles.stack}>
      <WatchStatus watch={watch} />
      <label className={styles.check}><input type="checkbox" checked={view.active} disabled={busy && !view.active}
        onChange={(event) => { if (event.target.checked) void submit({ action: "start", criteria }); else void submit({ action: "stop" }, true); }} />{t("Activer la veille logement")}</label>
      <label>{t("Fréquence")}<select disabled={busy} value={view.frequency} onChange={(event) => {
        const frequency = Number(event.target.value);
        if (isWatchFrequency(frequency)) void submit({ action: "frequency", frequency });
      }}>{watchFrequencies.map((frequency) => <option value={frequency} key={frequency}>
        {t(frequency === 60 ? "Toutes les heures" : "Toutes les " + watchFrequencyLabel(frequency))}
      </option>)}</select></label>
      <p>{t(view.active ? "Veille active" : "Veille en pause")}{t(" · Fréquence ")}{t(watchFrequencyLabel(view.frequency))}.</p>
      {!view.configured && <p>{t("Le déclencheur automatique reste à configurer. Tu peux lancer une recherche manuelle.")}</p>}
      {view.configured && view.active && view.nextAt > 0 && <p>{t("Prochaine recherche prévue le ")}{t(new Date(view.nextAt).toLocaleString(t.formatLocale))}.</p>}
      {view.active && <button type="button" disabled={busy} onClick={() => { showResults(); void submit({ action: "run" }); }}>{t("Chercher maintenant")}</button>}
      <details open={!view.active}>
        <summary>{t("Critères de veille logement")}</summary>
        <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); void submit({ action: "start", criteria }); }}>
          {(initial.city || initial.area) && <button type="button" disabled={busy} onClick={() => setDraft(initial)}>{t("Reprendre les critères de la recherche")}</button>}
          <fieldset className={styles.formGrid} disabled={busy}>
            {primary.map((field) => <HousingField field={field} key={field} criteria={criteria} onChange={(value) => setDraft({
              ...criteria, ...(field === "country" ? { city: "", district: "", neighborhood: "", area: "" } :
                field === "city" ? { district: "", neighborhood: "", area: "" } : {}), [field]: value,
            })} />)}
          </fieldset>
          <button className={styles.primary} type="submit" disabled={busy}>{t(view.active ? "Appliquer les critères à la veille" : "Enregistrer et activer la veille")}</button>
        </form>
      </details>
  </div>;
}

export function HousingWatchResults({ watch, favorite, compared, toggleFavorite, toggleCompare }: {
  watch: Watch; favorite: (listing: Listing) => boolean; compared: (listing: Listing) => boolean;
  toggleFavorite: (listing: Listing) => void; toggleCompare: (listing: Listing) => void;
}) {
  const t = useT();
  const { view, busy, locked, hidden, offset, submit, loadMore } = watch;
  if (!view || locked || hidden) return <WatchStatus watch={watch} />;
  const listings = view.offers.flatMap(({ offer, criteria }) => "kind" in offer ? [] : [{ offer, criteria }]);
  const leads = view.offers.flatMap(({ offer }) => "kind" in offer ? [offer] : []);
  return <div className={styles.stack}>
      <WatchStatus watch={watch} />
      {view.runs[0]?.notice && <p className={styles.note} role="status">{t(view.runs[0].notice)}</p>}
      {view.unreadRuns > 0 && <button type="button" disabled={busy} onClick={() => void submit({ action: "seen", snapshot: view.snapshot })}>{t("Marquer l’activité comme vue")}</button>}
      {!view.offers.length && <p>{t("La veille n’a encore enregistré aucun résultat.")}</p>}
      {listings.length > 0 && <><h3>{t("Annonces vérifiées")}</h3><div className={cards.gallery}>
        {listings.map(({ offer, criteria }, index) => {
          const match = matchListing(offer, criteria);
          return <ListingCard key={offer.id ?? offer.url} listing={offer} position={index + 1} favorite={favorite(offer)} compared={compared(offer)}
            quality={match.unknown ? "Informations à vérifier" : "Correspondance avec les critères enregistrés"}
            explanation={match.checks.map(({ field, result }) => fields[field] + (result === "yes" ? " confirmé" : " à vérifier")).join(" · ")}
            onFavorite={() => toggleFavorite(offer)} onCompare={() => toggleCompare(offer)} />;
        })}
      </div></>}
      <HousingLeads leads={leads} headingId="housing-watch-leads-title" favorite={favorite} toggleFavorite={toggleFavorite} />
      {offset < view.offerCount && <button type="button" disabled={busy} onClick={() => void loadMore()}>{t("Voir les résultats précédents")}</button>}
      {view.runs.length > 0 && <details><summary>{t("Activité récente")}</summary><ul>
        {view.runs.map((entry) => <li key={entry.at}>{t(new Date(entry.at).toLocaleString(t.formatLocale))} · {t(entry.mode === "scheduled" ? "Automatique" : "Manuelle")} · {t(entry.added)}{t(" résultat")}{t(entry.added > 1 ? "s" : "")}{t(" ajouté")}{t(entry.added > 1 ? "s" : "")}{entry.notice && <p>{t(entry.notice)}</p>}</li>)}
      </ul></details>}
  </div>;
}
