import { careerStatuses, httpsUrl, type CareerProfile, type Opportunity } from "../career/contract";
import type { Deadline } from "../career/dates";
import type { Listing } from "../housing/contract";

export const workspaceKey = "capycap:personal:v1";
export const housingKey = "capycap:housing:v1";
export const housingStatuses = ["À contacter", "Contacté", "Visite prévue", "Écarté"] as const;
export type HousingFavorite = { listing: Listing; status: typeof housingStatuses[number]; rating: number };
export type Task = {
  id: string; applicationId: string; title: string; description: string; done: boolean;
  due?: Deadline; priority: "Normale" | "Haute"; origin: "source" | "cappy" | "manual";
  created: string; updated: string; role?: "send" | "cv";
};
export type Application = {
  id: string; offer: Opportunity; status: typeof careerStatuses[number]; notes: string;
  due?: Deadline; sentDate?: string; interview?: Deadline; created: string;
};
export type Favorite = { kind: "housing" | "career" | "task"; id: string; savedAt?: string };
export type DocumentKind = "cv" | "letter";
export type Draft = {
  title: string; language: "fr" | "en"; template: "compact" | "classic"; tone: "direct" | "formal"; motivation: string;
  sections: { title: string; body: string }[];
};
export type Version = { id: string; created: string; draft: Draft; filename: string; canvaUrl?: string };
export type CareerDocument = {
  id: string; kind: DocumentKind; applicationId: string; draft: Draft; created: string; updated: string; versions: Version[];
  source?: "canva";
};

export type Workspace = {
  version: 1;
  homes: Record<string, HousingFavorite>;
  applications: Record<string, Application>;
  tasks: Record<string, Task>;
  favorites: Record<string, Favorite>;
  profile: CareerProfile;
  documents: Record<string, CareerDocument>;
};

export const emptyWorkspace: Workspace = {
  version: 1, homes: {}, applications: {}, tasks: {}, favorites: {}, profile: {}, documents: {},
};

export const workspaceEvent = "capycap:personal-change";
export const workspaceErrorEvent = "capycap:personal-error";
let lastRaw: string | null | undefined, lastLegacy: string | null | undefined, lastState = emptyWorkspace;

export const favoriteKey = (kind: Favorite["kind"], id: string) => kind + ":" + id;
export const homeId = (listing: Listing) => listing.id || listing.url;
export const homeAnchor = (listing: Listing) => "logement-" + encodeURIComponent(homeId(listing));
export const dossierHref = (id: string, suffix = "") => "/rubriques/emploi?dossier=" + encodeURIComponent(id) + suffix;
export const documentHref = (id: string) => "/rubriques/emploi?onglet=documents&document=" + encodeURIComponent(id) + "#career-document-editor";

export function canvaDocumentUrl(value: unknown) {
  const url = httpsUrl(value);
  if (url && (url.hostname === "www.canva.com" || url.hostname === "canva.com")) return url.href;
}

function validHome(item: HousingFavorite) {
  return item && item.listing && httpsUrl(item.listing.url) && typeof item.listing.title === "string" &&
    typeof item.listing.location === "string" && typeof item.listing.source === "string" &&
    Number.isFinite(Date.parse(item.listing.retrieved)) && housingStatuses.includes(item.status) &&
    Number.isInteger(item.rating) && item.rating >= 0 && item.rating <= 5;
}

function migrateHomes(raw: string | null) {
  const state = { ...emptyWorkspace, homes: {}, favorites: {} } as Workspace;
  if (!raw) return state;
  try {
    const prior = JSON.parse(raw);
    if (!Array.isArray(prior?.favorites)) return state;
    for (const item of prior.favorites as HousingFavorite[]) {
      if (!validHome(item)) continue;
      const id = homeId(item.listing);
      state.homes[id] = item;
      state.favorites[favoriteKey("housing", id)] = { kind: "housing", id };
    }
  } catch { /* An unreadable legacy copy stays untouched. */ }
  return state;
}

