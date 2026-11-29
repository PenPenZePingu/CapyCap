import { isRecord } from "../cappy-chat/contract";
import { careerStatuses, httpsUrl, profileFields } from "../career/contract";
import { isoDate } from "../career/dates";
import { deletePdf, downloadBlob, loadPdf, putPdf } from "./pdf";
import { canvaDocumentUrl, getWorkspace, housingStatuses, updateWorkspace, type Workspace } from "./workspace";

function strings(input: unknown, max = 80) {
  return Array.isArray(input) && input.length <= max && input.every((item) => typeof item === "string");
}

function deadline(input: unknown) {
  return input === undefined || (isRecord(input) && ["source", "manual"].includes(String(input.origin)) &&
    (input.date === undefined || (typeof input.date === "string" && isoDate(input.date))) &&
    (input.time === undefined || (typeof input.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.time))) &&
    (input.zone === undefined || typeof input.zone === "string") && (input.evidence === undefined || typeof input.evidence === "string") &&
    (input.url === undefined || !!httpsUrl(input.url)));
}

function draft(input: unknown) {
  return isRecord(input) && typeof input.title === "string" && typeof input.motivation === "string" &&
    ["fr", "en"].includes(String(input.language)) && ["compact", "classic"].includes(String(input.template)) &&
    ["direct", "formal"].includes(String(input.tone)) && Array.isArray(input.sections) && input.sections.length <= 100 &&
    input.sections.every((item: unknown) => isRecord(item) && typeof item.title === "string" && typeof item.body === "string");
}

function validBackup(input: unknown): input is { format: string; workspace: Workspace; pdfs: Record<string, string> } {
  if (!isRecord(input) || input.format !== "capycap-personal-1" || !isRecord(input.workspace) || !isRecord(input.pdfs)) return false;
  const state = input.workspace;
  const { homes, applications, tasks, favorites, profile, documents } = state;
  if (state.version !== 1 || !isRecord(homes) || !isRecord(applications) || !isRecord(tasks) ||
      !isRecord(favorites) || !isRecord(profile) || !isRecord(documents)) return false;
  if ([homes, applications, tasks, favorites, profile, documents].some((map) => Object.keys(map).length > 1500 ||
      Object.keys(map).some((id) => ["constructor", "prototype", "__proto__"].includes(id)))) return false;
  for (const [id, item] of Object.entries(applications)) {
    if (!isRecord(item) || item.id !== id || !isRecord(item.offer) || item.offer.id !== id || !httpsUrl(item.offer.url) ||
        !strings([item.created, item.notes, item.offer.title, item.offer.employer, item.offer.source, item.offer.description, item.offer.retrieved]) ||
        !(careerStatuses as readonly unknown[]).includes(item.status) || !strings(item.offer.missions) || !strings(item.offer.skills) ||
        !deadline(item.offer.deadline) || !deadline(item.due) || !deadline(item.interview) ||
        !Array.isArray(item.offer.requirements) || !item.offer.requirements.every((rule: unknown) =>
          isRecord(rule) && typeof rule.title === "string" && typeof rule.evidence === "string")) return false;
  }
  for (const item of Object.values(homes)) {
    if (!isRecord(item) || !isRecord(item.listing) || !httpsUrl(item.listing.url) ||
        !strings([item.listing.title, item.listing.location, item.listing.source, item.listing.retrieved]) ||
        !(housingStatuses as readonly unknown[]).includes(item.status) || !Number.isInteger(item.rating)) return false;
  }
  for (const [id, task] of Object.entries(tasks)) {
    if (!isRecord(task) || task.id !== id || (typeof task.applicationId !== "string" || !Object.hasOwn(applications, task.applicationId)) || typeof task.done !== "boolean" ||
        !strings([task.title, task.description, task.created, task.updated]) || !deadline(task.due) ||
        !["source", "cappy", "manual"].includes(String(task.origin)) || !["Normale", "Haute"].includes(String(task.priority))) return false;
  }
  for (const item of Object.values(favorites)) {
    if (!isRecord(item) || typeof item.id !== "string" || !(
      item.kind === "housing" && Object.hasOwn(homes, item.id) ||
      item.kind === "career" && Object.hasOwn(applications, item.id) ||
      item.kind === "task" && Object.hasOwn(tasks, item.id))) return false;
  }
  if (!Object.entries(profile).every(([field, value]) => Object.hasOwn(profileFields, field) && typeof value === "string")) return false;
  for (const [id, doc] of Object.entries(documents)) {
    if (!isRecord(doc) || doc.id !== id || typeof doc.applicationId !== "string" ||
        !(Object.hasOwn(applications, doc.applicationId) || (doc.applicationId === "" && doc.source === "canva" && doc.kind === "cv")) ||
        !["cv", "letter"].includes(String(doc.kind)) || !draft(doc.draft) || !strings([doc.created, doc.updated]) ||
        !Array.isArray(doc.versions) || !doc.versions.every((item: unknown) =>
          isRecord(item) && typeof item.id === "string" && /^pdf:[\da-f-]{36}$/i.test(item.id) &&
          typeof item.filename === "string" && item.filename.endsWith(".pdf") && typeof item.created === "string" && draft(item.draft) &&
          (item.canvaUrl === undefined || !!canvaDocumentUrl(item.canvaUrl)))) return false;
  }
  return Object.entries(input.pdfs).every(([id, data]) => /^pdf:[\da-f-]{36}$/i.test(id) &&
    typeof data === "string" && /^JVBERi0[A-Za-z0-9+/=]*$/.test(data));
}

function toData(pdf: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Impossible de lire un PDF de la sauvegarde."));
    reader.readAsDataURL(pdf);
  });
}

export async function exportPersonalBackup() {
  const workspace = getWorkspace(), pdfs: Record<string, string> = {};
  for (const { versions } of Object.values(workspace.documents)) {
    for (const version of versions) {
      const pdf = await loadPdf(version.id);
      if (pdf) pdfs[version.id] = await toData(pdf);
    }
  }
  downloadBlob(new Blob([JSON.stringify({ format: "capycap-personal-1", workspace, pdfs })], { type: "application/json" }), "CapyCap-sauvegarde-personnelle.json");
}

export async function importPersonalBackup(file: File) {
  if (file.size > 32 * 1024 * 1024) throw new Error("La sauvegarde dépasse 32 Mo.");
  const backup: unknown = JSON.parse(await file.text());
  if (!validBackup(backup)) throw new Error("Cette sauvegarde CapyCap est invalide.");
  const inserted: string[] = [];
  try {
    const needed = new Set(Object.values(backup.workspace.documents).flatMap((doc) => doc.versions.map(({ id }) => id)));
    for (const [id, data] of Object.entries(backup.pdfs)) {
      if (!needed.has(id) || await loadPdf(id)) continue;
      const decoded = atob(data);
      const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
      await putPdf(id, new Blob([bytes.buffer], { type: "application/pdf" }));
      inserted.push(id);
    }
    const incoming = backup.workspace;
    if (!updateWorkspace((current) => ({
      version: 1, homes: { ...incoming.homes, ...current.homes },
      applications: { ...incoming.applications, ...current.applications }, tasks: { ...incoming.tasks, ...current.tasks },
      favorites: { ...incoming.favorites, ...current.favorites }, profile: { ...incoming.profile, ...current.profile },
      documents: { ...incoming.documents, ...current.documents },
    }))) throw new Error("Impossible d’écrire les données restaurées.");
  } catch (error) {
    await Promise.allSettled(inserted.map(deletePdf));
    throw error;
  }
}
