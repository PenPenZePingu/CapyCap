"use client";

import { useEffect, useState } from "react";
import { watchApi, watchEvent, WatchRequestError } from "../../lib/career/watch-client";
import { watchHref, type WatchView } from "../../lib/career/watch-contract";
import { PaintedAvatar } from "../botanical-artwork";
import { SettingsButton } from "../settings-panel";
import styles from "./career.module.css";

export function WatchSummary() {
  const [view, setView] = useState<WatchView>();
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let current: AbortController | undefined;
    function refresh() {
      if (document.visibilityState === "hidden") return;
      current?.abort();
      const controller = new AbortController();
      current = controller;
      void watchApi<WatchView>(undefined, "?summary=1", controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) { setView(result); setLocked(false); }
        })
        .catch((error) => {
          if (!controller.signal.aborted) {
            setView(undefined);
            setLocked(error instanceof WatchRequestError && error.status === 401);
          }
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
      <h2 id="home-watch-title">Ta veille avec Cappy</h2>
      <p>Ouvre ta session propriétaire dans Paramètres → Applications connectées → Canva pour consulter ton récapitulatif privé.</p>
      <SettingsButton label="Ouvrir les paramètres" />
    </div>
  </section>;
  if (!view || (!view.active && !view.runs.length && !view.offerCount)) return null;
  const latest = view.runs[0];
  return <section className={styles.root} aria-labelledby="home-watch-title">
    <div className={styles.panel}>
      <div className={styles.header}><PaintedAvatar scene="emploi" /><h2 id="home-watch-title">Ta veille avec Cappy</h2></div>
      {view.unreadRuns > 0 ? <p>J’ai lancé {view.unreadRuns} recherche{view.unreadRuns > 1 ? "s" : ""} depuis ta dernière lecture et ajouté {view.unread} offre{view.unread > 1 ? "s" : ""}.</p> :
        <p>{view.active ? "Ta veille est active." : "Ta veille est en pause."} {view.offerCount > 0 && `${view.offerCount} offres restent consultables.`}</p>}
      {view.offers.some(({ discovered }) => discovered > view.seen) &&
        <ul>{view.offers.filter(({ discovered }) => discovered > view.seen).map(({ offer }) => <li key={offer.id}>{offer.title} · {offer.employer}</li>)}</ul>}
      {latest?.notice && <p>{latest.notice}</p>}
      <a className={styles.action} href={watchHref}>Voir les offres et l’activité</a>
    </div>
  </section>;
}
