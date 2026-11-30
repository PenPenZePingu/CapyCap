"use client";
import { useT } from "../../lib/i18n/client";


import { useEffect, useRef, useState } from "react";
import type { CareerCriteria, Opportunity } from "../../lib/career/contract";
import { confirmedFacts } from "../../lib/career/document";
import { matchOpportunity } from "../../lib/career/matching";
import { watchApi, watchEvent, WatchRequestError } from "../../lib/career/watch-client";
import { isWatchFrequency, watchFrequencies, watchFrequencyLabel, type WatchView } from "../../lib/career/watch-contract";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { favoriteKey, saveOpportunity, setFavorite } from "../../lib/personal/workspace";
import { SettingsButton } from "../settings-panel";
import { OpportunityCard } from "./opportunity-card";
import { SearchFields } from "./search-fields";
import { OpportunityMap } from "./opportunity-map";
import styles from "./career.module.css";

const dateLabel = (date: number, locale: string) => new Date(date).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
const summarize = (value: string) => value.replace(/\bhttps?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\+?\d[\d .()-]{8,}\d/gi, "").trim();
const cleaned = (criteria: CareerCriteria) => Object.fromEntries(Object.entries(criteria).filter(([, value]) => value !== "")) as CareerCriteria;

export function useCareerWatch(enabled: boolean) {
  const [view, setView] = useState<WatchView>();
  const [unlocked, setUnlocked] = useState(false);
  const [locked, setLocked] = useState(false);
  const [problem, setProblem] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [offset, setOffset] = useState(0);
  const saving = useRef(false);
  const current = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let controller: AbortController | undefined;
    function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      void watchApi<WatchView>(undefined, "", request.signal).then((result) => {
        if (request.signal.aborted) return;
        setView(result);
        setOffset(result.offers.length);
        setUnlocked(true);
        setLocked(false);
        setProblem("");
      }).catch((error) => {
        if (!request.signal.aborted) {
          setUnlocked(false);
          setLocked(error instanceof WatchRequestError && error.status === 401);
          setProblem(error instanceof Error ? error.message : "Impossible de charger la veille.");
        }
      });
    }
    refresh();
    window.addEventListener(watchEvent, refresh);
    return () => { controller?.abort(); window.removeEventListener(watchEvent, refresh); };
  }, [enabled]);

  useEffect(() => () => current.current?.abort(), []);

  async function mutate(task: (signal: AbortSignal) => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setProblem("");
    setMessage("");
    try { await task(controller.signal); }
    catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof WatchRequestError && error.status === 401) { setUnlocked(false); setLocked(true); }
        setProblem(error instanceof Error ? error.message : "L’action a échoué.");
      }
    } finally {
      saving.current = false;
      current.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function searchNow(signal: AbortSignal) {
    const result = await watchApi<WatchView & { outcome: string }>({ action: "run" }, "", signal);
    setView(result);
    setOffset(result.offers.length);
    if (result.outcome === "busy" || result.outcome === "early") setMessage("Une recherche est en cours ou vient d’être effectuée.");
    window.dispatchEvent(new Event(watchEvent));
  }

  function activate(next: CareerCriteria, mode: "criteria" | "profile") {
    void mutate(async (signal) => {
      const updated = await watchApi<WatchView>({ action: "start", mode, criteria: cleaned(next) }, "", signal);
      setView(updated);
      setOffset(updated.offers.length);
      window.dispatchEvent(new Event(watchEvent));
      await searchNow(signal);
    });
  }

  const seen = () => void mutate(async (signal) => {
    const updated = await watchApi<WatchView>({ action: "seen", snapshot: view?.snapshot }, "", signal);
    setView(updated);
    setOffset(updated.offers.length);
    window.dispatchEvent(new Event(watchEvent));
  });

  async function deactivate() {
    current.current?.abort();
    setStopping(true);
    setProblem("");
    try {
      const updated = await watchApi<WatchView>({ action: "stop" });
      setView(updated);
      setOffset(updated.offers.length);
      setMessage("Veille arrêtée. Les offres restent ici.");
      window.dispatchEvent(new Event(watchEvent));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Impossible d’arrêter la veille.");
    } finally { setStopping(false); setBusy(false); }
  }

  return { view, unlocked, locked, problem, message, busy, stopping, offset, setView, setOffset, setMessage, mutate, searchNow, activate, seen, deactivate };
}

type Watch = ReturnType<typeof useCareerWatch>;

