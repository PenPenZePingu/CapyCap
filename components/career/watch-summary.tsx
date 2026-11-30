"use client";
import { useT } from "../../lib/i18n/client";


import { useEffect, useState } from "react";
import { watchApi, watchEvent, WatchRequestError } from "../../lib/career/watch-client";
import { housingWatchHref, watchHref, type WatchView } from "../../lib/career/watch-contract";
import type { Criteria, HousingWatchResult } from "../../lib/housing/contract";
import { eventsWatchHref, type EventCriteria, type EventListing } from "../../lib/events/contract";
import { PaintedAvatar } from "../botanical-artwork";
import { SettingsButton } from "../settings-panel";
import styles from "./career.module.css";

function Recap({ view, kind }: { view: WatchView | WatchView<Criteria, HousingWatchResult> | WatchView<EventCriteria, EventListing>; kind: "career" | "housing" | "events" }) {
  const t = useT();
  if (!view.active && !view.runs.length && !view.offerCount) return null;
  const latest = view.runs[0];
  const unit = kind === "housing" ? "résultat" : kind === "events" ? "événement" : "offre";
  return <div className={styles.tile}>
    <h3>{t(kind === "housing" ? "Logement" : kind === "events" ? "Événements" : "Stages et emplois")}</h3>
    {view.unreadRuns > 0 ? <p>{t("J’ai lancé ")}{t(view.unreadRuns)}{t(" recherche")}{t(view.unreadRuns > 1 ? "s" : "")}{t(" depuis ta dernière lecture et ajouté ")}{t(view.unread)} {t(unit)}{t(view.unread > 1 ? "s" : "")}.</p> :
      <p>{t(view.active ? "Ta veille est active." : "Ta veille est en pause.")} {t(view.offerCount > 0 && `${view.offerCount} ${unit}(s) restent consultables.`)}</p>}
    {view.offers.some(({ discovered }) => discovered > view.seen) &&
      <ul>{view.offers.filter(({ discovered }) => discovered > view.seen).map(({ offer }) => <li key={("id" in offer ? offer.id : undefined) ?? offer.url}>
        {offer.title}{t("employer" in offer ? " · " + offer.employer : "city" in offer ? " · " + offer.city : offer.location ? " · " + offer.location : "")}
        {t("kind" in offer && " · Piste à consulter")}
      </li>)}</ul>}
    {latest?.notice && <p>{t(latest.notice)}</p>}
    <a className={styles.action} href={kind === "housing" ? housingWatchHref : kind === "events" ? eventsWatchHref : watchHref}>
      {t(kind === "housing" ? "Voir les résultats logement" : kind === "events" ? "Voir les événements et l’activité" : "Voir les offres et l’activité")}
    </a>
  </div>;
}

export function WatchSummary() {
  const t = useT();
  const [view, setView] = useState<WatchView>();
  const [housing, setHousing] = useState<WatchView<Criteria, HousingWatchResult>>();
  const [events, setEvents] = useState<WatchView<EventCriteria, EventListing>>();
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let current: AbortController | undefined;
    function refresh() {
      if (document.visibilityState === "hidden") return;
      current?.abort();
      const controller = new AbortController();
      current = controller;
      void Promise.allSettled([
        watchApi<WatchView>(undefined, "?summary=1", controller.signal),
        watchApi<WatchView<Criteria, HousingWatchResult>>(undefined, "?summary=1", controller.signal, "housing"),
        watchApi<WatchView<EventCriteria, EventListing>>(undefined, "?summary=1", controller.signal, "events"),
      ]).then(([careerResult, housingResult, eventResult]) => {
        if (controller.signal.aborted) return;
        setView(careerResult.status === "fulfilled" ? careerResult.value : undefined);
        setHousing(housingResult.status === "fulfilled" ? housingResult.value : undefined);
        setEvents(eventResult.status === "fulfilled" ? eventResult.value : undefined);
        setLocked([careerResult, housingResult, eventResult].some((result) => result.status === "rejected" &&
          result.reason instanceof WatchRequestError && result.reason.status === 401));
      });
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener(watchEvent, refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener(watchEvent, refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  if (locked) return <section className={styles.root} aria-labelledby="home-watch-title">
    <div className={styles.panel}>
      <h2 id="home-watch-title">{t("Tes veilles avec Cappy")}</h2>
      <p>{t("Ouvre ta session propriétaire dans Paramètres → Applications connectées → Canva pour consulter ton récapitulatif privé.")}</p>
      <SettingsButton label={t("Ouvrir les paramètres")} />
    </div>
  </section>;
  if (![view, housing, events].some((item) => item && (item.active || item.runs.length || item.offerCount))) return null;
  return <section className={styles.root} aria-labelledby="home-watch-title">
    <div className={styles.panel}>
      <div className={styles.header}><PaintedAvatar scene="emploi" /><h2 id="home-watch-title">{t("Tes veilles avec Cappy")}</h2></div>
      <div className={styles.grid}>
        {view && <Recap view={view} kind="career" />}
        {housing && <Recap view={housing} kind="housing" />}
        {events && <Recap view={events} kind="events" />}
      </div>
    </div>
  </section>;
}
