import { NextResponse, type NextRequest } from "next/server";
import { cities as internationalCities } from "../../../../lib/housing/international-cities.json";
import { isCountryCode } from "../../../../lib/mobility/countries";
import { filterSuggestions, fold, type Suggestion } from "../../../../lib/housing/suggestions";

async function getJson(url: string) {
  const response = await fetch(url, {
    redirect: "error", signal: AbortSignal.timeout(4500), next: { revalidate: 3600 },
  });
  if (!response.ok) throw new Error("Référentiel indisponible");
  return response.json();
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const kind = query.get("kind");
  const country = query.get("country") || "FR";
  const q = query.get("q")?.trim() ?? "";
  if (!isCountryCode(country) || q.length > 64) return NextResponse.json([], { status: 400 });
  try {
    if (kind === "neighborhood" && country === "FR" && fold(query.get("city")?.trim() ?? "") === "paris") {
      const data: { results: { l_qu: string; c_ar: number }[] } = await getJson(
        "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/quartier_paris/records?select=l_qu,c_ar&limit=80",
      );
      const district = Number(query.get("district")?.match(/^\d{1,2}/)?.[0]);
      const options = data.results.filter((item) => typeof item.l_qu === "string" && (!district || item.c_ar === district))
        .sort((a, b) => a.c_ar - b.c_ar || a.l_qu.localeCompare(b.l_qu, "fr"))
        .map((item) => ({ label: item.l_qu, value: item.l_qu, hint: item.c_ar + "e arrondissement" }));
      return NextResponse.json(filterSuggestions(options, q));
    }
    if (kind !== "city" || q.length < 2) return NextResponse.json([]);
    if (country !== "FR") {
      // Natural Earth v5.1.2. Only matches for the selected country reach the browser.
      const names = (internationalCities as Record<string, string[] | undefined>)[country] ?? [];
      return NextResponse.json(filterSuggestions(names.map((name) => ({ label: name, value: name })), q));
    }
    const params = new URLSearchParams({ nom: fold(q), fields: "nom,code,codeDepartement", boost: "population", limit: "30" });
    const data: { nom: string; code: string; codeDepartement?: string }[] = await getJson("https://geo.api.gouv.fr/communes?" + params);
    const cities: Suggestion[] = data.filter(({ nom }) => typeof nom === "string").map(({ nom, codeDepartement }) =>
      ({ label: nom, value: nom, hint: codeDepartement ? "Dép. " + codeDepartement : undefined }));
    return NextResponse.json(filterSuggestions(cities, q));
  } catch {
    return NextResponse.json([], { status: 502 });
  }
}