function WatchStatus({ watch }: { watch: Watch }) {
  const t = useT();
  if (watch.locked) return <div className={styles.stack}>
    <p>{t("Ouvre ta session propriétaire pour utiliser la veille.")}</p>
    <SettingsButton label={t("Ouvrir les paramètres pour déverrouiller la veille")} />
  </div>;
  if (watch.problem) return <p role="alert">{t(watch.problem)}</p>;
  if (!watch.view) return <p role="status">{t("Chargement de la veille…")}</p>;
  if (watch.message) return <p role="status">{t(watch.message)}</p>;
  return null;
}

export function CareerWatchSearch({ watch, initialCriteria, showResults }: {
  watch: Watch; initialCriteria: CareerCriteria; showResults: () => void;
}) {
  const t = useT();
  const { view, unlocked, busy, stopping, setView, setOffset, setMessage, mutate, searchNow, activate, deactivate } = watch;
  const workspace = useWorkspace();
  const [draft, setCriteria] = useState<CareerCriteria>();
  const criteria = draft ?? view?.criteria ?? initialCriteria;
  const [modeChoice, setMode] = useState<"criteria" | "profile">();
  const mode = modeChoice ?? view?.mode ?? "criteria";
  const [text, setText] = useState("");
  const [includeProfile, setIncludeProfile] = useState(true);
  const [cv, setCv] = useState("");
  const [consent, setConsent] = useState(false);

  const cvs = Object.values(workspace.documents).filter(({ kind }) => kind === "cv");
  const evidence = summarize([
    ...(includeProfile ? confirmedFacts(workspace.profile).map(({ text }) => text) : []),
    ...(cv && workspace.documents[cv] ? workspace.documents[cv].draft.sections
      .filter(({ title }) => title.trim() && !/contact|coordonn|identit/i.test(title)).map(({ title, body }) => title + "\n" + body) : []),
  ].join("\n")).slice(0, 6500);

  function start(next: CareerCriteria) {
    showResults();
    activate(next, mode);
  }

  if (!unlocked || !view) return <WatchStatus watch={watch} />;
  return <div className={styles.stack}>
      <WatchStatus watch={watch} />
      <label className={styles.check}><input type="checkbox" checked={view.active} disabled={stopping || (busy && !view.active)}
        onChange={(event) => {
          if (event.target.checked) start(criteria);
          else void deactivate();
        }} />{t(" Activer la veille stages et emplois")}</label>
      <label>{t("Fréquence de la veille")}<select value={view.frequency} disabled={busy || stopping} onChange={(event) => {
        const frequency = Number(event.target.value);
        if (!isWatchFrequency(frequency)) return;
        void mutate(async (signal) => {
          const updated = await watchApi<WatchView>({ action: "frequency", frequency }, "", signal);
          setView(updated);
          setOffset(updated.offers.length);
          setMessage("Fréquence enregistrée.");
          window.dispatchEvent(new Event(watchEvent));
        });
      }}>
        {watchFrequencies.map((frequency) => <option key={frequency} value={frequency}>
          {t(frequency === 60 ? "Toutes les heures" : `Toutes les ${watchFrequencyLabel(frequency)}`)}
        </option>)}
      </select></label>
      <p>{t(view.active ? "Veille active" : "Veille en pause")}{t(" · Fréquence prévue ")}{t(watchFrequencyLabel(view.frequency))}.</p>
      {view.active && view.configured && view.nextAt > 0 && <p>{t("Prochaine recherche prévue le ")}{t(dateLabel(view.nextAt, t.formatLocale))}.</p>}
      {!view.configured && <p>{t("Le déclencheur automatique reste à configurer. Tu peux déjà utiliser « Chercher maintenant ».")}</p>}
      {view.configured && view.active && !view.runs.some((run) => run.mode === "scheduled") &&
        <p>{t("En attente de la première recherche automatique confirmée.")}</p>}
      {view.active && <button type="button" disabled={busy} onClick={() => { showResults(); void mutate(searchNow); }}>{t("Chercher maintenant")}</button>}
      <details open={!view.active}>
        <summary>{t("Configurer ce que Cappy recherche")}</summary>
        <label>{t("Comment veux-tu que je cherche ?")}<select value={mode} disabled={busy} onChange={(event) => { setMode(event.target.value as typeof mode); setConsent(false); }}>
            <option value="criteria">{t("J’ai des critères précis")}</option>
            <option value="profile">{t("Propose-moi des offres adaptées à mon profil")}</option>
          </select>
        </label>
        {mode === "profile" && <>
          <label className={styles.check}><input type="checkbox" checked={includeProfile} disabled={busy}
            onChange={(event) => { setIncludeProfile(event.target.checked); setConsent(false); }} />{t(" Utiliser mon profil professionnel enregistré")}</label>
          <label>{t("CV déjà enregistré")}<select value={cv} disabled={busy} onChange={(event) => { setCv(event.target.value); setConsent(false); }}>
            <option value="">{t("Aucun CV ajouté")}</option>
            {cvs.map((document) => <option key={document.id} value={document.id}>{t(document.draft.title)}</option>)}
          </select></label>
        </>}
        <label>{t(mode === "profile" ? "Précisions sur mon parcours ou mes préférences" : "Décris à Cappy ce que tu cherches")}
          <textarea value={text} disabled={busy} maxLength={1500} onChange={(event) => { setText(event.target.value); setConsent(false); }}
            placeholder={t("Par exemple, un stage en analyse de données, en France ou en Belgique.")} />
        </label>
        <label className={styles.check}><input type="checkbox" checked={consent} disabled={busy} onChange={(event) => setConsent(event.target.checked)} />{t("J’autorise Groq à proposer des critères à partir des informations choisies.")}</label>
        <button type="button" disabled={busy || !consent || !(text.trim() || (mode === "profile" && evidence))}
          onClick={() => void mutate(async (signal) => {
            const next = await watchApi<{ criteria: CareerCriteria }>({ action: "suggest", mode, consent, text: summarize(text), evidence }, "", signal);
            setCriteria(next.criteria);
            setMessage("Critères proposés. Relis-les avant d’activer la veille.");
          })}>{t("Cappy, propose des critères")}</button>
        <SearchFields criteria={criteria} set={setCriteria} search={start} busy={busy}
          submitLabel={view.active ? "Appliquer les critères à la veille" : "Enregistrer et activer la veille"} busyLabel="Mise à jour…" />
      </details>
  </div>;
}