export function getWorkspace(): Workspace {
  try {
    const raw = localStorage.getItem(workspaceKey);
    const legacy = raw === null ? localStorage.getItem(housingKey) : null;
    if (raw === lastRaw && legacy === lastLegacy) return lastState;
    const parsed = raw === null ? migrateHomes(legacy) : JSON.parse(raw);
    lastState = parsed?.version === 1 ? { ...emptyWorkspace, ...parsed } : emptyWorkspace;
    lastRaw = raw;
    lastLegacy = legacy;
    return lastState;
  } catch { return emptyWorkspace; }
}

export function subscribeWorkspace(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === workspaceKey || event.key === housingKey) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(workspaceEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(workspaceEvent, callback);
  };
}

export function updateWorkspace(update: (state: Workspace) => Workspace) {
  try {
    const state = getWorkspace();
    const updated = update(state);
    if (updated === state && localStorage.getItem(workspaceKey) !== null) return true;
    localStorage.setItem(workspaceKey, JSON.stringify(updated));
    window.dispatchEvent(new Event(workspaceEvent));
    return true;
  } catch {
    window.dispatchEvent(new Event(workspaceErrorEvent));
    return false;
  }
}

export function setFavorite(kind: Favorite["kind"], id: string, active: boolean) {
  const current = getWorkspace();
  if (active && !Object.hasOwn(kind === "task" ? current.tasks : kind === "career" ? current.applications : current.homes, id)) return false;
  return updateWorkspace((state) => {
    const key = favoriteKey(kind, id);
    if (active && (kind === "task" && !state.tasks[id] || kind === "career" && !state.applications[id] ||
        kind === "housing" && !state.homes[id])) return state;
    const favorites = { ...state.favorites };
    if (active) favorites[key] ??= { kind, id, savedAt: new Date().toISOString() };
    else delete favorites[key];
    if (kind === "housing" && !active) {
      const homes = { ...state.homes };
      delete homes[id];
      return { ...state, favorites, homes };
    }
    return { ...state, favorites };
  });
}

export function getHousingFavorites(state = getWorkspace()) {
  return Object.values(state.favorites).flatMap(({ kind, id }) => kind === "housing" && state.homes[id] ? [state.homes[id]] : []);
}

export function replaceHousingFavorites(homes: HousingFavorite[]) {
  return updateWorkspace((state) => {
    const favorites = Object.fromEntries(Object.entries(state.favorites).filter(([, value]) => value.kind !== "housing"));
    const indexed: Workspace["homes"] = {};
    for (const item of homes) {
      const id = homeId(item.listing), key = favoriteKey("housing", id);
      indexed[id] = item;
      favorites[key] = state.favorites[key] ?? { kind: "housing", id, savedAt: new Date().toISOString() };
    }
    return { ...state, favorites, homes: indexed };
  });
}

const recommended = ["Lire les missions", "Vérifier les critères d’éligibilité", "Vérifier la date limite", "Adapter mon CV",
  "Préparer ma lettre si nécessaire", "Réunir les pièces demandées", "Relire mon dossier", "Envoyer ma candidature",
  "Enregistrer la date d’envoi", "Préparer l’entretien si je reçois une invitation"];

export function saveOpportunity(offer: Opportunity) {
  return updateWorkspace((state) => {
    const id = offer.id;
    const key = favoriteKey("career", id);
    const created = new Date().toISOString();
    const favorites = { ...state.favorites, [key]: state.favorites[key] ?? { id, kind: "career" as const, savedAt: created } };
    if (state.applications[id]) return { ...state, favorites };
    const app = { id, offer, status: "Offre enregistrée" as const, notes: "", due: offer.deadline, created };
    const entries: Task[] = [...recommended.filter((title) =>
      title !== "Préparer ma lettre si nécessaire" || !offer.requirements.some(({ title }) => title.includes("lettre de motivation")))
      .map((title) => ({
        title, description: "", origin: "cappy" as const,
        role: title === "Envoyer ma candidature" ? "send" as const : title === "Adapter mon CV" ? "cv" as const : undefined,
        due: title === "Envoyer ma candidature" ? offer.deadline : undefined,
      })), ...offer.requirements.map(({ title, evidence }) => ({
        title, description: evidence, origin: "source" as const, role: undefined, due: undefined,
      }))].map((entry, index) => ({ ...entry, id: id + ":task:" + index, applicationId: id, done: false, priority: "Normale", created, updated: created }));
    return {
      ...state, favorites, applications: { ...state.applications, [id]: app },
      tasks: { ...state.tasks, ...Object.fromEntries(entries.map((task) => [task.id, task])) },
    };
  });
}

