import type { NextRequest } from "next/server";
import { failure, getConfig, login, logout, sameOrigin } from "../../../../lib/canva/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    return await login(request, config);
  } catch (error) { return failure(error); }
}

export async function DELETE(request: NextRequest) {
  try {
    const config = getConfig(request);
    sameOrigin(request, config);
    return await logout(request, config);
  } catch (error) { return failure(error); }
}
