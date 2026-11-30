import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, sameOrigin } from "../../../../lib/canva/server";
import { CareerError } from "../../../../lib/career/opportunities";
import { markWatchSeen, proposeWatchCriteria, runWatch, setWatchFrequency, startWatch, stopWatch, watchCriteria, requireWatchEnvironment, watchView } from "../../../../lib/career/watch";
import { isWatchFrequency } from "../../../../lib/career/watch-contract";
import { readCareerCriteria } from "../../../../lib/career/contract";

export const runtime = "nodejs";
export const maxDuration = 45;

export const GET = withLocale(async function(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    await requireSession(request, config);
    const offset = Number(request.nextUrl.searchParams.get("offset") ?? 0);
    return json(await watchView(config, request.nextUrl.searchParams.get("summary") === "1", Number.isSafeInteger(offset) && offset > 0 ? offset : 0));
  } catch (error) { return failure(error); }
});

export const POST = withLocale(async function(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const config = getConfig(request);
    sameOrigin(request, config);
    await requireSession(request, config);
    const body = await requestObject(request, 38_000);
    if (body.action === "suggest" && (body.mode === "profile" || body.mode === "criteria") &&
        typeof body.text === "string" && body.text.length <= 1500 &&
        typeof body.evidence === "string" && body.evidence.length <= 6500 && body.consent === true) {
      if (!(body.text.trim() || (body.mode === "profile" && body.evidence.trim())))
        throw new CanvaError(400, "Décris ta recherche ou choisis une source professionnelle.");
      return json({ criteria: await proposeWatchCriteria(body.text, body.mode === "profile" ? body.evidence : "", body.mode, request.signal) });
    }
    if (body.action === "chat-start" && typeof body.text === "string" && body.text.trim() && body.text.length <= 1500 &&
        (body.mode === "profile" || body.mode === "criteria")) {
      if (body.frequency !== undefined && !isWatchFrequency(body.frequency)) throw new CanvaError(400, "Choisis une fréquence proposée.");
      const evidence = body.mode === "profile" && typeof body.evidence === "string" ? body.evidence.slice(0, 6500) : "";
      const initial = readCareerCriteria(body.criteria) ?? {};
      const proposed = await proposeWatchCriteria(body.text, evidence, body.mode, request.signal, initial);
      await startWatch(config, proposed, body.mode, body.frequency);
    }
    else if (body.action === "start" && (body.mode === "profile" || body.mode === "criteria")) await startWatch(config, watchCriteria(body.criteria), body.mode);
    else if (body.action === "stop") await stopWatch(config);
    else if (body.action === "frequency") {
      if (!isWatchFrequency(body.frequency)) throw new CanvaError(400, "Choisis une fréquence proposée dans l’onglet Veille.");
      await setWatchFrequency(config, body.frequency);
    }
    else if (body.action === "seen" && typeof body.snapshot === "number" && Number.isFinite(body.snapshot)) await markWatchSeen(config, body.snapshot);
    else if (body.action === "run") {
      const outcome = await runWatch(config, "manual");
      return json({ ...await watchView(config), outcome });
    } else throw new CanvaError(400, "Action de veille invalide.");
    return json(await watchView(config));
  } catch (error) {
    if (error instanceof CareerError) return json({ error: error.message }, error.status);
    return failure(error);
  }
});
