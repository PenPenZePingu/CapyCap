import type { CareerCriteria, Opportunity } from "./contract";

export const watchInterval = 6 * 60 * 60 * 1000;
export const watchHref = "/rubriques/emploi?onglet=veille#career-watch";
export type WatchOffer = { offer: Opportunity; discovered: number; criteria: CareerCriteria };
export type WatchRun = { at: number; found: number; added: number; mode: "scheduled" | "manual"; notice?: string };
export type WatchView = {
  active: boolean; configured: boolean; criteria?: CareerCriteria; mode?: "criteria" | "profile";
  offers: WatchOffer[]; runs: WatchRun[]; seen: number; nextAt: number; snapshot: number;
  unread: number; unreadRuns: number; offerCount: number;
};
