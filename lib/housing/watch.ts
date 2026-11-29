import "server-only";
import { CanvaError } from "../canva/server";
import { createWatch } from "../career/watch";
import { readCriteria, refineListings, type Criteria, type HousingWatchResult } from "./contract";
import { immojeuneReference } from "./discovery";
import { HousingError, interpretHousing, searchHousingListings } from "./providers";

export function housingWatchCriteria(input: unknown): Criteria {
  const criteria = readCriteria(input);
  if (!criteria || !(criteria.city || criteria.area)) throw new CanvaError(400, "Dans quelle ville ou zone veux-tu chercher ton logement ?");
  // A scheduled search uses the public area, without a temporary location or a private address.
  delete criteria.anchor;
  delete criteria.reference;
  delete criteria.radius;
  delete criteria.commute;
  return criteria;
}

export async function housingWatchFromChat(text: string, initial: Criteria, signal: AbortSignal) {
  const publicCriteria = { ...initial };
  delete publicCriteria.reference;
  delete publicCriteria.anchor;
  const { patch } = await interpretHousing("Extrais les critères de logement explicitement demandés pour cette veille. Ignore la fréquence et n’invente aucun lieu. " + text, publicCriteria, signal);
  const changedCity = patch.city && patch.city !== publicCriteria.city;
  const updated = readCriteria({
    ...publicCriteria, ...(changedCity ? { district: "", neighborhood: "", area: "", country: "" } : {}), ...patch,
  });
  return housingWatchCriteria(updated);
}

function resultIdentity(offer: HousingWatchResult) {
  if (!("kind" in offer)) return offer.id ?? offer.url;
  const reference = immojeuneReference(new URL(offer.url));
  return reference ? "immojeune:" + reference : offer.url;
}

export const housingWatch = createWatch<Criteria, HousingWatchResult>("housing-watch", async (criteria) => {
  try {
    const saved = housingWatchCriteria(criteria);
    const result = await searchHousingListings(saved);
    const listings = refineListings(result.listings, saved, {}).sort((a, b) => b.match.score - a.match.score).map(({ item }) => item);
    const verified = new Set(listings.map(resultIdentity));
    return { offers: [...listings, ...result.leads.filter((lead) => !verified.has(resultIdentity(lead)))] };
  } catch (error) {
    if (error instanceof HousingError) return { offers: [], notice: error.watchNotice ?? error.message };
    if (error instanceof CanvaError) return { offers: [], notice: "Les critères enregistrés sont incomplets ou invalides. Vérifie-les dans les paramètres de la veille." };
    console.error("[housing-watch] Erreur interne pendant la recherche", { errorType: error instanceof TypeError ? "TypeError" : "unknown" });
    throw error;
  }
}, resultIdentity, (previous, next) => "kind" in previous && !("kind" in next));
