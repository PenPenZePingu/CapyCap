import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { designs } from "../../../../lib/canva/connection";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export const GET = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    await requireSession(request, config);
    const continuation = request.nextUrl.searchParams.get("continuation") ?? undefined;
    if (continuation && continuation.length > 2048) throw new CanvaError(400, "Page de designs invalide.");
    return json(await designs(config, { continuation }));
  } catch (error) { return failure(error); }
});

export const POST = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    await requireSession(request, config);
    const body = await requestObject(request);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 100) throw new CanvaError(400, "Saisis un titre de 1 à 100 caractères.");
    return json(await designs(config, { title }));
  } catch (error) { return failure(error); }
});
