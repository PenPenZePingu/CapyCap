import manifest from "../asset-manifest.json";

export const capyRoles = [
  "classique", "voyageur", "studieux", "professionnel", "finances", "administratif",
  "logement", "evenements", "explorateur", "creatif", "detente",
] as const;

export const capyMoods = [
  "idle", "welcome", "thinking", "working", "explaining", "success", "error", "celebrating", "waiting",
] as const;

export type CapyRole = (typeof capyRoles)[number];
export type CapyMood = (typeof capyMoods)[number];
export type CapyAnimationName = keyof typeof manifest.animation_gifs;

const motionKeys: Partial<Record<CapyRole, Partial<Record<CapyMood, CapyAnimationName>>>> = {
  classique: {
    welcome: "capy-classique-accueil",
    thinking: "capy-classique-reflexion",
    celebrating: "capy-classique-celebration",
  },
  professionnel: { working: "capy-professionnel-travail", success: "capy-professionnel-reussite" },
  studieux: { working: "capy-studieux-lecture" },
  voyageur: { working: "capy-voyageur-preparation" },
};

const cycleTimes: Record<CapyAnimationName, number> = {
  "capy-classique-accueil": 1120,
  "capy-classique-accueil-alternatif": 1360,
  "capy-classique-reflexion": 1440,
  "capy-classique-celebration": 960,
  "capy-professionnel-travail": 1280,
  "capy-professionnel-reussite": 1080,
  "capy-studieux-lecture": 1200,
  "capy-voyageur-preparation": 1280,
};

export type CapyMotion = {
  kind: "gif";
  src: string;
  poster: string;
  durationMs: number;
};

export function getCapyMotion(name: CapyAnimationName): CapyMotion {
  return {
    kind: "gif",
    src: manifest.animation_gifs[name],
    poster: manifest.fallback_posters[name],
    durationMs: cycleTimes[name] * 2 + 100,
  };
}

export const capyAnimations = (Object.keys(manifest.animation_gifs) as CapyAnimationName[]).map((name) => ({
  name,
  ...getCapyMotion(name),
}));

export function resolveCapyAsset(role: CapyRole, mood: CapyMood = "idle", preview?: CapyAnimationName) {
  const characters: Partial<Record<string, string>> = manifest.characters;
  const dedicated = characters["capy-" + role];
  const motionName = preview ?? motionKeys[role]?.[mood];

  return {
    src: dedicated ?? manifest.character_base,
    fallback: !dedicated,
    motion: motionName ? getCapyMotion(motionName) : undefined,
  };
}
