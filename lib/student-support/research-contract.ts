export const stores = {
  Carrefour: "carrefour.fr", Auchan: "auchan.fr", "E.Leclerc": "e.leclerc", Intermarché: "intermarche.com",
  "Courses U": "coursesu.com", Monoprix: "monoprix.fr", Lidl: "lidl.fr", Aldi: "aldi.fr", Franprix: "franprix.fr",
} as const;
export type Source = { url: string; title: string; domain: string; supplied?: boolean };
export type SupportedPoint = { title: string; text: string; source: number };
export type PriceLine = { label: string; quantity: string; detail: string; cents?: number; kind: "published" | "estimate" | "missing"; source?: number; merchant?: string };
export type LegalResult = { points: SupportedPoint[]; sources: Source[]; checkedAt: string; notice?: string };
export type ShoppingResult = { lines: PriceLine[]; menus: string[]; sources: Source[]; checkedAt: string; notice?: string };
export type ShoppingRequest = {
  mode: "groceries" | "laundry" | "general"; category: string; city: string; postcode: string; request: string; budget: number | null;
  diet: string; days: number; people: number; preferred: string[]; excluded: string[]; website: string;
};
