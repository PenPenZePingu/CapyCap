"use client";
import { useT } from "../../lib/i18n/client";
import type { getCopy } from "../../lib/i18n/translate";


import { answerPlanningChat } from "../../lib/planning/chat-client";
import { answerWatchChat, watchCommand, type WatchChatState } from "../../lib/career/watch-client";

import { ArrowUpRight, House, LocateFixed, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { readPreference, subscribeToPreferences, usePreference } from "../../lib/preferences";
import { SettingsButton } from "../settings-panel";
import { SearchModeSwitch, type SearchMode } from "../search-mode-switch";
import { choices, fields, localFields, matchListing, optionalFields, readCriteria, refineListings,
  type Coordinates, type Criteria, type Field, type Intent, type Listing, type SearchResults } from "../../lib/housing/contract";
import { fold } from "../../lib/housing/suggestions";
import { getHousingFavorites, getWorkspace, homeAnchor, housingKey, housingStatuses as statuses, replaceHousingFavorites,
  subscribeWorkspace, type HousingFavorite as Favorite, type Workspace } from "../../lib/personal/workspace";
import { PaintedAvatar } from "../botanical-artwork";
import { Choices, HousingField, SearchButton } from "./housing-fields";
import { HousingLeads } from "./housing-leads";
import { ListingCard, listingFacts } from "./listing-card";
import { HousingWatchResults, HousingWatchSearch, useHousingWatch } from "./housing-watch";
import styles from "./housing.module.css";
import cards from "../career/career.module.css";

const storageKey = housingKey;
const changeEvent = "capycap:housing-change";
type Stored = { criteria: Criteria; favorites: Favorite[] };
const empty: Stored = { criteria: {}, favorites: [] };
const emptyResults: SearchResults = { listings: [], leads: [] };
const groups: [string, Field[]][] = [
  ["Localisation", ["country", "city", "district", "neighborhood", "area", "anchor", "reference", "radius", "commute"]],
  ["Budget", ["budget", "charges", "deposit"]],
  ["Logement", ["type", "furnished", "surface", "rooms", "equipment", "accessibility"]],
  ["Dates", ["moveIn", "duration"]],
];
const pageSize = 6;
const sorts = [
  { value: "relevance", label: "Pertinence" }, { value: "price", label: "Prix croissant" },
  { value: "price-desc", label: "Prix décroissant" }, { value: "surface", label: "Surface" },
];
const refineFields = ["budget", "surface", "furnished", "district", "neighborhood",
  "equipment", "accessibility", "available", "verifiedAccess"] as const;

function mergeCriteria(current: Criteria, patch: Criteria): Criteria {
  const changed = (field: Field) => Object.hasOwn(patch, field) &&
    fold(patch[field]?.trim() ?? "") !== fold(current[field]?.trim() ?? "");
  const clear = changed("country") ? ["city", "district", "neighborhood", "area", "anchor", "reference"] :
    changed("city") ? ["district", "neighborhood", "area", "anchor", "reference"] :
    changed("district") ? ["neighborhood"] : [];
  return { ...current, ...Object.fromEntries(clear.map((field) => [field, ""])), ...patch };
}
let lastSnapshot: string | null | undefined;
let lastWorkspace: Workspace | undefined;
let lastStored = empty;

function sameListing(a: Listing, b: Listing) {
  return a.id && b.id ? a.id === b.id : a.url === b.url;
}

function getStored(): Stored {
  try {
    const raw = localStorage.getItem(storageKey);
    const workspace = getWorkspace();
    if (raw === lastSnapshot && workspace === lastWorkspace) return lastStored;
    const parsed = raw ? JSON.parse(raw) : empty;
    lastStored = { criteria: readCriteria(parsed?.criteria) ?? {}, favorites: getHousingFavorites(workspace) };
    lastSnapshot = raw;
    lastWorkspace = workspace;
    return lastStored;
  } catch { return empty; }
}

function subscribe(callback: () => void) {
  const unsubscribe = subscribeWorkspace(callback);
  window.addEventListener(changeEvent, callback);
  return () => { unsubscribe(); window.removeEventListener(changeEvent, callback); };
}

function writeStored(stored: Stored) {
  const current = getStored();
  if (stored.favorites !== current.favorites && !replaceHousingFavorites(stored.favorites)) {
    throw new Error("Sauvegarde indisponible");
  }
  if (stored.criteria !== current.criteria) {
    const legacy = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    localStorage.setItem(storageKey, JSON.stringify({ ...legacy, criteria: stored.criteria }));
    window.dispatchEvent(new Event(changeEvent));
  }
}

async function api<T>(body: object, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/housing", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
    });
  } catch { throw new Error("La connexion au service logement a échoué. Réessaie."); }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message ?? "Le service logement est momentanément indisponible.");
  return data;
}

