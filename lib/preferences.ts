"use client";

import { useSyncExternalStore } from "react";

const catalog = {
  animations: ["cappycap.animations", true],
  sounds: ["cappycap.chat-sounds", true],
  location: ["cappycap.location", false],
} as const;

export type Preference = keyof typeof catalog;
const changed = "cappycap:preferences";
const temporary: Partial<Record<Preference, boolean>> = {};

export function readPreference(name: Preference): boolean {
  const [key, initial] = catalog[name];
  if (typeof window === "undefined") return initial;
  if (temporary[name] !== undefined) return temporary[name];
  try {
    const value = localStorage.getItem(key);
    return value === "on" ? true : value === "off" ? false : initial;
  } catch {
    return initial;
  }
}

export function writePreference(name: Preference, value: boolean) {
  try {
    localStorage.setItem(catalog[name][0], value ? "on" : "off");
    delete temporary[name];
  } catch {
    temporary[name] = value;
  }
  window.dispatchEvent(new Event(changed));
}

export function subscribeToPreferences(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("storage", notify);
  };
}

export function usePreference(name: Preference) {
  return useSyncExternalStore(subscribeToPreferences, () => readPreference(name), () => catalog[name][1]);
}

const reducedMotion = "(prefers-reduced-motion: reduce)";

export function decorativeMotionAllowed() {
  return readPreference("animations") && !window.matchMedia(reducedMotion).matches;
}

export function subscribeToMotionPreference(notify: () => void) {
  const unsubscribe = subscribeToPreferences(notify);
  const system = window.matchMedia(reducedMotion);
  system.addEventListener("change", notify);
  return () => {
    unsubscribe();
    system.removeEventListener("change", notify);
  };
}

export function useDecorativeMotion() {
  return useSyncExternalStore(subscribeToMotionPreference, decorativeMotionAllowed, () => false);
}
