import { withLocale } from "../../../../lib/i18n/request";
import type { NextRequest } from "next/server";
import { failure, getConfig, login, logout, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export const POST = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    return await login(request, config);
  } catch (error) { return failure(error); }
});

export const DELETE = withLocale(async function(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    return await logout(request, config);
  } catch (error) { return failure(error); }
});
