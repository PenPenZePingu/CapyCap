import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { authorization, readTokens } from "../../../../lib/canva/connection";
import { designResume, exportResume, prepareResume } from "../../../../lib/canva/resume";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, resumeConfig, resumeScopes, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";
export const maxDuration = 100;

function protectedConfig(request: NextRequest) {
  if (!["preview", "production"].includes(process.env.VERCEL_ENV ?? "")) throw new CanvaError(404, "La génération du CV Canva est disponible sur Vercel.");
  return getConfig(request);
}

export const GET = withLocale(async function(request: NextRequest) {
  try {
    const config = protectedConfig(request);
    await requireSession(request, config);
    const tokens = await readTokens(resumeConfig(config));
    return json({ ready: Boolean(tokens && resumeScopes.every((scope) => tokens.scopes.includes(scope))) });
  } catch (error) { return failure(error); }
});

export const POST = withLocale(async function(request: NextRequest) {
  try {
    const config = protectedConfig(request);
    sameOrigin(request, config);
    const session = await requireSession(request, config);
    const target = resumeConfig(config);
    const body = await requestObject(request, 90_000);
    if (body.action === "authorize") return json({ url: await authorization(config, session, false, true) });
    if (body.action === "prepare") return json(await prepareResume(target, session, body, request.signal));
    if (typeof body.id !== "string") throw new CanvaError(400, "Choisis un brouillon de CV.");
    if (body.action === "create" || body.action === "poll") return json(await designResume(target, session, body.id, body.action === "poll"));
    if (body.action === "export") return await exportResume(target, session, body.id);
    throw new CanvaError(400, "Action CV inconnue.");
  } catch (error) { return failure(error); }
});
