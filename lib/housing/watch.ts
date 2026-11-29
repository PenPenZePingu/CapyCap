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
    const result = await searchHousingListings(criteria);
    return { offers: result.listings.filter((offer) => !matchListing(offer, criteria).rejected) };
  } catch (error) {
    if (error instanceof HousingError && error.watchNotice) return { offers: [], notice: error.watchNotice };
    throw error;
  }
}, (offer) => offer.id ?? offer.url);
