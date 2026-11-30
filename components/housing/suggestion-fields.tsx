"use client";
import { useT } from "../../lib/i18n/client";


import { ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { filterSuggestions, fold, splitOptions, type Suggestion } from "../../lib/housing/suggestions";
import styles from "./housing.module.css";

type RemoteOptions = { kind: "city" | "neighborhood"; country?: string; city?: string; district?: string };

function MarkedLabel({ label, query }: { label: string; query: string }) {
  const match = fold(query.trim());
  const start = fold(label).indexOf(match);
  if (!match || start < 0) return label;
  return <>{label.slice(0, start)}<mark>{label.slice(start, start + match.length)}</mark>{label.slice(start + match.length)}</>;
}

export function SuggestionField({ label, name, value, onChange, options, remote, hint, placeholder, chooseOnly = false }: {
  label: string; name?: string; value: string; onChange: (value: string) => void; options?: readonly Suggestion[];
  remote?: RemoteOptions; hint?: string; placeholder?: string; chooseOnly?: boolean;
}) {
  const t = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const [request, setRequest] = useState<{ url: string; options: Suggestion[]; failed: boolean }>();
  const [pendingUrl, setPendingUrl] = useState<string>();
  const search = text ?? "";
  const selectedLabel = options?.find((option) => option.value === value)?.label ?? value;
  const canFetch = remote && (remote.kind === "city" ? search.trim().length >= 2 : true);
  const url = open && canFetch ? "/api/housing/suggestions?" + new URLSearchParams({
    kind: remote.kind, country: remote.country ?? "FR", city: remote.city ?? "",
    district: remote.district ?? "", q: search.trim(),
  }) : undefined;

  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    const timer = window.setTimeout(async () => {
      setPendingUrl(url);
      try {
        const response = await fetch(url, { signal: abort.signal });
        if (!response.ok) throw new Error();
        const options: Suggestion[] = await response.json();
        if (!abort.signal.aborted) setRequest({ url, options, failed: false });
      } catch {
        if (!abort.signal.aborted) setRequest({ url, options: [], failed: true });
      } finally {
        if (!abort.signal.aborted) setPendingUrl(undefined);
      }
    }, 240);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [url]);

  const matching = options ? filterSuggestions(options, search, 24) : request?.url === url ? request?.options ?? [] : [];
  const activeId = active >= 0 && active < matching.length ? id + "-" + active : undefined;
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function close() {
    setOpen(false);
    setText(null);
    setActive(-1);
  }

  function select(item: Suggestion) {
    onChange(item.value);
    close();
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => matching.length ? (index < 0 ? (delta === 1 ? 0 : matching.length - 1) :
        (index + delta + matching.length) % matching.length) : -1);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (activeId) select(matching[active]);
      else close();
    }
  }

  return <div className={styles.combo} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <label htmlFor={id}>{t(label)}</label>
    <div className={styles.comboInput}>
      <input id={id} ref={input} name={name} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? id + "-options" : undefined} aria-activedescendant={activeId}
        value={text ?? (chooseOnly ? t(value) : selectedLabel)} placeholder={t(placeholder)} maxLength={name === "city" ? 64 : 160}
        autoComplete="off" onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={navigate}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
          setActive(-1);
          if (!chooseOnly) onChange(event.target.value);
        }} />
      <button className={styles.chevron} type="button" tabIndex={-1} aria-label={t(open ? "Fermer " + label : "Ouvrir " + label)}
        onPointerDown={(event) => event.preventDefault()} onClick={() => {
          if (open) close();
          else { input.current?.focus(); setOpen(true); }
        }}><ChevronDown size={18} aria-hidden="true" /></button>
    </div>
    {open && <div className={styles.dropdown}>
      <ul id={id + "-options"} role="listbox" aria-label={t(label)}>
        {matching.map((item, index) => <li id={id + "-" + index} key={item.value + item.hint + index}
          role="option" aria-selected={index === active} onPointerDown={(event) => event.preventDefault()}
          onClick={() => select(item)}><MarkedLabel label={t(item.label)} query={search} />
          {item.hint && <small>{t(item.hint)}</small>}</li>)}
      </ul>
      {!matching.length && <p className={styles.dropdownStatus} role="status">
        {t(url && (request?.url !== url || pendingUrl === url) ? "Chargement des suggestions…" :
          request?.url === url && request?.failed ? "Suggestions indisponibles. Saisis ta réponse." :
          url || options ? (chooseOnly ? "Aucun résultat." : "Aucun résultat. Tu peux garder ta saisie.") : hint ?? "Saisis ta réponse.")}
      </p>}
    </div>}
  </div>;
}

export function MultiField({ label, value, onChange, options, allowOther }: {
  label: string; value: string; onChange: (value: string) => void; options: readonly string[]; allowOther?: boolean;
}) {
  const t = useT();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [otherOpen, setOtherOpen] = useState<boolean | null>(null);
  const [otherDraft, setOtherDraft] = useState<string | null>(null);
  const items = splitOptions(value);
  const others = items.filter((item) => !options.includes(item));
  const showOther = otherOpen ?? others.length > 0;
  const suggestions = filterSuggestions(options.map((item) => ({ label: t(item), value: item })), query);
  function toggle(item: string) {
    onChange((items.includes(item) ? items.filter((selected) => selected !== item) : [...items, item]).join(", "));
  }
  return <div className={styles.combo} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setQuery(""); }
  }} onKeyDown={(event) => {
    if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); setQuery(""); trigger.current?.focus(); }
  }}>
    <button ref={trigger} className={styles.multiTrigger} type="button" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => { setOpen(!open); setQuery(""); }}>{t(label)}<ChevronDown size={18} aria-hidden="true" /></button>
    {!!items.length && <div className={styles.chips}>{items.map((item) =>
      <button key={item} type="button" onClick={() => toggle(item)} aria-label={t("Retirer " + item)}>{t(item)}<X size={13} aria-hidden="true" /></button>)}</div>}
    {open && <div id={id} className={styles.dropdown} role="group" aria-label={t(label)}>
      <label className={styles.dropdownSearch}>{t("Filtrer les choix")}<input value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
      </label>
      <div className={styles.checkOptions}>
        {suggestions.map(({ value: item }) => <label key={item}>
          <input type="checkbox" checked={items.includes(item)} onChange={() => toggle(item)} />
          <span><MarkedLabel label={t(item)} query={query} /></span>
        </label>)}
        {!suggestions.length && <p>{t("Aucun résultat.")}</p>}
        {allowOther && <button type="button" aria-expanded={showOther}
          onClick={() => { setOtherOpen(!showOther); setOtherDraft(null); }}>{t("Autres besoins à préciser")}</button>}
        {allowOther && showOther && <label>{t("Autres besoins ")}<input maxLength={Math.max(0, 300 - items.filter((item) => options.includes(item)).join(", ").length - 2)}
            value={otherDraft ?? others.join(", ")} onBlur={() => setOtherDraft(null)} onChange={(event) => {
              setOtherDraft(event.target.value);
              const selected = items.filter((item) => options.includes(item));
              onChange([...selected, event.target.value].join(", "));
            }} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
        </label>}
      </div>
    </div>}
  </div>;
}
