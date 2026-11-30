import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, sameOrigin } from "../../../../lib/canva/server";
import { requireWatchEnvironment } from "../../../../lib/career/watch";
import { isWatchFrequency } from "../../../../lib/career/watch-contract";
import { readCriteria } from "../../../../lib/housing/contract";
import { HousingError } from "../../../../lib/housing/providers";
import { housingWatch, housingWatchCriteria, housingWatchFromChat } from "../../../../lib/housing/watch";

export const runtime = "nodejs";
export const maxDuration = 45;

export const GET = withLocale(async function(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    await requireSession(request, config);
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
    return json(await housingWatch.watchView(config, request.nextUrl.searchParams.get("summary") === "1", Number.isSafeInteger(offset) && offset > 0 ? offset : 0));
  } catch (error) { return failure(error); }
});

export const POST = withLocale(async function(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    sameOrigin(request, config);
    await requireSession(request, config);
    const body = await requestObject(request, 8500);
    if (body.action === "start") await housingWatch.startWatch(config, housingWatchCriteria(body.criteria), "criteria");
    else if (body.action === "chat-start" && typeof body.text === "string" && body.text.trim() && body.text.length <= 1500) {
      if (body.frequency !== undefined && !isWatchFrequency(body.frequency)) throw new CanvaError(400, "Choisis une fréquence proposée.");
      const initial = readCriteria(body.criteria) ?? {};
      const criteria = await housingWatchFromChat(body.text, initial, request.signal);
      await housingWatch.startWatch(config, criteria, "criteria", body.frequency);
    } else if (body.action === "stop") await housingWatch.stopWatch(config);
    else if (body.action === "frequency" && isWatchFrequency(body.frequency)) await housingWatch.setWatchFrequency(config, body.frequency);
    else if (body.action === "seen" && typeof body.snapshot === "number" && Number.isFinite(body.snapshot)) await housingWatch.markWatchSeen(config, body.snapshot);
    else if (body.action === "run") {
      const outcome = await housingWatch.runWatch(config, "manual");
      return json({ ...await housingWatch.watchView(config), outcome });
    } else throw new CanvaError(400, "Action de veille logement invalide.");
    return json(await housingWatch.watchView(config));
  } catch (error) {
    if (error instanceof HousingError) return json({ error: error.message }, error.status);
    return failure(error);
  }
});
