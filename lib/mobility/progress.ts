import { buildChecklist } from "./checklist";
import type { MobilityPlan } from "./storage";

const names = new Intl.DisplayNames(["fr"], { type: "region" });

export function getMobilityProgress(plan: MobilityPlan) {
  const { profile, completed } = plan;
  const countryNames = Object.fromEntries(
    [profile.nationality, profile.residence, profile.destination].map((code) => [code, names.of(code) ?? code]),
  );
  const tasks = buildChecklist({ profile, countryNames }).flatMap((group) => group.tasks);
  const checked = new Set(completed);
  const pending = tasks.filter(({ id }) => !checked.has(id));

  return { destination: countryNames[profile.destination], total: tasks.length, done: tasks.length - pending.length, pending };
}