export function CareerWatchResults({ watch, select, showStatus }: {
  watch: Watch; select: (offer: Opportunity) => void; showStatus: boolean;
}) {
  const t = useT();
  const workspace = useWorkspace();
  const { view, unlocked, busy, offset, setView, setOffset, mutate, seen } = watch;
  if (!unlocked || !view) return showStatus ? <WatchStatus watch={watch} /> : null;
  return <div className={styles.stack}>
      {showStatus && <WatchStatus watch={watch} />}
      <h3>{t("Offres trouvées par la veille")}</h3>
      {view.unread > 0 && <button type="button" disabled={busy} onClick={seen}>{t("Marquer les nouvelles offres comme vues")}</button>}
      {view.unread === 0 && view.unreadRuns > 0 && <button type="button" disabled={busy} onClick={seen}>{t("Marquer l’activité comme vue")}</button>}
      {(view.runs.length > 0 || view.offers.length > 0) && <OpportunityMap offers={view.offers.map(({ offer }) => offer)} />}
      {!view.offers.length ? <p>{t("La veille n’a encore enregistré aucune offre vérifiée.")}</p> : <div className={styles.gallery}>
        {view.offers.map(({ offer, criteria: matched }, index) => {
          const favorite = Object.hasOwn(workspace.favorites, favoriteKey("career", offer.id));
          return <OpportunityCard key={offer.id} offer={offer} index={index + 1} favorite={favorite}
            match={matchOpportunity(offer, matched, workspace.profile)} select={() => select(offer)}
            toggle={() => { if (favorite) setFavorite("career", offer.id, false); else saveOpportunity(offer); }} />;
        })}
      </div>}
      {view.offers.length > 0 && view.offers.length < view.offerCount && <button type="button" disabled={busy}
        onClick={() => void mutate(async (signal) => {
          const page = await watchApi<WatchView>(undefined, "?offset=" + Math.max(view.offers.length, offset), signal);
          const offers = [...new Map([...view.offers, ...page.offers].map((item) => [item.offer.id, item])).values()];
          setView({ ...page, offers });
          setOffset(Math.max(view.offers.length, offset) + page.offers.length);
        })}>{t("Voir les offres précédentes")}</button>}
      {view.runs.length > 0 && <details><summary>{t("Activité récente de Cappy")}</summary>
        <ul>{view.runs.map(({ at, found, added, notice, mode }) => <li key={at}>
          {t(dateLabel(at, t.formatLocale))} · {t(mode === "scheduled" ? "Recherche automatique" : "Recherche manuelle")} · {t(found)}{t(" offres vérifiées, ")}{t(added)}{t(" nouvelles ")}{notice && <p>{t(notice)}</p>}
        </li>)}</ul>
      </details>}
  </div>;
}
