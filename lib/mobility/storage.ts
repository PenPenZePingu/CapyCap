import { readProfile, type MobilityProfile } from "./profile";

const storageKey = "student-ai.mobility.v1";
const changeEvent = "student-ai:mobility-change";
let sessionOnly: string | null = null;

export type MobilityPlan = { profile: MobilityProfile; completed: string[] };

export function subscribeToPlan(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === storageKey || event.key === null) notify();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(changeEvent, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changeEvent, notify);
  };
}

export function getPlanSnapshot() {
  try {
    return sessionOnly ?? window.localStorage.getItem(storageKey);
  } catch {
    return sessionOnly;
  }
}

export function getServerPlanSnapshot() {
  return null;
}

export function readPlan(snapshot: string | null): MobilityPlan | null {
  if (!snapshot) return null;
  try {
    const { profile: savedProfile, completed } = JSON.parse(snapshot);
    const profile = readProfile(savedProfile);
    if (!profile) return null;
    const ids = Array.isArray(completed)
      ? completed.filter((id): id is string => typeof id === "string")
      : [];
    return { profile, completed: [...new Set(ids)] };
  } catch {
    return null;
  }
}

export function savePlan(plan: MobilityPlan) {
  const snapshot = JSON.stringify(plan);
  try {
    window.localStorage.setItem(storageKey, snapshot);
    sessionOnly = null;
  } catch {
    sessionOnly = snapshot;
  }
  window.dispatchEvent(new Event(changeEvent));
  return sessionOnly === null;
}
