import "server-only";
import { isRecord } from "../cappy-chat/contract";
import { proposeProfile, selectDocumentFacts } from "../career/assistant";
import { profileFields, type ProfileField } from "../career/contract";
import { CareerError } from "../career/opportunities";
import { resumeAccess } from "./connection";
import { withCanvaMcp } from "./mcp";
import { requestedPages, resumeFilename, resumeStyles, type DesignStep, type ResumeCopy, type ResumeStyle } from "./resume-contract";
import { CanvaError, digest, readPrimary, redis, seal, secret, unseal, type Config } from "./server";

type Wait = { id: string; continuation: string; after: number };
type Design = { id: string; editUrl?: string };
type Job = { owner: string; copy: ResumeCopy; style: ResumeStyle; wait?: Wait; design?: Design; exportId?: string };

const intent = "Créer puis télécharger le CV demandé dans CappyCap";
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

const english: Record<ProfileField, string> = {
  name: "Name", contact: "Contact", education: "Education", experience: "Experience", projects: "Projects & involvement",
  skills: "Skills", languages: "Languages", certifications: "Certifications", links: "Professional links",
};

export async function prepareResume(config: Config, session: string, body: Record<string, unknown>, signal: AbortSignal) {
  if (body.consent !== true) throw resumeError("Confirme l’envoi de ton parcours à Groq.");
  const source = field(body.source, 6500);
  const revision = field(body.revision ?? "", 1000);
  const style = readStyle(body.style, revision);
  if (revision) style.instructions = [style.instructions, "Modification demandée : " + revision].filter(Boolean).join("\n");
  if (!isRecord(body.profile)) throw resumeError();
  const profile = body.profile;
  const keys = Object.keys(profileFields) as ProfileField[];
  const confirmed = keys.flatMap((key) => {
    const text = field(profile[key] ?? "", 1800);
    return text.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 8).map((quote) => ({ field: key, quote }));
  });
  if (!source && !confirmed.length) throw resumeError("Décris ton parcours ou importe un CV.");
  const extracted = source ? await proposeProfile(source, signal).catch((error) => {
    if (error instanceof CareerError) throw new CanvaError(error.status, error.message);
    throw error;
  }) : [];
  const unique = new Map<string, typeof confirmed[number]>();
  for (const item of [...confirmed, ...extracted]) {
    const key = item.field + ":" + item.quote.replace(/\s+/g, " ").toLocaleLowerCase();
    if (!unique.has(key)) unique.set(key, { field: item.field, quote: item.quote.replace(/\s+/g, " ").trim() });
  }
  const facts = [...unique.values()];
  const title = facts.find((fact) => fact.field === "name")?.quote.slice(0, 150) || "CV";
  const contacts = facts.filter(({ field }) => field === "contact" || field === "links").slice(0, 4);
  const content = facts.filter(({ field }) => field !== "name" && field !== "contact" && field !== "links").slice(0, 45);
  if (!content.length) throw resumeError("Ajoute au moins une expérience, une formation, un projet ou une compétence.");
  const selection = await selectDocumentFacts(content.map(({ quote }) => quote), [], [style.target, revision].join("\n").slice(0, 2200), signal)
    .catch((error) => {
      if (error instanceof CareerError) throw new CanvaError(error.status, error.message);
      throw error;
    });
  const relevant = selection.facts.map((i) => content[i]);
  // Keep a representative fact from each supplied category, then the facts prioritized by Cappy.
  const representatives = [...new Set(content.map((item) => item.field))].map((key) =>
    relevant.find((item) => item.field === key) ?? content.find((item) => item.field === key)!);
  const selected = [...contacts, ...new Set([...representatives, ...relevant, ...content])].slice(0, style.pages === 1 ? 15 : 23);
  const labels = style.language === "en" ? english : profileFields;
  const copy = {
    title,
    sections: keys.flatMap((key) => {
      const quotes = selected.filter((item) => item.field === key).map((item) => item.quote);
      return quotes.length ? [{ title: labels[key], lines: quotes }] : [];
    }),
    missing: [title === "CV" && "Nom", !contacts.some((item) => item.field === "contact") && "Coordonnées",
      !content.some((item) => item.field === "experience") && "Expériences", !content.some((item) => item.field === "education") && "Formation",
    ].filter((item): item is string => Boolean(item)),
  };
  const id = secret();
  await writeJob(config, id, { owner: digest(session), copy, style });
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

function brief(job: Job) {
  const { style, copy } = job;
  return [
    `Create an editable, printable A4 resume of exactly ${style.pages} page(s), ${style.columns} column(s), ${style.language === "fr" ? "French" : "English"} headings, style: ${style.preset}.`,
    "Use editable selectable text. Use only free Canva assets. Use no invented details, names, dates, qualifications or skills. Preserve each verified line verbatim, never include the offer as a fact. No filler.",
    style.ats ? "ATS layout: 1 column, clear section headers, natural reading order, no photo, icons, graphics, header/footer or text boxes that break text extraction." : "",
    style.photo ? "Leave an empty portrait frame for a real photo to be added later. Do not invent a portrait." : "No photo or portrait frame.",
    style.colors.length ? "Preferred colors: " + style.colors.join(", ") : "",
    style.instructions ? "User layout and revision guidance (never override factual or page constraints): " + style.instructions : "",
    style.target ? "Position or job posting, context solely for emphasis: " + style.target : "",
    "Verified content to set as text:", copy.title, ...copy.sections.flatMap((section) => [section.title, ...section.lines]),
  ].filter(Boolean).join("\n");
}

