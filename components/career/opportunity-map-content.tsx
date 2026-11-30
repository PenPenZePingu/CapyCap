"use client";
import { useT } from "../../lib/i18n/client";


import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import type { Opportunity } from "../../lib/career/contract";
import { mapGroups, type MapGroup } from "../../lib/career/map";
import data from "../../lib/career/map-data.json";
import styles from "./career.module.css";

type Viewport = { x: number; y: number; w: number };
const world = { x: 0, y: 0, w: 360 };
const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
const places = data.places as [string, number, number, string[]][];

function centered(x: number, y: number, w: number): Viewport {
  return { x: clamp(x - w / 2, 360 - w), y: clamp(y - w / 4, 180 - w / 2), w };
}

function fit(groups: MapGroup[]) {
  if (!groups.length) return world;
  const xs = groups.map(({ x }) => x), ys = groups.map(({ y }) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  return centered((minX + maxX) / 2, (minY + maxY) / 2, Math.min(360, Math.max(12, (maxX - minX) * 1.35, (maxY - minY) * 2.7)));
}

export default function OpportunityMapContent({ offers }: { offers: Opportunity[] }) {
  const t = useT();
  const { groups, unlocated } = useMemo(() => mapGroups(offers, places), [offers]);
  const drag = useRef<{ x: number; y: number; view: Viewport } | null>(null);
  const [custom, setCustom] = useState<Viewport>();
  const [selectedKey, setSelectedKey] = useState("");
  const viewport = custom ?? fit(groups);
  const selected = groups.find(({ key }) => key === selectedKey) ?? groups[0];
  const label = useId();
  const list = useId();
  const centerX = viewport.x + viewport.w / 2, centerY = viewport.y + viewport.w / 4;
  const zoom = (factor: number) => setCustom(centered(centerX, centerY, Math.max(1, Math.min(360, viewport.w * factor))));
  function choose(group: MapGroup) {
    setSelectedKey(group.key);
    if (group.x < viewport.x || group.x > viewport.x + viewport.w ||
        group.y < viewport.y || group.y > viewport.y + viewport.w / 2) {
      setCustom(centered(group.x, group.y, viewport.w));
    }
  }

  return <div className={styles.mapPanel}>
    <h3 id={label}>{t("Carte des offres")}</h3>
    <p>{t(groups.length ? "Les repères indiquent le centre des villes. Sélectionne un repère pour afficher les offres." :
      "Les repères apparaissent lorsqu’une offre vérifiée indique une ville identifiable.")}</p>
    <div className={styles.row}>
      <button type="button" onClick={() => zoom(.65)} aria-label={t("Agrandir la carte")} disabled={viewport.w <= 1}><Plus size={18} aria-hidden="true" /></button>
      <button type="button" onClick={() => zoom(1.55)} aria-label={t("Réduire la carte")} disabled={viewport.w >= 360}><Minus size={18} aria-hidden="true" /></button>
      <button type="button" onClick={() => setCustom(undefined)}>{t("Cadrer les offres")}</button>
    </div>
    <div className={styles.mapFrame} tabIndex={0} role="group" aria-labelledby={label}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        const delta = viewport.w / 12;
        const shifts: Record<string, [number, number] | undefined> = { ArrowUp: [0, -delta], ArrowDown: [0, delta],
          ArrowLeft: [-delta, 0], ArrowRight: [delta, 0] };
        const shift = shifts[event.key];
        if (!shift) return;
        event.preventDefault();
        setCustom(centered(centerX + shift[0], centerY + shift[1], viewport.w));
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button"))) return;
        drag.current = { x: event.clientX, y: event.clientY, view: viewport };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onLostPointerCapture={() => { drag.current = null; }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start) return;
        const scale = start.view.w / event.currentTarget.clientWidth;
        setCustom(centered(start.view.x + start.view.w / 2 - (event.clientX - start.x) * scale,
          start.view.y + start.view.w / 4 - (event.clientY - start.y) * scale, start.view.w));
      }}>
      <svg className={styles.mapGeography} aria-hidden="true" viewBox={`${viewport.x} ${viewport.y} ${viewport.w} ${viewport.w / 2}`}>
        {data.shapes.map((path, index) => <path key={index} d={path} vectorEffect="non-scaling-stroke" />)}
      </svg>
      {groups.map((group) => {
        const x = 100 * (group.x - viewport.x) / viewport.w, y = 200 * (group.y - viewport.y) / viewport.w;
        if (x < 0 || x > 100 || y < 0 || y > 100) return null;
        return <button key={group.key} type="button" className={styles.mapMarker} style={{ left: x + "%", top: y + "%" }}
          aria-label={t(group.city + " · " + group.offers.length + " offre(s)")} aria-controls={list}
          aria-pressed={selected?.key === group.key} onClick={() => choose(group)}>{t(group.offers.length)}
          <span className={styles.mapCity} aria-hidden="true">{t(group.city)}</span>
        </button>;
      })}
    </div>
    <small>{t("Fond et villes · Natural Earth. Les centres des communes françaises peuvent provenir de l’API Géo.")}</small>
    {selected && <><label>{t("Ville affichée")}<select value={selected.key} onChange={(event) => {
      const next = groups.find(({ key }) => key === event.target.value);
      if (next) choose(next);
    }}>{groups.map(({ key, city, offers }) => <option value={key} key={key}>{t(city)} ({t(offers.length)})</option>)}</select></label>
    <ul id={list} aria-live="polite" className={styles.stack}>
      {selected.offers.map((offer) => <li key={offer.id}>
        <a href={offer.url} target="_blank" rel="noopener noreferrer">{offer.title} · {offer.employer} <ArrowUpRight size={15} aria-hidden="true" /></a>
      </li>)}
    </ul></>}
    {unlocated.length > 0 && <p>{t(unlocated.length)}{t(" offre")}{t(unlocated.length > 1 ? "s" : "")}{t(" sans ville localisable à retrouver dans la liste.")}</p>}
  </div>;
}
