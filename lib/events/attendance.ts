import type { Operation } from "../student-support/budget";
import type { EventListing, SavedEvent } from "./contract";

type EventBudget = { events: Record<string, SavedEvent>; entries: Operation[] };

export function setEventFlag<T extends EventBudget>(state: T, listing: EventListing, flag: "favorite" | "attending", value: boolean, attendanceDate = listing.start): T {
  const previous = state.events[listing.id];
  const saved = { listing, favorite: previous?.favorite ?? false, attending: previous?.attending ?? false, [flag]: value };
  const events = { ...state.events, [listing.id]: saved };
  if (!saved.favorite && !saved.attending) delete events[listing.id];
  if (flag === "favorite") return { ...state, events };

  const id = "event:" + listing.id;
  const existing = state.entries.find((item) => item.id === id);
  if (!value) return { ...state, events, entries: state.entries.filter((item) => item.id !== id || !item.planned) };
  if (existing) return { ...state, events };
  if (!listing.cents || listing.cents < 0) return { ...state, events };
  const operation: Operation = {
    id, label: listing.title.slice(0, 120), category: "Loisirs", date: attendanceDate,
    cents: listing.cents, type: "expense", planned: true,
    purchase: { merchant: listing.source, url: listing.url, quantity: "1 billet",
      price: listing.fromPrice ? "estimate" : "published", cents: listing.cents },
  };
  return { ...state, events, entries: [...state.entries, operation] };
}