export function updateApplication(id: string, patch: Partial<Pick<Application, "status" | "notes" | "due" | "sentDate" | "interview">>) {
  return updateWorkspace((state) => {
    const app = state.applications[id];
    if (!app) return state;
    const tasks = { ...state.tasks };
    const send = Object.values(tasks).find((task) => task.applicationId === id && task.role === "send");
    if (Object.hasOwn(patch, "due") && send && JSON.stringify(send.due) === JSON.stringify(app.due)) {
      tasks[send.id] = { ...send, due: patch.due, updated: new Date().toISOString() };
    }
    return { ...state, tasks, applications: { ...state.applications, [id]: { ...app, ...patch } } };
  });
}

type TaskInput = Pick<Task, "title" | "description" | "priority" | "due">;

export function saveTask(appId: string, input: TaskInput, favorite: boolean, id = "task:" + crypto.randomUUID()) {
  if (!input.title.trim() || !Object.hasOwn(getWorkspace().applications, appId)) return false;
  return updateWorkspace((state) => {
    if (!state.applications[appId]) return state;
    const now = new Date().toISOString();
    const prior = state.tasks[id];
    const task: Task = { ...(prior ?? { id, applicationId: appId, done: false, origin: "manual", created: now }), ...input, updated: now };
    const key = favoriteKey("task", id);
    const favorites = { ...state.favorites };
    if (favorite) favorites[key] ??= { kind: "task", id, savedAt: now };
    else delete favorites[key];
    return { ...state, favorites, tasks: { ...state.tasks, [id]: task } };
  });
}

export function patchTask(id: string, patch: Partial<Pick<Task, "done" | "due">>) {
  if (!Object.hasOwn(getWorkspace().tasks, id)) return false;
  return updateWorkspace((state) => state.tasks[id] ? { ...state, tasks: { ...state.tasks,
    [id]: { ...state.tasks[id], ...patch, updated: new Date().toISOString() } } } : state);
}

export function deleteTask(id: string) {
  return updateWorkspace((state) => {
    const tasks = { ...state.tasks }, favorites = { ...state.favorites };
    delete tasks[id];
    delete favorites[favoriteKey("task", id)];
    return { ...state, tasks, favorites };
  });
}

export function saveDocument(document: CareerDocument) {
  return updateWorkspace((state) => ({ ...state, documents: { ...state.documents, [document.id]: document } }));
}

export function linkCanvaCv(applicationId: string, version: Version) {
  const id = "canva-cv:" + (applicationId || "standalone:" + version.id);
  let linked = false;
  const saved = updateWorkspace((state) => {
    if (applicationId && !Object.hasOwn(state.applications, applicationId)) return state;
    const existing = state.documents[id];
    linked = true;
    if (existing?.versions.some((item) => item.id === version.id)) return state;
    const document: CareerDocument = {
      id, applicationId, kind: "cv", source: "canva", draft: version.draft,
      created: existing?.created ?? version.created, updated: version.created, versions: [version, ...(existing?.versions ?? [])],
    };
    const tasks = { ...state.tasks };
    for (const task of Object.values(state.tasks)) {
      if (task.applicationId !== applicationId || task.done) continue;
      const isCv = task.role === "cv" || (!task.role && /^(?:adapter|préparer|faire|créer|rédiger) (?:mon|le) cv[.!]?$/i.test(task.title.trim()));
      if (isCv) tasks[task.id] = { ...task, done: true, updated: version.created };
    }
    return { ...state, tasks, documents: { ...state.documents, [id]: document } };
  });
  return saved && linked;
}
