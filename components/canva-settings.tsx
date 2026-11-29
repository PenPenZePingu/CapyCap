"use client";

import { ArrowRight, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { watchEvent } from "../lib/career/watch-client";

type Connection = { connected: boolean; read: boolean; create: boolean };
type Design = { id: string; title: string; url?: string };
type Listing = { designs: Design[]; continuation?: string };

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function request<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch("/api/canva/" + path, { method, cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new RequestError(response.status, data?.error ?? "Canva est momentanément indisponible.");
  return data as T;
}

const notices: Record<string, string> = {
  connected: "Autorisation Canva enregistrée.",
  refused: "Autorisation refusée dans Canva.",
  failed: "La connexion Canva a échoué. Tu peux réessayer.",
  session: "La session propriétaire a expiré. Ouvre une nouvelle session pour te connecter.",
};

export function CanvaSettings({ outcome }: { outcome?: string }) {
  const [mode, setMode] = useState<"loading" | "locked" | "private" | "wrong-host" | "unavailable">("loading");
  const [connection, setConnection] = useState<Connection>();
  const [items, setItems] = useState<Design[]>([]);
  const [next, setNext] = useState<string>();
  const [unavailableReason, setUnavailableReason] = useState<string>();
  const [message, setMessage] = useState(outcome ? notices[outcome] : undefined);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (continuation?: string) => {
    const query = continuation ? "?" + new URLSearchParams({ continuation }) : "";
    const data = await request<Listing>("designs" + query);
    setItems((previous) => continuation ? [...new Map([...previous, ...data.designs].map((d) => [d.id, d])).values()] : data.designs);
    setNext(data.continuation);
  }, []);

  const refresh = useCallback(async () => {
    let current: Connection;
    try { current = await request<Connection>("connection"); }
    catch (error) {
      const status = error instanceof RequestError ? error.status : undefined;
      setUnavailableReason(status === 503 && error instanceof RequestError ? error.message : undefined);
      if (status === 401) setMode("locked");
      else if (status === 404) setMode("wrong-host");
      else setMode("unavailable");
      setConnection(undefined);
      setItems([]);
      setNext(undefined);
      return;
    }
    setConnection(current);
    setUnavailableReason(undefined);
    setMode("private");
    if (!current.connected) {
      setItems([]);
      setNext(undefined);
      return;
    }
    if (current.read) {
      try { await load(); }
      catch (error) {
        setMessage(error instanceof Error ? error.message : "Impossible de lire les designs.");
        if (error instanceof RequestError && error.status === 410) setConnection({ connected: false, read: false, create: false });
      }
    }
  }, [load]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setMessage(undefined);
    try { await operation(); }
    catch (error) {
      if (error instanceof RequestError && (error.status === 401 || error.status === 410)) await refresh();
      setMessage(error instanceof Error ? error.message : "Opération Canva indisponible.");
    } finally { setBusy(false); }
  }

  function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = new FormData(event.currentTarget).get("key");
    event.currentTarget.reset();
    void run(async () => {
      await request("owner", "POST", { key });
      window.dispatchEvent(new Event(watchEvent));
      await refresh();
    });
  }

  function connect(create: boolean) {
    void run(async () => {
      const result = await request<{ url: string }>("connect", "POST", { create });
      window.location.assign(result.url);
    });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = new FormData(form).get("title");
    void run(async () => {
      const result = await request<{ design: Design | null }>("designs", "POST", { title });
      const design = result.design;
      if (design) setItems((previous) => [design, ...previous.filter((item) => item.id !== design.id)]);
      form.reset();
      setMessage("Document créé dans Canva.");
    });
  }

  return <>
    {message && <p className="settings-lead" role="status">{message}</p>}
    {mode === "loading" && <p role="status">Vérification de la connexion…</p>}
    {mode === "wrong-host" && <div className="settings-card settings-account" role="status">
      <div><strong>Adresse Preview incompatible avec Canva</strong><p>Ouvre CappyCap sur le domaine Preview enregistré dans l’URL de retour Canva.</p></div>
    </div>}
    {mode === "unavailable" && <div className="settings-card settings-account">
      <div role="status"><strong>Intégration indisponible</strong><p>{unavailableReason ?? "Le service Canva est temporairement indisponible."}</p></div>
      <button className="settings-connect" type="button" disabled={busy} onClick={() => void run(refresh)}>Vérifier</button>
    </div>}
    {mode === "locked" && <div className="settings-card settings-account">
      <div><strong>Accès propriétaire</strong><p>Ouvre ta session privée pour connecter Canva et consulter tes designs.</p></div>
      <form className="settings-canva-form" onSubmit={unlock}>
        <label>Clé propriétaire<input name="key" type="password" required maxLength={43} autoComplete="off" /></label>
        <button className="settings-connect" disabled={busy}>Ouvrir la session</button>
      </form>
    </div>}
    {mode === "private" && <div className="settings-card settings-account">
      <div><strong>{connection?.connected ? "Compte Canva connecté" : "Canva non connecté"}</strong>
        <p>{connection?.create ? "Lecture et création autorisées." : connection?.read ? "Lecture des designs autorisée." : "La première connexion demande uniquement la lecture des designs."}</p>
      </div>
      <div className="settings-canva-actions">
        {!connection?.connected && <button type="button" className="settings-connect" disabled={busy} onClick={() => connect(false)}>
          Connecter Canva <ArrowRight size={16} aria-hidden="true" />
        </button>}
        {connection?.connected && !connection.create && <button type="button" className="settings-connect" disabled={busy}
          onClick={() => connect(true)}>Autoriser la création</button>}
        {connection?.connected && <button type="button" className="settings-connect" disabled={busy} onClick={() => void run(async () => {
          const result = await request<{ revoked: boolean }>("connection", "DELETE");
          await refresh();
          if (!result.revoked) setMessage("Connexion retirée de CappyCap. Révoque aussi l’accès depuis les paramètres de Canva.");
        })}>Déconnecter Canva</button>}
        <button type="button" className="settings-connect" disabled={busy} onClick={() => void run(async () => {
          await request("owner", "DELETE");
          window.dispatchEvent(new Event(watchEvent));
          await refresh();
        })}>Fermer la session propriétaire</button>
      </div>
    </div>}
    {connection?.connected && <>
      <h3>Mes designs Canva</h3>
      <div className="settings-card">
        {!items.length && <p className="settings-row">Aucun design affiché.</p>}
        {items.map((item) => <div className="settings-row" key={item.id}>
          <strong>{item.title}</strong>{item.url && <a className="settings-connect" href={item.url} target="_blank" rel="noopener noreferrer">
            Ouvrir <ExternalLink size={15} aria-hidden="true" />
          </a>}
        </div>)}
        <div className="settings-row">
          <button type="button" className="settings-connect" disabled={busy} onClick={() => void run(() => load())}>Actualiser les designs</button>
          {next && <button type="button" className="settings-connect" disabled={busy} onClick={() => void run(() => load(next))}>Charger la suite</button>}
        </div>
      </div>
      {connection.create && <form className="settings-card settings-row settings-canva-form" onSubmit={create}>
        <label>Titre du document<input name="title" required maxLength={100} /></label>
        <button className="settings-connect" disabled={busy}>Créer un document Canva</button>
      </form>}
    </>}
  </>;
}