function explain(checks: ReturnType<typeof matchListing>["checks"], t: ReturnType<typeof getCopy>) {
  return checks.length ? checks.map(({ field, result }) =>
    t(fields[field]) + " — " + t(({ yes: "correspond", no: "hors critère", unknown: "à vérifier" })[result])).join(" · ")
    : "Les critères saisis ne peuvent pas être comparés aux informations de cette offre.";
}

function ListingMap({ listings }: { listings: Listing[] }) {
  const t = useT();
  const mapped = listings.filter(({ coordinates }) => coordinates &&
    Math.abs(coordinates.lat) <= 90 && Math.abs(coordinates.lon) <= 180);
  const [active, setActive] = useState("");
  const selected = mapped.find(({ url }) => url === active);
  if (!mapped.length) return null;
  return <details><summary>{t("Carte des annonces localisées")}</summary>
    <div className={styles.stack}>
      <p>{t("Choisis une annonce pour charger sa position publiée depuis OpenStreetMap.")}</p>
      <div className={styles.row}>{mapped.map(({ url, title }) => <button key={url} type="button" onClick={() => setActive(url)}>{t(title)}</button>)}</div>
      {selected?.coordinates && <iframe loading="lazy" title={t(selected.title)} className={styles.map} referrerPolicy="no-referrer"
        src={"https://www.openstreetmap.org/export/embed.html?" + new URLSearchParams({
          bbox: [selected.coordinates.lon - .01, selected.coordinates.lat - .01,
            selected.coordinates.lon + .01, selected.coordinates.lat + .01].join(","),
          marker: selected.coordinates.lat + "," + selected.coordinates.lon,
        })} />}
    </div>
  </details>;
}

