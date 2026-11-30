import type { NextRequest } from "next/server";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, sameOrigin } from "../../../../lib/canva/server";
import { CareerError } from "../../../../lib/career/opportunities";
import { requireWatchEnvironment } from "../../../../lib/career/watch";
import { isWatchFrequency } from "../../../../lib/career/watch-contract";
import { readEventCriteria } from "../../../../lib/events/contract";
import { eventsFromChat } from "../../../../lib/events/search";
import { eventsWatch } from "../../../../lib/events/watch";
import { SupportError } from "../../../../lib/student-support/research";

export const runtime = "nodejs";
export const maxDuration = 45;

export async function GET(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    await requireSession(request, config);
    const offset = Number(request.nextUrl.searchParams.get("offset"));
    return json(await eventsWatch.watchView(config, request.nextUrl.searchParams.get("summary") === "1",
      Number.isSafeInteger(offset) && offset > 0 ? offset : 0));
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    sameOrigin(request, config);
    await requireSession(request, config);
    const body = await requestObject(request, 8500);
    if (body.action === "start" || body.action === "chat-start") {
      if (body.frequency !== undefined && !isWatchFrequency(body.frequency)) throw new CanvaError(400, "Choisis une fréquence proposée.");
      let criteria = readEventCriteria(body.criteria);
      if (body.action === "chat-start") {
        if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 1500) throw new CanvaError(400, "Décris les événements que tu recherches.");
        criteria = await eventsFromChat(body.text, criteria ?? {}, request.signal);
      }
      if (!criteria) throw new CanvaError(400, "Renseigne une ville et des critères valides pour la veille.");
      await eventsWatch.startWatch(config, criteria, "criteria", isWatchFrequency(body.frequency) ? body.frequency : undefined);
    } else if (body.action === "stop") await eventsWatch.stopWatch(config);
    else if (body.action === "frequency" && isWatchFrequency(body.frequency)) await eventsWatch.setWatchFrequency(config, body.frequency);
    else if (body.action === "seen" && typeof body.snapshot === "number" && Number.isFinite(body.snapshot)) await eventsWatch.markWatchSeen(config, body.snapshot);
    else if (body.action === "run") {
      const outcome = await eventsWatch.runWatch(config, "manual");
      return json({ ...await eventsWatch.watchView(config), outcome });
    } else throw new CanvaError(400, "Action de veille événements invalide.");
    return json(await eventsWatch.watchView(config));
  } catch (error) {
    if (error instanceof SupportError || error instanceof CareerError) return json({ error: error.message }, error.status);
    return failure(error);
  }
}
