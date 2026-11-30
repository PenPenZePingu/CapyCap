import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { disconnect, readTokens } from "../../../../lib/canva/connection";
import { createScope, failure, getConfig, json, listScope, requireSession, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export const GET = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    await requireSession(request, config);
    const tokens = await readTokens(config);
    return json({ connected: Boolean(tokens), read: tokens?.scopes.includes(listScope) ?? false,
      create: tokens?.scopes.includes(createScope) ?? false });
  } catch (error) { return failure(error); }
});

export const DELETE = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    await requireSession(request, config);
    return json({ revoked: await disconnect(config) });
  } catch (error) { return failure(error); }
});
