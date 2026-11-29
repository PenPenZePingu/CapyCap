import "server-only";
import { CanvaError } from "../canva/server";
import { createWatch } from "../career/watch";
import { matchListing, readCriteria, type Criteria, type Listing } from "./contract";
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

export const housingWatch = createWatch<Criteria, Listing>("housing-watch", async (criteria) => {
  try {
    const saved = housingWatchCriteria(criteria);
    const result = await searchHousingListings(saved);
    const offers = result.listings.filter((offer) => !matchListing(offer, saved).rejected);
    if (!offers.length && result.leads.length) return {
      offers, notice: "La recherche a abouti. Les sites ont renvoyé des pistes, mais aucune annonce correspondant aux critères n’a pu être vérifiée.",
    };
    return { offers };
  } catch (error) {
    if (error instanceof HousingError) return { offers: [], notice: error.watchNotice ?? error.message };
    if (error instanceof CanvaError) return { offers: [], notice: "Les critères enregistrés sont incomplets ou invalides. Vérifie-les dans les paramètres de la veille." };
    console.error("[housing-watch] Erreur interne pendant la recherche", { errorType: error instanceof TypeError ? "TypeError" : "unknown" });
    throw error;
  }
}, (offer) => offer.id ?? offer.url);
