import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { profileFields, type ProfileField } from "../career/contract";
import { CareerError } from "../career/opportunities";
import { resumeAccess } from "./connection";
import { requestedPages, resumeFilename, resumeStyles, type DesignStep, type ResumeCopy, type ResumeStyle, type ResumeVisual } from "./resume-contract";
import { makeResumeDeck } from "./resume-layout";
import { writeCanvaResume } from "./resume-writing";
import { CanvaError, digest, readPrimary, redis, seal, secret, unseal, type Config } from "./server";

type Wait = { id: string; after: number };
type Design = { id: string; editUrl?: string };
type Job = { owner: string; copy: ResumeCopy; style: ResumeStyle; visual: ResumeVisual; wait?: Wait; design?: Design; exportWait?: Wait };

const canvaApi = "https://api.canva.com/rest/v1";
const pptxMime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const ttl = 30 * 60;
const maxPdfSize = 4_000_000;
const resumeError = (message = "Données du CV invalides.") => new CanvaError(400, message);

function field(value: unknown, length: number) {
  if (typeof value !== "string" || value.length > length) throw resumeError();
  return value.trim();
}

function readStyle(value: unknown, revision: string): ResumeStyle {
  if (!isRecord(value) || !resumeStyles.some((preset) => preset === value.preset) ||
    (value.columns !== 1 && value.columns !== 2) || (value.pages !== 1 && value.pages !== 2) ||
    (value.language !== "fr" && value.language !== "en") || typeof value.ats !== "boolean" || typeof value.photo !== "boolean" ||
    !Array.isArray(value.colors) || value.colors.length > 3 ||
    !value.colors.every((color: unknown) => typeof color === "string" && /^#[\da-f]{6}$/i.test(color))) throw resumeError();
  return {
    preset: value.preset as ResumeStyle["preset"], instructions: field(value.instructions, 1800), colors: value.colors,
    columns: value.ats ? 1 : value.columns, pages: requestedPages(revision) ?? value.pages, language: value.language,
    photo: !value.ats && value.photo, ats: value.ats, target: field(value.target, 4000),
  };
}

export async function prepareResume(config: Config, session: string, body: Record<string, unknown>, signal: AbortSignal) {
  if (body.consent !== true) throw resumeError("Confirme l’envoi de ton parcours à Groq.");
  const source = field(body.source, 6500);
  const revision = field(body.revision ?? "", 1000);
  const style = readStyle(body.style, revision);
  if (revision) style.instructions = [style.instructions, "Modification demandée : " + revision].filter(Boolean).join("\n");
  if (!isRecord(body.profile)) throw resumeError();
  const submitted = body.profile;
  const profile = Object.fromEntries((Object.keys(profileFields) as ProfileField[]).flatMap((key) => {
    const value = field(submitted[key] ?? "", 1800);
    return value ? [[key, value]] : [];
  }));
  if (!source && !Object.keys(profile).length) throw resumeError("Décris ton parcours ou importe un CV.");
  const { copy, visual } = await writeCanvaResume(source, profile, style, signal).catch((error) => {
    if (error instanceof CareerError) throw new CanvaError(error.status, error.message);
    throw error;
  });
  const id = secret();
  await writeJob(config, id, { owner: digest(session), copy, style, visual });
  return { id, copy, pages: style.pages };
}

function writeJob(config: Config, id: string, job: Job) {
  return redis(config, "SET", config.namespace + "cv:" + id, seal(config, "cv:" + id, job), "EX", ttl);
}

async function loadJob(config: Config, session: string, id: string) {
  if (!/^[\w-]{43}$/.test(id)) throw resumeError();
  const value = await readPrimary(config, config.namespace + "cv:" + id);
  const job = value && unseal<Job>(config, "cv:" + id, value);
  if (!job || job.owner !== digest(session)) throw new CanvaError(404, "Ce brouillon a expiré ou appartient à une autre session.");
  return job;
}

async function withJob<T>(config: Config, session: string, id: string, action: (job: Job) => Promise<T>) {
  await loadJob(config, session, id);
  const key = config.namespace + "cv-lock:" + id, lease = secret();
  if (await redis(config, "SET", key, lease, "NX", "EX", 110) !== "OK")
    throw new CanvaError(409, "Ce CV est déjà en cours de traitement.");
  try { return await action(await loadJob(config, session, id)); }
  finally {
    await redis(config, "EVAL", "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0", 1, key, lease)
      .catch(() => undefined);
  }
}

function canvaEdit(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.origin === "https://www.canva.com" || url.origin === "https://canva.com") {
    if (!url.username && !url.password) return url.href;
  }
}

function apiError(status: number, payload: unknown) {
  const code = isRecord(payload) && typeof payload.code === "string" ? payload.code : "";
  if (status === 401) return new CanvaError(401, "Autorisation Canva expirée.");
  if (status === 402 || code === "credit_quota_exceeded") return new CanvaError(402, "Le compte Canva a épuisé ses crédits IA de génération.");
  if (status === 429) return new CanvaError(429, "Canva limite les requêtes. Réessaie plus tard.");
  if (code === "license_required") return new CanvaError(422, "Canva exige une licence pour certains éléments du CV. Demande des éléments gratuits.");
  if (status === 403) return new CanvaError(403, "Canva refuse cette opération. Vérifie les droits d’import et d’export du contenu des designs.");
  if (status === 400 || status === 422) return new CanvaError(422, "Canva refuse les données de cette opération. Vérifie les données du CV et relance la préparation.");
  return new CanvaError(502, `L’API Canva n’a pas terminé cette opération (HTTP ${status}).`);
}

async function restJob(config: Config, path: string, input?: { body: BodyInit; headers: Record<string, string> }) {
  return resumeAccess(config, async (access) => {
    const response = await fetch(canvaApi + path, {
      method: input ? "POST" : "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15_000),
      headers: { Authorization: "Bearer " + access, ...input?.headers }, body: input?.body,
    }).catch(() => { throw new CanvaError(502, "L’API Canva ne répond pas. Réessaie cette étape."); });
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) throw apiError(response.status, data);
    if (!isRecord(data) || !isRecord(data.job)) throw new CanvaError(502, "Canva n’a pas renvoyé de tâche exploitable.");
    return data.job;
  });
}

