"use client";

import { useState } from "react";
import {
  capyAnimations, capyMoods, capyRoles, resolveCapyAsset, type CapyAnimationName, type CapyMood, type CapyRole,
} from "../lib/capy-assets";
import { CapyMascot } from "./capy-mascot";

export function CapyLab() {
  const [role, setRole] = useState<CapyRole>("classique");
  const [mood, setMood] = useState<CapyMood>("idle");
  const [preview, setPreview] = useState<CapyAnimationName>();
  const [playKey, setPlayKey] = useState(0);
  const asset = resolveCapyAsset(role, mood, preview);

  return (
    <>
      <section className="lab-panel capy-panel" aria-labelledby="lab-preview">
        <div>
          <h2 id="lab-preview">Aperçu des états</h2>
          <div className="lab-controls">
            <label>Rôle
              <select value={role} onChange={(event) => { setRole(event.target.value as CapyRole); setPreview(undefined); }}>
                {capyRoles.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label>État
              <select value={mood} onChange={(event) => { setMood(event.target.value as CapyMood); setPreview(undefined); }}>
                {capyMoods.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
          </div>
          <p>Personnage <code>{asset.src.split("/").pop()}</code></p>
          {asset.fallback && <p>Capy classique utilisé en attendant un PNG individuel pour ce rôle.</p>}
          {asset.motion && (
            <>
              <p>Animation <code>{asset.motion.src.split("/").pop()}</code></p>
              <p>Poster <code>{asset.motion.poster.split("/").pop()}</code></p>
              <button type="button" className="sticker-button" onClick={() => setPlayKey((key) => key + 1)}>Rejouer</button>
            </>
          )}
        </div>
        <CapyMascot role={role} mood={mood} size="lg" preview={preview} playKey={playKey}
          alt={"Aperçu de Capy " + role} eager />
      </section>
      <section className="lab-panel capy-panel">
        <h2>Personnages du registre</h2>
        <ul className="lab-characters">
          {capyRoles.map((item) => {
            const character = resolveCapyAsset(item);
            return (
              <li key={item}>
                <CapyMascot role={item} size="sm" />
                <strong>{item}</strong>
                <code>{character.src.split("/").pop()}</code>
                {character.fallback && <span>Repli classique</span>}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="lab-panel capy-panel">
        <h2>Fichiers animés fournis</h2>
        <ul className="lab-animations">
          {capyAnimations.map((animation) => (
            <li key={animation.name}>
              <a href="#lab-preview" onClick={() => {
                const animationRole = capyRoles.find((item) => animation.name.startsWith("capy-" + item + "-"));
                if (animationRole) setRole(animationRole);
                setMood("idle");
                setPreview(animation.name);
                setPlayKey((key) => key + 1);
              }}>Lire <code>{animation.src.split("/").pop()}</code></a>
              <span>Poster <code>{animation.poster.split("/").pop()}</code></span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
