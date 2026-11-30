import "server-only";
import { createWatch } from "../career/watch";
import type { EventCriteria, EventListing } from "./contract";
import { searchEvents } from "./search";
import { SupportError } from "../student-support/research";
import { CareerError } from "../career/opportunities";

export const eventsWatch = createWatch<EventCriteria, EventListing>("events-watch", async (criteria) => {
  try {
    const { listings, notice } = await searchEvents(criteria);
    return { offers: listings, notice: notice ?? (listings.length ? undefined : "Aucun événement correspondant n’a pu être confirmé.") };
  } catch (error) {
    if (error instanceof SupportError || error instanceof CareerError) return { offers: [], notice: error.message };
    throw error;
  }
}, (event) => event.id, (previous, next) =>
  previous.cents !== next.cents || previous.deadline?.date !== next.deadline?.date ||
  previous.deadline?.time !== next.deadline?.time || previous.end !== next.end ||
  previous.availability?.from !== next.availability?.from || previous.availability?.to !== next.availability?.to);
