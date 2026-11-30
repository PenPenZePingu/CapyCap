"use client";
import { useT } from "../lib/i18n/client";


import { useState } from "react";
import {
  capyAnimations, capyMoods, capyRoles, resolveCapyAsset, type CapyAnimationName, type CapyMood, type CapyRole,
} from "../lib/capy-assets";
import { CapyMascot } from "./capy-mascot";

export function CapyLab() {
  const t = useT();
  const [role, setRole] = useState<CapyRole>("classique");
  const [mood, setMood] = useState<CapyMood>("idle");
  const [preview, setPreview] = useState<CapyAnimationName>();
  const [playKey, setPlayKey] = useState(0);
  const asset = resolveCapyAsset(role, mood, preview);

  return (
    <>
      <section className="lab-panel capy-panel" aria-labelledby="lab-preview">
        <div>
          <h2 id="lab-preview">{t("Aperçu des états")}</h2>
          <div className="lab-controls">
            <label>{t("Rôle")}<select value={role} onChange={(event) => { setRole(event.target.value as CapyRole); setPreview(undefined); }}>
                {capyRoles.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </label>
            <label>{t("État")}<select value={mood} onChange={(event) => { setMood(event.target.value as CapyMood); setPreview(undefined); }}>
                {capyMoods.map((item) => <option key={item} value={item}>{t(item)}</option>)}
              </select>
            </label>
          </div>
          <p>{t("Personnage ")}<code>{t(asset.src.split("/").pop())}</code></p>
          {asset.fallback && <p>{t("Capy classique utilisé en attendant un PNG individuel pour ce rôle.")}</p>}
          {asset.motion && (
            <>
              <p>{t("Animation ")}<code>{t(asset.motion.src.split("/").pop())}</code></p>
              <p>{t("Poster ")}<code>{t(asset.motion.poster.split("/").pop())}</code></p>
              <button type="button" className="sticker-button" onClick={() => setPlayKey((key) => key + 1)}>{t("Rejouer")}</button>
            </>
          )}
        </div>
        <CapyMascot role={role} mood={mood} size="lg" preview={preview} playKey={playKey}
          alt={t("Aperçu de Capy " + role)} eager />
      </section>
      <section className="lab-panel capy-panel">
        <h2>{t("Personnages du registre")}</h2>
        <ul className="lab-characters">
          {capyRoles.map((item) => {
            const character = resolveCapyAsset(item);
            return (
              <li key={item}>
                <CapyMascot role={item} size="sm" />
                <strong>{t(item)}</strong>
                <code>{t(character.src.split("/").pop())}</code>
                {character.fallback && <span>{t("Repli classique")}</span>}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="lab-panel capy-panel">
        <h2>{t("Fichiers animés fournis")}</h2>
        <ul className="lab-animations">
          {capyAnimations.map((animation) => (
            <li key={animation.name}>
              <a href="#lab-preview" onClick={() => {
                const animationRole = capyRoles.find((item) => animation.name.startsWith("capy-" + item + "-"));
                if (animationRole) setRole(animationRole);
                setMood("idle");
                setPreview(animation.name);
                setPlayKey((key) => key + 1);
              }}>{t("Lire ")}<code>{t(animation.src.split("/").pop())}</code></a>
              <span>{t("Poster ")}<code>{t(animation.poster.split("/").pop())}</code></span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
