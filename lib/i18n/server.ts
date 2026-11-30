import "server-only";
import { cookies } from "next/headers";
import { localeCookie, resolveLocale } from "./locale";
import { getCopy } from "./translate";

export async function getLocale() {
  return resolveLocale((await cookies()).get(localeCookie)?.value);
}

export async function getT() {
  return getCopy(await getLocale());
}
