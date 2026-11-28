import type { NextRequest } from "next/server";
import { authorization } from "../../../../lib/canva/connection";
import { CanvaError, failure, getConfig, json, requestObject, requireSession, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    const session = await requireSession(request, config);
    const body = await requestObject(request);
    if (typeof body.create !== "boolean") throw new CanvaError(400, "Choisis un périmètre Canva.");
    return json({ url: await authorization(config, session, body.create) });
  } catch (error) { return failure(error); }
}
