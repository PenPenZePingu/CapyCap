"use client";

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

export function HousingWatch({ initial, favorite, compared, toggleFavorite, toggleCompare }: {
  initial: Criteria; favorite: (listing: Listing) => boolean; compared: (listing: Listing) => boolean;
  toggleFavorite: (listing: Listing) => void; toggleCompare: (listing: Listing) => void;
}) {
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
      if ("action" in action && action.action !== "run") setDraft(undefined);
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

  if (hidden) return null;
  const criteria = draft ?? view?.criteria ?? initial;
  const listings = view?.offers.flatMap(({ offer, criteria }) => "kind" in offer ? [] : [{ offer, criteria }]) ?? [];
  const leads = view?.offers.flatMap(({ offer }) => "kind" in offer ? [offer] : []) ?? [];
  return <section className={styles.resultsPanel} id="housing-watch" aria-labelledby="housing-watch-title">
    <div className={styles.resultsHeader}><h2 id="housing-watch-title">Veille logement</h2></div>
    {locked && <div className={styles.note}><p>Ouvre ta session propriétaire dans Paramètres → Applications connectées → Canva pour utiliser la veille.</p>
      <SettingsButton label="Ouvrir les paramètres" /></div>}
    {message && <p role="status">{message}</p>}
    {!locked && !view && !message && <p>Chargement de la veille…</p>}
    {view && !locked && <div className={styles.stack}>
      <label className={styles.check}><input type="checkbox" checked={view.active} disabled={busy && !view.active}
        onChange={(event) => { if (event.target.checked) void submit({ action: "start", criteria }); else void submit({ action: "stop" }, true); }} />
        Activer la veille logement</label>
      <label>Fréquence<select disabled={busy} value={view.frequency} onChange={(event) => {
        const frequency = Number(event.target.value);
        if (isWatchFrequency(frequency)) void submit({ action: "frequency", frequency });
      }}>{watchFrequencies.map((frequency) => <option value={frequency} key={frequency}>
        {frequency === 60 ? "Toutes les heures" : "Toutes les " + watchFrequencyLabel(frequency)}
      </option>)}</select></label>
      <p>{view.active ? "Veille active" : "Veille en pause"} · Fréquence {watchFrequencyLabel(view.frequency)}.</p>
      {!view.configured && <p>Le déclencheur automatique reste à configurer. Tu peux lancer une recherche manuelle.</p>}
      {view.configured && view.active && view.nextAt > 0 && <p>Prochaine recherche prévue le {new Date(view.nextAt).toLocaleString("fr-FR")}.</p>}
      {view.active && <button type="button" disabled={busy} onClick={() => void submit({ action: "run" })}>Chercher maintenant</button>}
      {view.runs[0]?.notice && <p className={styles.note} role="status">{view.runs[0].notice}</p>}
      <details open={!view.active}>
        <summary>Critères de veille logement</summary>
        <form className={styles.stack} onSubmit={(event) => { event.preventDefault(); void submit({ action: "start", criteria }); }}>
          {(initial.city || initial.area) && <button type="button" disabled={busy} onClick={() => setDraft(initial)}>
            Reprendre les critères de la recherche
          </button>}
          <fieldset className={styles.formGrid} disabled={busy}>
            {primary.map((field) => <HousingField field={field} key={field} criteria={criteria} onChange={(value) => setDraft({
              ...criteria, ...(field === "country" ? { city: "", district: "", neighborhood: "", area: "" } :
                field === "city" ? { district: "", neighborhood: "", area: "" } : {}), [field]: value,
            })} />)}
          </fieldset>
          <button className={styles.primary} type="submit" disabled={busy}>{view.active ? "Appliquer les critères à la veille" : "Enregistrer et activer la veille"}</button>
        </form>
      </details>
      {view.unreadRuns > 0 && <button type="button" disabled={busy} onClick={() => void submit({ action: "seen", snapshot: view.snapshot })}>
        Marquer l’activité comme vue
      </button>}
      {!view.offers.length && <p>La veille n’a encore enregistré aucun résultat.</p>}
      {listings.length > 0 && <><h3>Annonces vérifiées</h3><div className={cards.gallery}>
        {listings.map(({ offer, criteria }, index) => {
          const match = matchListing(offer, criteria);
          return <ListingCard key={offer.id ?? offer.url} listing={offer} position={index + 1} favorite={favorite(offer)} compared={compared(offer)}
            quality={match.unknown ? "Informations à vérifier" : "Correspondance avec les critères enregistrés"}
            explanation={match.checks.map(({ field, result }) => fields[field] + (result === "yes" ? " confirmé" : " à vérifier")).join(" · ")}
            onFavorite={() => toggleFavorite(offer)} onCompare={() => toggleCompare(offer)} />;
        })}
      </div></>}
      <HousingLeads leads={leads} headingId="housing-watch-leads-title" favorite={favorite} toggleFavorite={toggleFavorite} />
      {offset < view.offerCount && view.offers.length > 0 && <button type="button" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const page = await watchApi<View>(undefined, "?offset=" + offset, undefined, "housing");
          setView({ ...page, offers: [...new Map([...view.offers, ...page.offers].map((item) => [item.offer.url, item])).values()] });
          setOffset(offset + page.offers.length);
        } catch (error) { setMessage(error instanceof Error ? error.message : "Impossible de charger la suite."); }
        finally { setBusy(false); }
      }}>Voir les résultats précédents</button>}
      {view.runs.length > 0 && <details><summary>Activité récente</summary><ul>
        {view.runs.map((entry) => <li key={entry.at}>{new Date(entry.at).toLocaleString("fr-FR")} · {entry.mode === "scheduled" ? "Automatique" : "Manuelle"} · {entry.added} résultat{entry.added > 1 ? "s" : ""} ajouté{entry.added > 1 ? "s" : ""}{entry.notice && <p>{entry.notice}</p>}</li>)}
      </ul></details>}
    </div>}
  </section>;
}
