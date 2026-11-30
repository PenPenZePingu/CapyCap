import type { CareerCriteria, Opportunity } from "./contract";

export const watchFrequencies = [10, 30, 60, 120, 180, 360, 720, 1440] as const;
export type WatchFrequency = (typeof watchFrequencies)[number];
export const defaultWatchFrequency: WatchFrequency = 360;
export const watchTickMinutes = 5;

export function isWatchFrequency(value: unknown): value is WatchFrequency {
  return watchFrequencies.some((frequency) => frequency === value);
}

export function watchFrequencyLabel(minutes: WatchFrequency) {
  return minutes < 60 ? `${minutes} min` : `${minutes / 60} h`;
}
export const watchKinds = ["career", "housing", "events"] as const;
export type WatchKind = typeof watchKinds[number];
export const housingWatchHref = "/rubriques/logement#housing-watch";
export const watchHref = "/rubriques/emploi?onglet=veille#career-watch";
export type WatchOffer<C = CareerCriteria, O = Opportunity> = { offer: O; discovered: number; criteria: C };
export type WatchRun = { at: number; found: number; added: number; mode: "scheduled" | "manual"; notice?: string };
export type WatchView<C = CareerCriteria, O = Opportunity> = {
  active: boolean; configured: boolean; frequency: WatchFrequency; criteria?: C; mode?: "criteria" | "profile";
  offers: WatchOffer<C, O>[]; runs: WatchRun[]; seen: number; nextAt: number; snapshot: number;
  unread: number; unreadRuns: number; offerCount: number;
};