function nextWait(result: Record<string, unknown>, seconds: number): Wait | undefined {
  if (result.status === "in_progress" && typeof result.id === "string" && /^[\w-]{1,400}$/.test(result.id))
    return { id: result.id, after: Date.now() + seconds * 1000 };
}

export function designResume(config: Config, session: string, id: string, poll: boolean) {
  return withJob(config, session, id, async (job): Promise<DesignStep> => {
    if (job.design) return { stage: "design", editUrl: job.design.editUrl };
    if (job.wait && (!poll || job.wait.after > Date.now())) return { stage: "pending", wait: Math.max(1, Math.ceil((job.wait.after - Date.now()) / 1000)) };
    if (poll && !job.wait) throw resumeError("Lance d’abord la création graphique.");
    if (!job.visual) throw new CanvaError(409, "Ce brouillon vient d’une ancienne version. Relance l’analyse du parcours.");
    const result = job.wait ? await restJob(config, "/imports/" + encodeURIComponent(job.wait.id)) :
      await restJob(config, "/imports", {
        body: await makeResumeDeck(job.copy, job.style, job.visual),
        headers: {
          "Content-Type": "application/octet-stream",
          "Import-Metadata": JSON.stringify({ title_base64: Buffer.from("CV · " + job.copy.title.slice(0, 72)).toString("base64"), mime_type: pptxMime }),
        },
      });
    const wait = nextWait(result, 8);
    if (wait) {
      job.wait = wait;
      await writeJob(config, id, job);
      return { stage: "pending", wait: 8 };
    }
    const designs = isRecord(result.result) ? result.result.designs : undefined;
    const design = Array.isArray(designs) && designs.length === 1 ? designs[0] : undefined;
    if (result.status !== "success" || !isRecord(design) || typeof design.id !== "string" || !/^[\w-]{1,100}$/.test(design.id)) {
      if (job.wait) {
        delete job.wait;
        await writeJob(config, id, job);
      }
      if (result.status === "failed") throw apiError(422, result.error);
      throw new CanvaError(502, "Canva n’a pas renvoyé de design exploitable.");
    }
    const urls = isRecord(design.urls) ? design.urls : undefined;
    job.design = { id: design.id, editUrl: canvaEdit(urls?.edit_url) ?? canvaEdit(urls?.view_url) };
    delete job.wait;
    await writeJob(config, id, job);
    return { stage: "design", editUrl: job.design.editUrl };
  });
}

async function fetchPdf(urlValue: unknown) {
  if (typeof urlValue !== "string" || !URL.canParse(urlValue)) throw new CanvaError(502, "Lien PDF Canva invalide.");
  const url = new URL(urlValue);
  if (url.origin !== "https://export-download.canva.com" || url.username || url.password)
    throw new CanvaError(502, "Hôte d’export Canva inattendu.");
  const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12_000) })
    .catch(() => { throw new CanvaError(502, "Le lien PDF Canva a expiré ou ne répond pas. Relance l’export."); });
  if (!response.ok || !response.body) {
    void response.body?.cancel();
    throw new CanvaError(502, "PDF Canva indisponible. Relance l’export.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > maxPdfSize) throw new CanvaError(413, "PDF Canva trop volumineux. Essaie sans photo ni décor lourd.");
      chunks.push(next.value);
    }
  } finally { void reader.cancel().catch(() => undefined); }
  const file = Buffer.concat(chunks);
  if (file.subarray(0, 5).toString() !== "%PDF-") throw new CanvaError(502, "Canva n’a pas renvoyé un fichier PDF valide.");
  return file;
}

function pendingExport(wait: number) {
  return new Response(JSON.stringify({ wait }), { status: 202, headers: {
    "Content-Type": "application/json", "Cache-Control": "private, no-store",
  } });
}

export function exportResume(config: Config, session: string, id: string) {
  return withJob(config, session, id, async (job) => {
    if (!job.design) throw resumeError("Attends la fin de la création Canva.");
    if (job.exportWait && job.exportWait.after > Date.now())
      return pendingExport(Math.max(1, Math.ceil((job.exportWait.after - Date.now()) / 1000)));
    const result = job.exportWait ? await restJob(config, "/exports/" + encodeURIComponent(job.exportWait.id)) :
      await restJob(config, "/exports", {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ design_id: job.design.id, format: { type: "pdf" } }),
      });
    const wait = nextWait(result, 5);
    if (wait) {
      job.exportWait = wait;
      await writeJob(config, id, job);
      return pendingExport(5);
    }
    if (job.exportWait) {
      delete job.exportWait;
      await writeJob(config, id, job);
    }
    if (result.status !== "success" || !Array.isArray(result.urls) || result.urls.length !== 1) {
      if (result.status === "failed") throw apiError(422, result.error);
      throw new CanvaError(502, "Canva n’a pas fourni un fichier PDF unique.");
    }
    const pdf = await fetchPdf(result.urls[0]);
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${resumeFilename(job.copy.title)}"`,
    } });
  });
}
