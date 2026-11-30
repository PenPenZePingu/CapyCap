"use client";

import { useT } from "../../lib/i18n/client";
import { CalendarDays, Search, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { watchApi, watchEvent, WatchRequestError, answerWatchChat, watchCommand, type WatchChatState } from "../../lib/career/watch-client";
import { defaultWatchFrequency, watchFrequencies, watchFrequencyLabel, type WatchFrequency, type WatchView } from "../../lib/career/watch-contract";
import { setEventFlag } from "../../lib/events/attendance";
import { eventCriteriaFromChat, EventRequestError, readEventResults, searchEventList } from "../../lib/events/client";
import { eventTypes, readEventCriteria, type EventCriteria, type EventListing, type EventResults } from "../../lib/events/contract";
import { answerPlanningChat } from "../../lib/planning/chat-client";
import { eventDates, eventDraft, planningId, type PlanningDraft } from "../../lib/planning/contract";
import { PlanningDialog } from "../planning/planning-dialog";
import { updateSupport, useStudentSupport } from "../../lib/student-support/store";
import { SearchModeSwitch, type SearchMode } from "../search-mode-switch";
import { SettingsButton } from "../settings-panel";
import styles from "../career/career.module.css";
import eventStyles from "./events.module.css";
import { EventCard } from "./event-card";

const empty: EventCriteria = { city: "" };
type EventWatch = WatchView<EventCriteria, EventListing>;

function Fields({ value, onChange, disabled }: { value: EventCriteria; onChange: (value: EventCriteria) => void; disabled?: boolean }) {
  const t = useT();
  return <fieldset className={styles.fields} disabled={disabled}>
    <label>{t("Ville")}<input required maxLength={100} value={value.city} placeholder={t("Ex. Lyon")}
      onChange={(e) => onChange({ ...value, city: e.target.value })} /></label>
    <label>{t("Type d’événement")}<select value={value.type ?? ""} onChange={(e) => onChange({ ...value, type: eventTypes.find((item) => item === e.target.value) })}>
      <option value="">{t("Tous les types")}</option>{eventTypes.map((item) => <option key={item} value={item}>{t(item)}</option>)}
    </select></label>
    <label>{t("À partir du")}<input type="date" value={value.from ?? ""} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
    <label>{t("Jusqu’au")}<input type="date" min={value.from || undefined} value={value.to ?? ""} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
    <label>{t("Prix maximum (€)")}<input inputMode="decimal" value={value.maxPrice ?? ""} placeholder={t("0 pour gratuit")}
      onChange={(e) => onChange({ ...value, maxPrice: e.target.value })} /></label>
    <label>{t("Mots-clés")}<input maxLength={120} value={value.keywords ?? ""} placeholder={t("Ex. jazz, running...")}
      onChange={(e) => onChange({ ...value, keywords: e.target.value })} /></label>
  </fieldset>;
}

function failureMessage(error: unknown) {
  return error instanceof Error ? error.message : "La demande a échoué. Réessaie dans un instant.";
}

export function EventsWorkspace() {
  const t = useT();
  const { events, planning } = useStudentSupport();
  const [planningEvent, setPlanningEvent] = useState<EventListing>();
  const [searchMode, setSearchMode] = useState<SearchMode>("manual");
  const [resultMode, setResultMode] = useState<SearchMode>("manual");
  const [manual, setManual] = useState<EventCriteria>(empty);
  const [watchCriteria, setWatchCriteria] = useState<EventCriteria>(empty);
  const [result, setResult] = useState<EventResults>();
  const [watch, setWatch] = useState<EventWatch>();
  const [watchProblem, setWatchProblem] = useState<{ message: string; locked: boolean }>();
  const [frequency, setFrequency] = useState<WatchFrequency>(defaultWatchFrequency);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const pendingQuestion = useRef("");
  const watchChat = useRef<WatchChatState>({});
  const settingsLoaded = useRef(false);
  const activeRequest = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const params = new URLSearchParams(location.search);
      if (params.get("mode") === "veille") { setSearchMode("watch"); setResultMode("watch"); }
      const snapshot = readEventResults();
      if (snapshot) { setManual(snapshot.criteria); setResult(snapshot); }
    });
    return () => {
      cancelAnimationFrame(frame);
      activeRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (searchMode !== "watch" && resultMode !== "watch") return;
    let controller: AbortController | undefined;
    function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      void watchApi<EventWatch>(undefined, "", signal, "events").then((view) => {
        if (signal.aborted) return;
        setWatch(view);
        setWatchProblem(undefined);
        setFrequency(view.frequency);
        if (!settingsLoaded.current && view.criteria) setWatchCriteria(view.criteria);
        settingsLoaded.current = true;
      }).catch((error: unknown) => {
        if (!signal.aborted) setWatchProblem({ message: failureMessage(error), locked: error instanceof WatchRequestError && error.status === 401 });
      });
    }
    refresh();
    window.addEventListener(watchEvent, refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      controller?.abort();
      window.removeEventListener(watchEvent, refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [searchMode, resultMode]);

  useEffect(() => {
    if (!savedNotice) return;
    const timeout = setTimeout(() => setSavedNotice(""), 3500);
    return () => clearTimeout(timeout);
  }, [savedNotice]);

  async function run(label: string, work: (signal: AbortSignal) => Promise<void>) {
    if (activeRequest.current) return;
    const request = new AbortController();
    activeRequest.current = request;
    setBusy(label);
    setMessage("");
    try { await work(request.signal); }
    catch (error) { if (!request.signal.aborted) setMessage(failureMessage(error)); }
    finally {
      activeRequest.current = undefined;
      if (!request.signal.aborted) setBusy("");
    }
  }

  async function search(criteria: EventCriteria, signal: AbortSignal) {
    setResultMode("manual");
    setResult(await searchEventList(criteria, signal));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const criteria = readEventCriteria(searchMode === "manual" ? manual : watchCriteria);
    if (!criteria) { setMessage(t("Vérifie la ville, la période et le prix maximum.")); return; }
    if (searchMode === "manual") void run("search", (signal) => search(criteria, signal));
    else {
      setWatchCriteria(criteria);
      mutateWatch({ action: "start", criteria, frequency });
    }
  }

  function mutateWatch(action: object) {
    void run("watch", async (signal) => {
      const view = await watchApi<EventWatch & { outcome?: string }>(action, "", signal, "events");
      setWatch(view);
      setFrequency(view.frequency);
      window.dispatchEvent(new Event(watchEvent));
      if (view.outcome) setResultMode("watch");
      if (view.outcome === "busy" || view.outcome === "early") setMessage(t("Une recherche est déjà en cours ou vient de se terminer."));
      if (view.outcome === "done") setMessage(view.runs[0]?.notice ?? "Recherche terminée.");
    });
  }

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question.trim()) return;
    const text = question.trim();
    setQuestion("");
    setReply("");
    void run("chat", async (signal) => {
      const planning = !watchCommand(text) && await answerPlanningChat(text, { signal, locale: t.locale });
      if (planning) { setReply(planning.text); return; }
      const watchReply = await answerWatchChat(text, watchChat.current, { kind: "events", events: watchCriteria.city ? watchCriteria : manual, signal });
      if (watchReply) {
        setReply(watchReply);
        if (/^Veille événements (?:activée|désactivée)/.test(watchReply)) {
          settingsLoaded.current = false;
          const current = await watchApi<EventWatch>(undefined, "", signal, "events");
          setWatch(current);
          if (current.criteria) setWatchCriteria(current.criteria);
          setFrequency(current.frequency);
          settingsLoaded.current = true;
          setSearchMode("watch");
          setResultMode("watch");
        }
        return;
      }
      if (/^(?:annule|laisse tomber|non merci)[.!\s]*$/i.test(text)) {
        pendingQuestion.current = "";
        setReply(t("D’accord, j’arrête cette recherche."));
        return;
      }
      const combined = [pendingQuestion.current, text].filter(Boolean).join(". ").slice(-1500);
      pendingQuestion.current = "";
      let criteria: EventCriteria;
      try { criteria = await eventCriteriaFromChat(combined, manual.city ? manual : undefined, signal); }
      catch (error) {
        if (error instanceof EventRequestError && error.status === 400) {
          pendingQuestion.current = combined;
          setReply(error.message);
          return;
        }
        throw error;
      }
      setManual(criteria);
      setSearchMode("manual");
      await search(criteria, signal);
      setReply(t("J’ai lancé la recherche avec tes critères. Les événements sont dans Résultats."));
    });
  }

  function changeSaved(listing: EventListing, flag: "favorite" | "attending", value: boolean) {
    if (flag === "attending" && value) { setPlanningEvent(listing); return; }
    let budgetRemoved = false;
    const saved = updateSupport((state) => {
      const next = setEventFlag(state, listing, flag, value);
      budgetRemoved = next.entries.length < state.entries.length;
      if (flag !== "attending") return next;
      const remaining = { ...next.planning };
      delete remaining[planningId(listing.id)];
      return { ...next, planning: remaining };
    });
    setSavedNotice(!saved ? "Impossible d’enregistrer la modification." :
      flag === "attending" ? budgetRemoved ? "Participation, créneau et dépense prévue retirés." : "Participation retirée du planning." :
      value ? "Événement ajouté aux favoris." : "Événement retiré des favoris.");
  }

  function saveParticipation(listing: EventListing, fields: PlanningDraft) {
    const id = planningId(listing.id);
    const dates = planning[id]?.event?.dates ?? eventDates(listing);
    let added = false;
    const saved = updateSupport((state) => {
      const priorDate = state.planning[id]?.startDate ?? state.events[listing.id]?.listing.start;
      const next = state.events[listing.id]?.attending
        ? state : setEventFlag(state, listing, "attending", true, fields.startDate);
      added = next.entries.length > state.entries.length;
      return {
        ...next,
        planning: { ...next.planning, [id]: { ...fields, id, event: { id: listing.id, dates } } },
        entries: next.entries.map((entry) => entry.id === id && entry.planned && entry.date === priorDate
          ? { ...entry, date: fields.startDate } : entry),
      };
    });
    if (saved) {
      setPlanningEvent(undefined);
      setSavedNotice(added ? "Créneau ajouté au planning et billet ajouté au budget." : "Créneau enregistré dans ton planning.");
    }
    return saved;
  }

  function loadMore() {
    void run("watch", async (signal) => {
      const count = watch?.offers.length ?? 0;
      const page = await watchApi<EventWatch>(undefined, "?offset=" + count, signal, "events");
      const loaded = new Map((watch?.offers ?? []).map((item) => [item.offer.id, item]));
      for (const item of page.offers) loaded.set(item.offer.id, item);
      setWatch({ ...page, offers: [...loaded.values()] });
    });
  }

  const displayed = resultMode === "manual" ? result?.listings ?? [] : watch?.offers.map(({ offer }) => offer) ?? [];
  const stored = Object.values(events).sort((a, b) => a.listing.start.localeCompare(b.listing.start));
  return <div className={styles.root}>
    <section className={styles.panel} id="events-search" aria-labelledby="events-search-title">
      <div className={styles.header}><Search size={24} aria-hidden="true" /><h2 id="events-search-title">{t("Explorer les événements")}</h2></div>
      <SearchModeSwitch label={t("Mode de recherche d’événements")} value={searchMode} onChange={setSearchMode} />
      {searchMode === "watch" && <>
        {watchProblem && <p>{t(watchProblem.message)}</p>}
        {watchProblem?.locked && <SettingsButton label={t("Ouvrir ma session propriétaire")} />}
        {watch && <div className={styles.row}>
          <label className={styles.check}><input type="checkbox" disabled={Boolean(busy)}
            checked={watch.active} onChange={(e) => {
              if (!e.target.checked) mutateWatch({ action: "stop" });
              else {
                const criteria = readEventCriteria(watchCriteria);
                if (!criteria) { setMessage(t("Renseigne ta ville et tes critères pour activer la veille.")); return; }
                mutateWatch({ action: "start", criteria, frequency });
              }
            }} /> {t("Veille active")}</label>
          <button type="button" onClick={() => {
            const criteria = readEventCriteria(watchCriteria);
            if (!criteria) { setMessage(t("Vérifie les critères de la veille.")); return; }
            mutateWatch({ action: "run", criteria });
          }} disabled={Boolean(busy) || !watch.active}>{t("Chercher maintenant")}</button>
        </div>}
        {watch && !watch.configured && <p>{t("Les recherches automatiques nécessitent le déclencheur serveur. Tu peux lancer une recherche ici.")}</p>}
      </>}
      <form onSubmit={submit}>
        <Fields value={searchMode === "manual" ? manual : watchCriteria}
          onChange={searchMode === "manual" ? setManual : setWatchCriteria} disabled={Boolean(busy)} />
        {searchMode === "watch" && <label>{t("Fréquence")}<select value={frequency} disabled={Boolean(busy)} onChange={(e) => {
          const chosen = watchFrequencies.find((item) => item === Number(e.target.value));
          if (!chosen) return;
          setFrequency(chosen);
          if (watch?.active) mutateWatch({ action: "frequency", frequency: chosen });
        }}>
          {watchFrequencies.map((item) => <option key={item} value={item}>{t("Toutes les")} {watchFrequencyLabel(item)}</option>)}
        </select></label>}
        <div className={styles.row}>
          <button className={styles.primary} type="submit" disabled={Boolean(busy) || (searchMode === "watch" && !watch)}>
            {searchMode === "manual" ? t("Rechercher") : watch?.active ? t("Appliquer les critères") : t("Activer la veille")}
          </button>
          {searchMode === "watch" && manual.city && <button type="button" onClick={() => setWatchCriteria(manual)}>{t("Reprendre les critères manuels")}</button>}
        </div>
      </form>
      {busy && <p role="status">{busy === "search" ? t("Cappy cherche des événements…") : t("Cappy traite ta demande…")}</p>}
      {message && <p role="status">{t(message)}</p>}
      <form className={styles.chat} onSubmit={ask}>
        <div className={styles.header}><Sparkles size={21} aria-hidden="true" /><h3>{t("Parle événements avec Cappy")}</h3></div>
        <label>{t("Ton message")}<textarea value={question} maxLength={1500} onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("Ex. Trouve des concerts gratuits à Lyon ce week-end.")} /></label>
        <div className={styles.row}><button type="submit" disabled={Boolean(busy) || !question.trim()}>{t("Envoyer à Cappy")}</button></div>
        {reply && <p role="status">{t(reply)}</p>}
      </form>
    </section>
    <section className={styles.panel} id="events-results" aria-labelledby="events-results-title">
      <div className={styles.header}><CalendarDays size={23} aria-hidden="true" /><h2 id="events-results-title">{t("Résultats")}</h2>
        <span className={styles.counter}>{displayed.length} {t(displayed.length === 1 ? "événement" : "événements")}</span></div>
      <SearchModeSwitch label={t("Source des résultats d’événements")} value={resultMode} onChange={setResultMode} />
      {resultMode === "manual" && result && <p>{result.criteria.city}{result.notice ? " · " + t(result.notice) : ""}</p>}
      {resultMode === "watch" && watchProblem && <p>{t(watchProblem.message)}</p>}
      {resultMode === "watch" && Boolean(watch?.unreadRuns) && <div className={styles.row}>
        <button type="button" disabled={Boolean(busy)} onClick={() => mutateWatch({ action: "seen", snapshot: watch?.snapshot })}>{t("Marquer l’activité comme vue")}</button>
      </div>}
      {displayed.length > 0 ? <div className={styles.gallery}>
        {displayed.map((item) => <EventCard key={item.id} item={item} saved={events[item.id]} slot={planning[planningId(item.id)]} onChange={changeSaved} onPlan={setPlanningEvent} />)}
      </div> : !watchProblem || resultMode === "manual" ? <p>{resultMode === "manual"
        ? result ? t("Aucun événement confirmé pour ces critères.") : t("Lance une recherche pour afficher les événements.")
        : busy ? t("Recherche de la veille en cours…")
          : t(watch?.runs[0]?.notice ?? (watch?.runs.length ? "La dernière recherche n’a confirmé aucun événement."
            : watch?.active ? "La veille attend sa première recherche. Clique sur « Chercher maintenant »."
              : "Active la veille pour lancer une première recherche."))}</p> : null}
      {resultMode === "watch" && watch && watch.offers.length < watch.offerCount &&
        <button type="button" disabled={Boolean(busy)} onClick={loadMore}>{t("Voir plus de résultats")}</button>}
      {resultMode === "watch" && Boolean(watch?.runs.length) && <details><summary>{t("Activité récente")}</summary>
        <ul>{watch?.runs.map((item) => <li key={item.at}>{new Date(item.at).toLocaleString(t.formatLocale)} · {item.mode === "manual" ? t("Manuelle") : t("Automatique")} · {item.added} {t("ajouté(s)")}
          {item.notice && " · " + t(item.notice)}</li>)}</ul>
      </details>}
    </section>
    <section className={styles.panel} id="events-saved" aria-labelledby="events-saved-title">
      <h2 id="events-saved-title">{t("Mes favoris et participations")}</h2>
      {stored.length ? <div className={styles.gallery}>
        {stored.map((item) => <EventCard key={item.listing.id} item={item.listing} saved={item} slot={planning[planningId(item.listing.id)]} onChange={changeSaved} onPlan={setPlanningEvent} anchor />)}
      </div> : <p>{t("Les événements que tu enregistres ou auxquels tu comptes participer apparaissent ici.")}</p>}
    </section>
    {planningEvent && <PlanningDialog
      initial={planning[planningId(planningEvent.id)] ?? eventDraft(planningEvent)}
      dates={planning[planningId(planningEvent.id)]?.event?.dates ?? eventDates(planningEvent)}
      heading={t("Ajouter l’événement au planning")} lockDetails
      onSave={(fields) => saveParticipation(planningEvent, fields)} onCancel={() => setPlanningEvent(undefined)} />}
    <div role="status" className={eventStyles.feedback}>{t(savedNotice)}</div>
  </div>;
}