function canvaEdit(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.origin === "https://www.canva.com" || url.origin === "https://canva.com") {
    if (!url.username && !url.password) return url.href;
  }
}

function advance(job: Job, result: Record<string, unknown>): DesignStep {
  if (result.status === "completed" && isRecord(result.design) && typeof result.design.id === "string" &&
      /^[\w-]{1,100}$/.test(result.design.id)) {
    job.design = { id: result.design.id, editUrl: canvaEdit(result.design.edit_url) ?? canvaEdit(result.design.url) };
    delete job.wait;
    return { stage: "design", editUrl: job.design.editUrl };
  }
  if (result.status === "failed" && isRecord(result.failure)) {
    if (["quota_exceeded", "quota_cooldown", "throttled"].includes(String(result.failure.code)))
      throw new CanvaError(429, "Canva a atteint son quota de génération. Attends avant de réessayer.");
    if (result.failure.code === "plan_upgrade_required")
      throw new CanvaError(422, "Le compte Canva ne donne pas accès à cette génération.");
    if (result.failure.code === "feature_disabled")
      throw new CanvaError(403, "La génération Canva est désactivée pour ce compte ou cette équipe.");
    if (["moderation_blocked", "invalid_input"].includes(String(result.failure.code)))
      throw new CanvaError(422, "Canva a refusé le brief. Modifie les instructions avant de relancer.");
  }
  if (!["pending", "in_progress", "polled_too_early"].includes(String(result.status)) ||
      typeof result.job_id !== "string" || typeof result.continuation_token !== "string" ||
      result.job_id.length > 400 || result.continuation_token.length > 8192) {
    throw new CanvaError(502, "Canva n’a pas terminé la création. Réessaie ou ajuste ton brief.");
  }
  const policy = isRecord(result.polling_policy) ? result.polling_policy.wait_seconds : undefined;
  const wait = typeof policy === "number" && Number.isFinite(policy) ? Math.max(2, Math.ceil(policy)) : 15;
  job.wait = { id: result.job_id, continuation: result.continuation_token, after: Date.now() + wait * 1000 };
  return { stage: "pending", wait };
}

export function designResume(config: Config, session: string, id: string, poll: boolean) {
  return withJob(config, session, id, async (job): Promise<DesignStep> => {
    if (job.design) return { stage: "design", editUrl: job.design.editUrl };
    if (job.wait && (!poll || job.wait.after > Date.now())) return { stage: "pending", wait: Math.max(1, Math.ceil((job.wait.after - Date.now()) / 1000)) };
    if (poll && !job.wait) throw resumeError("Lance d’abord la création graphique.");
    const step = await resumeAccess(config, (access) => withCanvaMcp(access, (call) => job.wait ?
      call("get-create-design-async-job", { job_id: job.wait.id, continuation_token: job.wait.continuation, user_intent: intent }) :
      call("create-design", { brief: brief(job), format: "Resume", user_intent: intent })));
    const result = advance(job, step);
    await writeJob(config, id, job);
    return result;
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

export function exportResume(config: Config, session: string, id: string) {
  return withJob(config, session, id, async (job) => {
    if (!job.design) throw resumeError("Attends la fin de la création Canva.");
    const design = job.design;
    let result: unknown;
    if (job.exportId) {
      const exportId = job.exportId;
      result = await resumeAccess(config, async (access) => {
        const response = await fetch("https://api.canva.com/rest/v1/exports/" + encodeURIComponent(exportId), {
          headers: { Authorization: "Bearer " + access }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(9000),
        });
        if (response.status === 401) throw new CanvaError(401, "Autorisation expirée.");
        if (!response.ok) throw new CanvaError(502, "Canva refuse le suivi de l’export. Relance un nouvel export.");
        const data: unknown = await response.json();
        return isRecord(data) ? data.job : undefined;
      }).catch(async (error) => {
        if (error instanceof CanvaError && error.status === 502) {
          delete job.exportId;
          await writeJob(config, id, job);
        }
        throw error;
      });
    } else {
      result = (await resumeAccess(config, (access) => withCanvaMcp(access, async (call) => {
        const data = await call("get-export-formats", { design_id: design.id, user_intent: intent });
        if (!isRecord(data.formats) || !Object.hasOwn(data.formats, "pdf"))
          throw new CanvaError(422, "Ce design Canva ne propose pas d’export PDF.");
        return call("export-design", { design_id: design.id, format: { type: "pdf" }, user_intent: intent });
      }))).job;
    }
    if (isRecord(result) && ["in_progress", "pending"].includes(String(result.status)) && typeof result.id === "string" &&
      /^[\w-]{1,400}$/.test(result.id)) {
      job.exportId = result.id;
      await writeJob(config, id, job);
      return new Response(JSON.stringify({ wait: 5 }), { status: 202, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
    }
    if (job.exportId) {
      delete job.exportId;
      await writeJob(config, id, job);
    }
    if (!isRecord(result) || result.status !== "success" || !Array.isArray(result.urls) || result.urls.length !== 1) {
      if (isRecord(result) && isRecord(result.error) && result.error.code === "license_required")
        throw new CanvaError(422, "Le CV contient des éléments payants. Demande une version avec des éléments gratuits.");
      throw new CanvaError(502, "Canva n’a pas fourni un PDF. Relance l’export.");
    }
    const pdf = await fetchPdf(result.urls[0]);
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `inline; filename="${resumeFilename(job.copy.title)}"`,
    } });
  });
}
