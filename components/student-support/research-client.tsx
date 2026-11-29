"use client";

import { useRef, useState } from "react";
import type { AidProfile } from "../../lib/student-support/aids";
import { occupations } from "../../lib/student-support/aids";
import type { LegalResult, Source } from "../../lib/student-support/research-contract";
import styles from "./student-support.module.css";

export function profileContext(profile: AidProfile) {
  const housing = { unknown: "", tenant: "locataire", family: "hébergé par la famille", looking: "cherche un logement" };
  return [profile.city, profile.postcode, profile.age && profile.age + " ans", occupations[profile.occupation],
    housing[profile.housing], profile.bursary && "boursier", profile.mobility && "projet de mobilité",
    profile.transport && "utilise les transports", profile.difficulty && "difficultés financières"].filter(Boolean).join(", ");
}

export function useSupportResearch<T>() {
  const [result, setResult] = useState<T>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function run(payload: object) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch("/api/student-support", { method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(43_000) });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error ?? "La recherche est momentanément indisponible.");
      setResult(data as T);
    } catch (error) { setError(error instanceof Error && error.name !== "TimeoutError" ? error.message : "La recherche a dépassé son délai."); }
    finally { pending.current = false; setBusy(false); }
  }
  return { result, busy, error, run };
}

export function SourceLinks({ sources, checkedAt }: { sources: Source[]; checkedAt: string }) {
  if (!sources.length) return null;
  return <details className={styles.sources}><summary>Pages consultées ({sources.length})</summary>
    <p>Consultation du {new Date(checkedAt).toLocaleDateString("fr-FR", { timeZone: "UTC" })}.</p>
    <ol>{sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
      {source.supplied && " · Site que tu as indiqué"}</li>)}</ol>
  </details>;
}

export function LegalAnswer({ result, trackAid }: { result: LegalResult; trackAid?: (title: string, url?: string) => void }) {
  return <div className={styles.stack}>
    {result.notice && <p className={styles.notice}>{result.notice}</p>}
    {result.points.length > 0 && <div className={styles.grid}>{result.points.map(({ title, text, source }, index) => {
      const page = result.sources[source - 1];
      return <article className={styles.tile} key={title + index}>
        <h3>{title}</h3><p>{text}</p>
        {page && <a href={page.url} target="_blank" rel="noopener noreferrer">Source · {page.domain}</a>}
        {trackAid && <button type="button" onClick={() => trackAid(title, page?.url)}>Ajouter à mes aides suivies</button>}
      </article>;
    })}</div>}
    <SourceLinks sources={result.sources} checkedAt={result.checkedAt} />
  </div>;
}
