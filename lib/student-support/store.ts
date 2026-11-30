"use client";

import { useSyncExternalStore } from "react";
import { emptyAidProfile, type AidProfile } from "./aids";
import type { SavedEvent } from "../events/contract";
import type { PlanningItem } from "../planning/contract";
import type { Envelope, Operation } from "./budget";

type State = {
  profile: AidProfile;
  aids: string[];
  personalAids: { id: string; title: string; url?: string }[];
  entries: Operation[];
  events: Record<string, SavedEvent>;
  planning: Record<string, PlanningItem>;
  envelopes: Envelope[];
  categories: string[];
};
const empty: State = { profile: emptyAidProfile, aids: [], personalAids: [], entries: [], events: {}, planning: {}, envelopes: [], categories: [] };
const key = "capycap:student-support:v1";
const eventName = "capycap:student-support-change";
let raw: string | null | undefined;
let state = empty;

function read() {
  try {
    const current = localStorage.getItem(key);
    if (current !== raw) {
      const stored = current ? JSON.parse(current) as Partial<State> : null;
      state = stored ? { ...empty, ...stored, profile: { ...emptyAidProfile, ...stored.profile } } : empty;
      raw = current;
    }
  } catch { return empty; }
  return state;
}

function subscribe(callback: () => void) {
  const change = (event: StorageEvent) => { if (!event.key || event.key === key) callback(); };
  window.addEventListener("storage", change);
  window.addEventListener(eventName, callback);
  return () => {
    window.removeEventListener("storage", change);
    window.removeEventListener(eventName, callback);
  };
}

export function updateSupport(change: (current: State) => State) {
  try {
    localStorage.setItem(key, JSON.stringify(change(read())));
    window.dispatchEvent(new Event(eventName));
    return true;
  } catch { return false; }
}

export function useStudentSupport() {
  return useSyncExternalStore(subscribe, read, () => empty);
}
