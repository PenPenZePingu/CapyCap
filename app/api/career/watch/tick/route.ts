import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { CanvaError, digest, failure, getConfig, json } from "../../../../../lib/canva/server";
import { runWatch, watchConfigured, watchPreview } from "../../../../../lib/career/watch";

export const runtime = "nodejs";
export const maxDuration = 45;

export async function POST(request: NextRequest) {
  try {
    watchPreview();
    const secret = process.env.CAREER_WATCH_SECRET;
    if (!secret || !watchConfigured()) throw new CanvaError(503, "La veille planifiée n’est pas configurée.");
    const expected = Buffer.from(digest("Bearer " + secret));
    const actual = Buffer.from(digest(request.headers.get("authorization") ?? ""));
    if (!timingSafeEqual(expected, actual)) throw new CanvaError(401, "Déclencheur non autorisé.");
    return json({ outcome: await runWatch(getConfig(request), "scheduled") });
  } catch (error) { return failure(error); }
}
