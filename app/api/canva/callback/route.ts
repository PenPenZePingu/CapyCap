import { type NextRequest, NextResponse } from "next/server";
import { complete } from "../../../../lib/canva/connection";
import { failure, getConfig, getSession } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const config = getConfig(request);
    const session = await getSession(request, config);
    let result = "session";
    if (session) {
      try { result = await complete(config, session, request.nextUrl.searchParams); }
      catch { result = "failed"; }
    }
    const returnTo = new URL(result.startsWith("resume-") ?
      "/rubriques/candidatures?onglet=documents&canvaCV=" + result + "#espace-rubrique" : "/?canva=" + result, config.redirect.origin);
    return NextResponse.redirect(returnTo, { status: 303,
      headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) { return failure(error); }
}
