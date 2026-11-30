import { isCountryCode } from "./countries";

export const mobilityTypes = {
  exchange: "Échange universitaire",
  internship: "Stage",
  degree: "Études diplômantes",
} as const;

export const durationUnits = {
  days: ["jour", "jours"],
  weeks: ["semaine", "semaines"],
  months: ["mois", "mois"],
  years: ["an", "ans"],
} as const;

export type MobilityProfile = {
  nationality: string;
  residence: string;
  destination: string;
  type: keyof typeof mobilityTypes;
  durationAmount: number;
  durationUnit: keyof typeof durationUnits;
  departure: string;
  host: string;
};

export type MobilityContext = {
  profile: MobilityProfile;
  countryNames: Readonly<Record<string, string>>;
};

export const hostMaxLength = 120;

function isMobilityType(value: unknown): value is MobilityProfile["type"] {
  return typeof value === "string" && Object.hasOwn(mobilityTypes, value);
}

function isDurationUnit(value: unknown): value is MobilityProfile["durationUnit"] {
  return typeof value === "string" && Object.hasOwn(durationUnits, value);
}

function isDepartureDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readProfile(value: unknown): MobilityProfile | null {
  if (!value || typeof value !== "object") return null;
  const { nationality, residence, destination, type, durationAmount, durationUnit, departure, host } =
    value as Record<string, unknown>;

  if (
    !isCountryCode(nationality) || !isCountryCode(residence) || !isCountryCode(destination) ||
    !isMobilityType(type) || !isDurationUnit(durationUnit) || !isDepartureDate(departure) ||
    typeof durationAmount !== "number" || !Number.isSafeInteger(durationAmount) || durationAmount < 1 ||
    typeof host !== "string" || host.length > hostMaxLength
  ) return null;

  return { nationality, residence, destination, type, durationAmount, durationUnit, departure, host: host.trim() };
}

export function sameProfile(first: MobilityProfile, second: MobilityProfile) {
  // readProfile construit toujours les champs dans le même ordre.
  return JSON.stringify(first) === JSON.stringify(second);
}

export function formatDuration(profile: MobilityProfile, language: "fr" | "en" = "fr") {
  if (language === "en") {
    const unit = { days: "day", weeks: "week", months: "month", years: "year" }[profile.durationUnit];
    return new Intl.NumberFormat("en-GB", { style: "unit", unit, unitDisplay: "long" }).format(profile.durationAmount);
  }
  const [singular, plural] = durationUnits[profile.durationUnit];
  return profile.durationAmount + " " + (profile.durationAmount === 1 ? singular : plural);
}

export function formatDeparture(departure: string, locale = "fr-FR") {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" })
    .format(new Date(departure + "T00:00:00Z"));
}
