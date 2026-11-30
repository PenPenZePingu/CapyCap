import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { CanvaError, digest, failure, getConfig, json } from "../../../../../lib/canva/server";
import { runWatch, watchConfigured, requireWatchEnvironment } from "../../../../../lib/career/watch";
import { eventsWatch } from "../../../../../lib/events/watch";
import { housingWatch } from "../../../../../lib/housing/watch";

export const runtime = "nodejs";
export const maxDuration = 45;

export async function POST(request: NextRequest) {
  try {
    requireWatchEnvironment();
    const secret = process.env.CAREER_WATCH_SECRET;
    if (!secret || !watchConfigured()) throw new CanvaError(503, "La veille planifiée n’est pas configurée.");
    const expected = Buffer.from(digest("Bearer " + secret));
    const actual = Buffer.from(digest(request.headers.get("authorization") ?? ""));
    if (!timingSafeEqual(expected, actual)) throw new CanvaError(401, "Déclencheur non autorisé.");
    const config = getConfig(request);
    const [career, housing, events] = await Promise.allSettled([
      runWatch(config, "scheduled"), housingWatch.runWatch(config, "scheduled"), eventsWatch.runWatch(config, "scheduled"),
    ]);
    if (career.status === "rejected" || housing.status === "rejected" || events.status === "rejected")
      return json({ error: "Une recherche planifiée n’a pas pu être exécutée." }, 503);
    return json({ outcome: career.value, housing: housing.value, events: events.value });
  } catch (error) { return failure(error); }
}
