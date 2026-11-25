export const equipmentOptions = [
  "Wi-Fi", "Lave-linge", "Cuisine équipée", "Balcon", "Terrasse", "Parking", "Ascenseur",
  "Local vélo", "Climatisation", "Lave-vaisselle", "Animaux acceptés",
] as const;

export const accessOptions = [
  "Accès sans marche", "Accessible en fauteuil roulant", "Ascenseur", "Douche accessible", "Portes adaptées",
] as const;

export const radiusOptions = ["1", "2", "5", "10", "15", "20", "30", "50"] as const;

export function fold(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function splitOptions(value?: string) {
  return value?.split(/\s*[,;]\s*/).map((item) => item.trim()).filter(Boolean) ?? [];
}

export type Suggestion = { label: string; value: string; hint?: string };

export function filterSuggestions(options: readonly Suggestion[], value: string, limit = 12) {
  const query = fold(value.trim());
  const starts: Suggestion[] = [];
  const contains: Suggestion[] = [];
  for (const item of options) {
    const label = fold(item.label);
    if (label.startsWith(query)) starts.push(item);
    else if (label.includes(query)) contains.push(item);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function municipalityDistricts(countryCode: string | undefined, city: string): Suggestion[] {
  if (countryCode && countryCode !== "FR") return [];
  // Municipal arrondissements in the INSEE Code officiel géographique.
  const size = { paris: 20, lyon: 9, marseille: 16 }[fold(city.trim())] ?? 0;
  return Array.from({ length: size }, (_, index) => {
    const ordinal = index === 0 ? "1er" : (index + 1) + "e";
    return { label: ordinal + " arrondissement", value: ordinal };
  });
}