function subscribeToWatchLink(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

export function HousingSearch() {
  const t = useT();
  const watchLink = useSyncExternalStore(subscribeToWatchLink, () => window.location.hash === "#housing-watch", () => false);
  const linkedMode = watchLink ? "watch" : "manual";
  const [searchChoice, setSearchMode] = useState<SearchMode>();
  const [resultChoice, setResultMode] = useState<SearchMode>();
  const searchMode = searchChoice ?? linkedMode;
  const resultMode = resultChoice ?? linkedMode;
  const watch = useHousingWatch();
  const stored = useSyncExternalStore(subscribe, getStored, () => empty);
  const hasFavorites = stored.favorites.length > 0;
  useEffect(() => {
    if (!hasFavorites) return;
    const focusFavorite = () => {
      try {
        const id = decodeURIComponent(window.location.hash.slice(1));
        if (id.startsWith("logement-")) document.getElementById(id)?.scrollIntoView({ block: "center" });
      } catch { /* Ignore malformed links. */ }
    };
    focusFavorite();
    window.addEventListener("hashchange", focusFavorite);
    return () => window.removeEventListener("hashchange", focusFavorite);
  }, [hasFavorites]);
  const [draft, setDraft] = useState<Criteria | null>(null);
  const criteria = draft ?? stored.criteria;
  const [searched, setSearched] = useState<Criteria | null>(null);
  const [searchAnchor, setSearchAnchor] = useState<Coordinates>();
  const [campus, setCampus] = useState<{ address: string; point: Coordinates }>();
  const [results, setResults] = useState(emptyResults);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [retry, setRetry] = useState<Criteria>();
  const [refinements, setRefinements] = useState<Criteria>({});
  const [locating, setLocating] = useState(false);
  const [consent, setConsent] = useState(false);
  const [approximate, setApproximate] = useState<{ city: string; country: string; point: Coordinates } | null>(null);
  const locationAttempt = useRef(0);
  const locationRequest = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const running = useRef(false);
  const watchChat = useRef<WatchChatState>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<{ question: string; reply: string }[]>([]);
  const [pending, setPending] = useState<Listing[]>([]);
  const [compare, setCompare] = useState<Listing[]>([]);
  const [sort, setSort] = useState("relevance");
  const [limit, setLimit] = useState(pageSize);

  const locationAllowed = usePreference("location");

  useEffect(() => subscribeToPreferences(() => {
    if (readPreference("location")) return;
    locationAttempt.current++;
    locationRequest.current?.abort();
    setLocating(false);
    setConsent(false);
    setApproximate(null);
    setDraft((draft) => draft?.anchor === choices.anchor[0] ? { ...draft, anchor: "" } : draft);
  }), []);

  const anchor = searched?.anchor === choices.anchor[0]
    ? locationAllowed && searched.city === approximate?.city ? approximate?.point : undefined
    : searchAnchor;
  const ordered = refineListings(results.listings, searched ?? {}, refinements, anchor).sort((a, b) => {
    if (sort === "price") return (a.item.price ?? Infinity) - (b.item.price ?? Infinity);
    if (sort === "price-desc") return (b.item.price ?? -Infinity) - (a.item.price ?? -Infinity);
    if (sort === "surface") return (b.item.surface ?? -1) - (a.item.surface ?? -1);
    return b.match.score - a.match.score;
  });
  const visible = ordered.slice(0, limit);
  const hasFilters = Object.values(refinements).some(Boolean);

  function update(field: Field, value: string) {
    setDraft((previous) => mergeCriteria(previous ?? stored.criteria, { [field]: value }));
    if (field === "city" || field === "country" || field === "anchor") setApproximate(null);
    if (Object.hasOwn(refinements, field)) setRefinements((previous) => ({ ...previous, [field]: value }));
    if (field === "district") setRefinements((previous) =>
      previous.neighborhood ? { ...previous, neighborhood: "" } : previous);
  }

  function applyFilters(patch: Criteria) {
    setRefinements((previous) => {
      const next = { ...previous, ...patch };
      if (Object.hasOwn(patch, "district") && !Object.hasOwn(patch, "neighborhood")) next.neighborhood = "";
      return next;
    });
    setDraft((previous) => mergeCriteria(previous ?? stored.criteria, patch));
    setLimit(pageSize);
  }

  function clearFilters() {
    setDraft((previous) => {
      const next = { ...(previous ?? stored.criteria) };
      for (const field of localFields) {
        if (Object.hasOwn(refinements, field) && (next[field] ?? "") === refinements[field]) next[field] = searched?.[field] ?? "";
      }
      return next;
    });
    setRefinements({});
    setLimit(pageSize);
  }

  function save(listings: Listing[]) {
    try {
      const current = getStored();
      const favorites = [...current.favorites];
      for (const listing of listings) {
        if (favorites.some((favorite) => sameListing(favorite.listing, listing))) continue;
        const snapshot = { ...listing };
        delete snapshot.coordinates;
        favorites.push({ listing: snapshot, status: "À contacter", rating: 0 });
      }
      writeStored({ ...current, favorites });
      setNotice(listings.length === 1 ? "Cette annonce figure dans tes favoris." : "Ces annonces figurent dans tes favoris.");
      setPending([]);
    } catch { setError("Le navigateur n’a pas pu enregistrer les favoris."); }
  }

  function changeFavorite(url: string, patch: Partial<Favorite> | null) {
    try {
      const current = getStored();
      writeStored({ ...current, favorites: current.favorites.flatMap((item) =>
        item.listing.url !== url ? [item] : patch ? [{ ...item, ...patch }] : []) });
    } catch { setError("Le navigateur n’a pas pu mettre à jour les favoris."); }
  }

  const isFavorite = (item: Listing) => stored.favorites.some(({ listing }) => sameListing(listing, item));
  function toggleFavorite(item: Listing) {
    const favorite = stored.favorites.find(({ listing }) => sameListing(listing, item));
    if (favorite) changeFavorite(favorite.listing.url, null);
    else save([item]);
  }

  async function search(input: Criteria) {
    const validated = readCriteria(input);
    if (!validated) throw new Error("Vérifie les critères et les valeurs du formulaire.");
    if (!validated.city && !validated.area) throw new Error("Indique une ville ou une zone géographique.");
    if (!readPreference("location") && validated.anchor === choices.anchor[0]) delete validated.anchor;
    setResultMode("manual");
    setSearching(true);
    setRetry(undefined);
    try {
      const data = await api<SearchResults>({ action: "search", criteria: validated });
      const point = validated.anchor === choices.anchor[1] && validated.reference === campus?.address ? campus?.point : undefined;
      setSearchAnchor(point);
      setSearched(validated);
      setResults(data);
      setRefinements((previous) => Object.fromEntries(localFields
        .filter((field) => validated[field] && (previous[field] === validated[field] ||
          field === "exactRooms" || field === "available" || field === "verifiedAccess"))
        .map((field) => [field, validated[field]])));
      setLimit(pageSize);
      return data;
    } catch (problem) {
      setRetry(validated);
      throw problem;
    } finally { setSearching(false); }
  }

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try { await action(); }
    catch (problem) { setError(problem instanceof Error ? problem.message : "La demande a échoué."); }
    finally { running.current = false; setBusy(false); }
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const command = question.trim();
    if (!command) return;
    await run(async () => {
      const planning = !watchCommand(command) && await answerPlanningChat(command, { locale: t.locale });
      if (planning) {
        setQuestion("");
        setTurns((old) => [...old.slice(-7), { question: command, reply: planning.text }]);
        return;
      }
      const watchReply = await answerWatchChat(command, watchChat.current, { kind: "housing",
        housing: criteria.anchor === choices.anchor[0] ? {} : readCriteria(criteria) ?? {} });
      if (watchReply) {
        if (watchReply.startsWith("Veille logement activée")) {
          setSearchMode("watch");
          setResultMode("watch");
        }
        setQuestion("");
        setTurns((old) => [...old.slice(-7), { question: command, reply: watchReply }]);
        return;
      }
      const current = readCriteria(criteria);
      if (!current) throw new Error("Corrige les critères invalides du formulaire avant d’utiliser le chat.");
      const intent = await api<Intent>({ action: "interpret", question: command, criteria: current });
      const targets = intent.positions.flatMap((position) => visible[position - 1] ?? []);
      const selected = targets.map(({ item }) => item);
      let reply: string;
      switch (intent.action) {
        case "explain":
          reply = selected.length && searched ? targets.map(({ item, match }) => item.title + " — " + explain(match.checks, t)).join("\n")
            : "Indique le numéro d’une annonce visible.";
          break;
        case "save":
          if (selected.length && selected.length === intent.positions.length) {
            setPending(selected);
            reply = "Confirme l’ajout aux favoris ci-dessous.";
          } else reply = "Indique le numéro des annonces visibles à garder.";
          break;
        case "locate":
          setSearchMode("manual");
          if (readPreference("location")) setConsent(true);
          reply = readPreference("location")
            ? "Autorise la localisation dans le formulaire ou saisis une ville."
            : "Active la localisation dans les paramètres de CappyCap ou saisis une ville.";
          break;
        case "filter":
        case "search": {
          const next = readCriteria(mergeCriteria(current, intent.patch));
          if (!next) throw new Error("Cappy n’a pas pu valider les nouveaux critères.");
          const localPatch = Object.keys(intent.patch).every((field) => (localFields as readonly string[]).includes(field));
          if (intent.action === "filter" && searched && localPatch) {
            setResultMode("manual");
            applyFilters(intent.patch);
            reply = "J’ai mis à jour les filtres des annonces déjà trouvées.";
            break;
          }
          setSearchMode("manual");
          setDraft(next);
          if (next.city !== approximate?.city || next.anchor !== choices.anchor[0]) setApproximate(null);
          if (!next.city && !next.area) {
            reply = "J’ai mis à jour le formulaire. Quelle ville ou zone veux-tu explorer ?";
            break;
          }
          // Keep the form update if the downstream search is unavailable.
          try {
            await search(next);
            reply = "J’ai appliqué tes critères. Les résultats sont affichés sous le formulaire.";
          } catch (problem) {
            reply = "J’ai appliqué tes critères au formulaire. " + (problem instanceof Error ? problem.message : "La recherche a échoué.");
          }
          if (next.commute) reply += " Les temps de trajet restent à vérifier.";
          break;
        }
        default:
          reply = "Précise une ville, un critère à modifier ou le numéro d’une annonce. Indique une date ou un mois pour l’emménagement.";
      }
      setQuestion("");
      setTurns((old) => [...old.slice(-7), { question: command, reply }]);
    });
  }

  function clearLocation() {
    locationAttempt.current++;
    locationRequest.current?.abort();
    setLocating(false);
    setConsent(false);
    if (!approximate) return;
    setDraft({ ...criteria, city: criteria.city === approximate.city ? "" : criteria.city,
      country: criteria.country === approximate.country ? "" : criteria.country,
      anchor: criteria.anchor === choices.anchor[0] ? "" : criteria.anchor });
    setApproximate(null);
    setSearched(null);
    setSearchAnchor(undefined);
    setResults(emptyResults);
    setRefinements({});
    setRetry(undefined);
  }

  function locate() {
    if (!readPreference("location")) return;
    setConsent(false);
    setError("");
    if (!navigator.geolocation) { setError("La géolocalisation est indisponible. Saisis une ville."); return; }
    const id = ++locationAttempt.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (id !== locationAttempt.current || !readPreference("location")) return;
      const request = new AbortController();
      locationRequest.current = request;
      try {
        const point = { lat: Number(coords.latitude.toFixed(2)), lon: Number(coords.longitude.toFixed(2)) };
        const location = await api<{ city: string; country: string }>({ action: "locate", consent: true, ...point }, request.signal);
        if (id !== locationAttempt.current || !readPreference("location")) return;
        setApproximate({ ...location, point });
        setDraft((previous) => ({ ...(previous ?? stored.criteria), ...location,
          district: "", neighborhood: "", area: "", anchor: choices.anchor[0], radius: previous?.radius || criteria.radius || "5" }));
        setNotice("Ville approximative trouvée. Vérifie le formulaire puis lance la recherche.");
      } catch (problem) {
        if (id === locationAttempt.current) setError((problem instanceof Error ? problem.message : "Localisation indisponible.") + " Tu peux saisir une ville.");
      } finally {
        if (locationRequest.current === request) locationRequest.current = null;
        if (id === locationAttempt.current) setLocating(false);
      }
    }, () => {
      if (id !== locationAttempt.current || !readPreference("location")) return;
      setLocating(false);
      setError("Localisation refusée ou indisponible. Tu peux saisir une ville.");
    }, { enableHighAccuracy: false, timeout: 9000, maximumAge: 5 * 60_000 });
  }

  function storeCriteria() {
    const validated = readCriteria(criteria);
    if (!validated) { setError("Vérifie les critères avant de les enregistrer."); return; }
    if (validated.anchor === choices.anchor[0]) {
      delete validated.city;
      delete validated.country;
      delete validated.anchor;
    }
    try {
      writeStored({ ...getStored(), criteria: validated });
      setNotice("Préférences enregistrées sur ce navigateur.");
    } catch { setError("Le navigateur n’a pas pu enregistrer les préférences."); }
  }

  const flexible = new Set(criteria.preferred?.split(",") ?? []);
  function toggleComparison(item: Listing) {
    if (compare.some((listing) => sameListing(listing, item))) setCompare((old) => old.filter((listing) => !sameListing(listing, item)));
    else if (compare.length < 3) setCompare((old) => [...old, item]);
    else setNotice("Retire une offre du comparatif pour en ajouter une autre.");
  }
  return <div className={styles.workspace}>
    <div className={styles.messages} aria-live="polite">
      {notice && <p>{t(notice)}</p>}{error && <p role="alert">{t(error)}</p>}
      {retry && <button type="button" disabled={busy || locating}
        onClick={() => void run(async () => { await search(retry); })}>{t("Réessayer la recherche")}</button>}
    </div>
    <div className={styles.columns}>
      <section className={styles.searchPanel} aria-labelledby="housing-form-title">
        <div className={styles.panelHeader}>
          <span className={styles.panelIcon}><House size={25} aria-hidden="true" /></span>
          <h2 id="housing-form-title">{t("Recherche de logement")}</h2>
        </div>
        <SearchModeSwitch label={t("Mode de recherche")} value={searchMode} onChange={setSearchMode} />
        {searchMode === "watch" ? <HousingWatchSearch watch={watch} initial={criteria.anchor === choices.anchor[0] ? {} : criteria}
          showResults={() => setResultMode("watch")} /> : <form ref={form} onSubmit={(event) => {
          event.preventDefault();
          if (!busy && !locating) void run(async () => { await search(criteria); });
        }}>
          <fieldset disabled={busy || locating} className={styles.stack}>
            {groups.map(([group, groupFields], index) => index === 0 ?
              <fieldset key={group}><legend>{t(group)}</legend><div className={styles.formGrid}>
                {groupFields.map((field) => <HousingField key={field} field={field} criteria={criteria} onChange={(value) => update(field, value)} />)}
              </div></fieldset> :
              <details key={group} open={index <= 2 ? true : undefined}><summary>{t(group)}</summary><div className={styles.formGrid}>
                {groupFields.map((field) => <HousingField key={field} field={field} criteria={criteria} onChange={(value) => update(field, value)} />)}
              </div></details>)}
            <details><summary>{t("Préférences flexibles")}</summary><div className={styles.formGrid}>
              <p>{t("Coche les critères flexibles. Les autres servent à écarter les incompatibilités confirmées.")}</p>
              {optionalFields.filter((field) => criteria[field]).map((field) =>
                <label key={field} className={styles.check}><input type="checkbox" checked={flexible.has(field)} onChange={(event) => {
                  if (event.target.checked) flexible.add(field); else flexible.delete(field);
                  update("preferred", [...flexible].join(","));
                }} /> {t(fields[field])}</label>)}
            </div></details>
            <SearchButton searching={searching} disabled={busy || locating} />
            <div className={styles.row}>
              {locationAllowed
                ? <button type="button" onClick={() => setConsent(true)}><LocateFixed size={17} aria-hidden="true" />{t(" Rechercher près de moi")}</button>
                : <SettingsButton label={t("Régler la localisation")} />}
              <button type="button" onClick={storeCriteria}>{t("Enregistrer mes préférences")}</button>
            </div>
          </fieldset>
          {locationAllowed && consent && <div className={styles.note} role="group" aria-label={t("Autorisation de localisation")}>
            <p>{t("Veux-tu que j’utilise ta localisation approximative pour chercher des logements près de toi ? CapyCap arrondit ta position dans le navigateur et la transmet à l’IGN pour trouver ta commune en France. Tavily reçoit le nom de la commune quand tu recherches. Groq le reçoit si tu utilises le chat. Tu peux aussi saisir une ville.")}</p>
            <div className={styles.row}>
              <button type="button" onClick={locate}>{t("Autoriser ma localisation")}</button>
              <button type="button" onClick={() => {
                setConsent(false);
                form.current?.querySelector<HTMLInputElement>('input[name="city"]')?.focus();
              }}>{t("Non merci, saisir une ville")}</button>
            </div>
          </div>}
          {locating && <p role="status">{t("Recherche de ta commune…")}</p>}
          {(approximate || locating) && <button type="button" onClick={clearLocation}>{t("Effacer ma localisation")}</button>}
          {criteria.anchor === choices.anchor[1] && criteria.reference?.trim() && <div className={styles.note}>
            <p>{t("CapyCap peut envoyer l’adresse de ton point de référence à l’IGN pour vérifier le rayon à vol d’oiseau. Indique le numéro, la rue et le code postal.")}</p>
            <button disabled={busy || locating} type="button" onClick={() => void run(async () => {
              const address = criteria.reference?.trim();
              if (!address) return;
              const point = await api<Coordinates>({ action: "reference", consent: true, reference: address });
              setCampus({ address, point });
              setNotice("Point de référence confirmé. Lance la recherche pour appliquer le rayon.");
            })}>{t("Autoriser la vérification de l’adresse")}</button>
          </div>}
          {(criteria.radius || criteria.reference || criteria.commute) && <p>{t("Le rayon est calculé à vol d’oiseau lorsque les deux points sont connus. Les temps de trajet restent à vérifier.")}</p>}
        </form>}
      </section>
      <section className={styles.chatPanel} aria-labelledby="housing-chat-title">
        <div className={styles.panelHeader}>
          <PaintedAvatar scene="logement" />
          <h2 id="housing-chat-title">{t("Parle logement avec Cappy")}</h2>
        </div>
        <p>{t("Décris ta recherche, change ton budget ou demande pourquoi une annonce te correspond.")}</p>
        <div className={styles.transcript} aria-live="polite">{turns.map((turn, index) => <div className={styles.note} key={index}>
          <p><strong>{t("Toi")}</strong> — {t(turn.question)}</p><p><strong>Cappy</strong> — {t(turn.reply)}</p>
        </div>)}</div>
        <form onSubmit={ask}>
          <label>{t("Ton message")}<textarea maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)} /></label>
          <button className={styles.primary} disabled={busy || locating || !question.trim()} type="submit">{t("Envoyer à Cappy")}</button>
        </form>
        {pending.length > 0 && <div className={styles.note}>
          <p>{t("Ajouter aux favoris")}</p><ul>{pending.map((item) => <li key={item.url}>{item.title}</li>)}</ul>
          <div className={styles.row}>
            <button type="button" onClick={() => save(pending)}>{t("Confirmer")}</button>
            <button type="button" onClick={() => setPending([])}>{t("Annuler")}</button>
          </div>
        </div>}
      </section>
    </div>
    <section className={styles.resultsPanel} id="housing-watch" aria-labelledby="housing-results-title"
      aria-busy={resultMode === "manual" ? searching : watch.busy}>
      <div className={styles.resultsHeader}>
        <h2 id="housing-results-title">{t("Résultats logement")}</h2>
        <SearchModeSwitch label={t("Source des résultats")} value={resultMode} onChange={setResultMode} />
      </div>
      {resultMode === "watch" ? <HousingWatchResults watch={watch} favorite={isFavorite}
        compared={(item) => compare.some((listing) => sameListing(listing, item))}
        toggleFavorite={toggleFavorite} toggleCompare={toggleComparison} /> : searched ? <>
      <div className={styles.resultsHeader}>
        <h3>{t(searched.city || searched.area)}</h3>
        <p className={styles.counter} role="status">{t(ordered.length)}{t(" annonce")}{t(ordered.length !== 1 ? "s" : "")}</p>
      </div>
      <div className={styles.refiners} aria-label={t("Filtres des annonces trouvées")}>
        <div className={styles.panelHeader}>
          <SlidersHorizontal size={20} aria-hidden="true" />
          <h3>{t("Affiner les annonces trouvées")}</h3>
        </div>
        <fieldset disabled={busy || locating} className={styles.stack}>
          <HousingField field="exactRooms" criteria={refinements} onChange={(value) => applyFilters({ exactRooms: value })} local />
          <details><summary>{t("Budget, quartier et autres filtres")}</summary>
            <div className={styles.filterGrid}>
              {refineFields.map((field) => <HousingField key={field} field={field}
                criteria={{ ...searched, ...refinements, [field]: refinements[field] ?? "" }}
                onChange={(value) => applyFilters({ [field]: value })} local />)}
            </div>
          </details>
          <Choices label={t("Trier par")} value={sort} onChange={setSort} options={sorts} noClear />
          <div className={styles.row}>
            <button type="button" disabled={!hasFilters} onClick={clearFilters}>{t("Effacer les filtres")}</button>
            <button className={styles.primary} type="button" onClick={() => void run(async () => { await search(criteria); })}>{t("Relancer la recherche Web ")}<ArrowUpRight size={16} aria-hidden="true" />
            </button>
          </div>
        </fieldset>
      </div>
      {visible.length > 0 && <div className={styles.stack}>
        <details><summary>{t("Comment les annonces sont classées")}</summary><p>{t("Le tri privilégie les critères impératifs confirmés, puis les préférences flexibles. Les filtres locaux gardent uniquement les annonces dont les critères filtrés sont confirmés.")}</p></details>
        <div className={cards.gallery} aria-label={t("Galerie des annonces")}>{visible.map(({ item, match }, index) => {
          const favorite = stored.favorites.find(({ listing }) => sameListing(listing, item));
          const compared = compare.some((listing) => sameListing(listing, item));
          const quality = match.unknown ? "Informations à vérifier" : match.checks.every(({ result }) => result === "yes") ?
            "Correspondance élevée" : "Correspondance partielle";
          return <ListingCard key={item.id ?? item.url} listing={item} position={index + 1} favorite={Boolean(favorite)} compared={compared}
            quality={quality} explanation={explain(match.checks, t)}
            onFavorite={() => favorite ? changeFavorite(favorite.listing.url, null) : save([item])}
            onCompare={() => toggleComparison(item)} />;
        })}</div>
        {limit < ordered.length && <button type="button" onClick={() => setLimit((value) => value + pageSize)}>{t("Voir plus")}</button>}
        <ListingMap listings={visible.map(({ item }) => item)} />
      </div>}
      <HousingLeads leads={results.leads} headingId="housing-leads-title" favorite={isFavorite} toggleFavorite={toggleFavorite} />
      </> : <p>{t("Lance une recherche manuelle pour afficher ses résultats ici.")}</p>}
    </section>
    {compare.length > 0 && <section className="module-card" aria-labelledby="housing-compare-title">
      <h2 id="housing-compare-title">{t("Comparer les logements (")}{t(compare.length)}/3)</h2>
      <div className={styles.table}><table>
        <thead><tr><th scope="col">{t("Critère")}</th>{compare.map((item) => <th key={item.url} scope="col">
          {item.title} <button type="button" onClick={() => setCompare((old) => old.filter((listing) => !sameListing(listing, item)))}>{t("Retirer")}</button>
        </th>)}</tr></thead>
        <tbody>{listingFacts(compare[0], t.formatLocale).map(([name], index) => <tr key={name}><th scope="row">{t(name)}</th>
          {compare.map((item) => <td key={item.url}>{t(listingFacts(item, t.formatLocale)[index][1])}</td>)}</tr>)}</tbody>
      </table></div>
    </section>}
    <section className="module-card" aria-labelledby="housing-favorites-title">
      <h2 id="housing-favorites-title">{t("Mes logements favoris")}</h2>
      <p>{t("Favoris et préférences sont enregistrés sur ce navigateur. Retrouve tes logements aussi sur l’accueil.")}</p>
      {Object.keys(stored.criteria).length > 0 && <details><summary>{t("Mes préférences enregistrées")}</summary>
        <div className={styles.stack}>
          <dl>{Object.entries(stored.criteria).filter(([field]) => field !== "preferred").map(([field, value]) =>
            <div key={field} style={{ display: "contents" }}><dt>{t(fields[field as Field])}</dt><dd>{t(value)}</dd></div>)}</dl>
          <div className={styles.row}>
            <button disabled={busy || locating} type="button" onClick={() => void run(async () => {
              clearLocation(); setDraft(stored.criteria); await search(stored.criteria);
            })}>{t("Relancer la recherche")}</button>
            <button type="button" onClick={() => {
              try { writeStored({ ...getStored(), criteria: {} }); setNotice("Préférences enregistrées effacées."); }
              catch { setError("Le navigateur n’a pas pu effacer les préférences."); }
            }}>{t("Effacer les préférences")}</button>
          </div>
        </div>
      </details>}
      {stored.favorites.length === 0 && <p>{t("Tu n’as encore aucun logement favori.")}</p>}
      <div className={styles.cards}>{stored.favorites.map(({ listing, status, rating }) =>
        <article id={homeAnchor(listing)} className={styles.note + " " + styles.stack} key={listing.url}>
          <h3>{listing.title}</h3>
          <a href={listing.url} target="_blank" rel="noopener noreferrer">{t(listing.leadKind ? "Ouvrir la piste" : "Voir l’annonce")} · {t(listing.source)}</a>
          <Choices label={t("Suivi")} value={status} noClear options={statuses.map((value) => ({ label: value, value }))}
            onChange={(value) => changeFavorite(listing.url, { status: value as Favorite["status"] })} />
          <Choices label={t("Note")} value={String(rating)} noClear
            options={[0, 1, 2, 3, 4, 5].map((value) => ({ label: value ? value + "/5" : "Sans note", value: String(value) }))}
            onChange={(value) => changeFavorite(listing.url, { rating: Number(value) })} />
          <button type="button" onClick={() => changeFavorite(listing.url, null)}>{t("Retirer ce favori")}</button>
        </article>)}</div>
    </section>
  </div>;
}
