export async function careerApi<T>(body: object): Promise<T> {
  const response = await fetch("/api/career", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.message ?? "Impossible de joindre Cappy pour l’instant.");
  return data as T;
}
