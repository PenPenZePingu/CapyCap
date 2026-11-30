"use client";
import { useT } from "../../lib/i18n/client";


import { answerPlanningChat } from "../../lib/planning/chat-client";
import { ChatReplyText } from "../chat-reply-text";
import { useState, type FormEvent } from "react";
import { aids, occupations, type AidProfile } from "../../lib/student-support/aids";
import { money, totals } from "../../lib/student-support/budget";
import type { LegalResult } from "../../lib/student-support/research-contract";
import { updateSupport, useStudentSupport } from "../../lib/student-support/store";
import { LegalAnswer, profileContext, useSupportResearch } from "./research-client";
import styles from "./student-support.module.css";

export function AidsPanel({ addToBudget }: { addToBudget: (name: string, aidId?: string) => void }) {
  const t = useT();
  const state = useStudentSupport();
  const [changes, setChanges] = useState<Partial<AidProfile>>({});
  const [message, setMessage] = useState("");
  const [matched, setMatched] = useState(false);
  const [newAid, setNewAid] = useState("");
  const web = useSupportResearch<LegalResult>();
  const profile = { ...state.profile, ...changes };
  const change = <K extends keyof AidProfile>(key: K, value: AidProfile[K]) => setChanges((old) => ({ ...old, [key]: value }));
  const ordered = [...aids].sort((a, b) => Number(b.relevant(profile)) - Number(a.relevant(profile)));
  const pinned = [
    ...state.aids.flatMap((id) => { const aid = aids.find((item) => item.id === id); return aid ? [aid] : []; }),
    ...state.personalAids.map((aid) => ({ ...aid, cash: true })),
  ];
  const hasProfile = matched || Object.keys(changes).length > 0 || Boolean(profile.city || profile.postcode || profile.age ||
    profile.occupation !== "studies" || profile.housing !== "unknown" || profile.bursary || profile.difficulty || profile.mobility || profile.transport);

  function trackAid(title: string, url?: string) {
    const name = title.trim();
    if (!name || pinned.some((aid) => aid.title.toLocaleLowerCase("fr") === name.toLocaleLowerCase("fr"))) {
      setMessage("Cette aide est déjà suivie ou son nom est vide."); return;
    }
    const aid = { id: crypto.randomUUID(), title: name, url };
    if (updateSupport((current) => ({ ...current, personalAids: [...current.personalAids, aid] }))) {
      setNewAid(""); setMessage("Aide ajoutée à ta liste.");
    } else setMessage("Impossible d’ajouter cette aide.");
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const clean = { ...profile, city: profile.city.trim(), postcode: profile.postcode.trim() };
    if (!updateSupport((current) => ({ ...current, profile: clean }))) { setMessage("Impossible d’enregistrer ton profil dans ce navigateur."); return; }
    setChanges({});
    setMatched(true);
    setMessage("Les aides liées à ta situation apparaissent en premier.");
  }

  return <div className={styles.stack}>
    <section className={styles.panel}>
      <h2>{t("Quelles aides vérifier ?")}</h2>
      <p>{t("Pour des études en France. Indique ta situation pour classer les dispositifs et ouvrir les simulateurs officiels.")}</p>
      <form className={styles.stack} onSubmit={save}>
        <div className={styles.fields}>
          <label>{t("Commune")}<input maxLength={70} value={profile.city} onChange={(e) => change("city", e.target.value)} placeholder={t("Ex. Lyon")} /></label>
          <label>{t("Code postal")}<input value={profile.postcode} onChange={(e) => change("postcode", e.target.value)} inputMode="numeric" pattern="[0-9]{5}" maxLength={5} /></label>
          <label>{t("Âge")}<input type="number" min={10} max={120} value={profile.age} onChange={(e) => change("age", e.target.value)} /></label>
          <label>{t("Situation")}<select value={profile.occupation} onChange={(e) => change("occupation", e.target.value as AidProfile["occupation"])}>
            {Object.entries(occupations).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
          <label>{t("Logement")}<select value={profile.housing} onChange={(e) => change("housing", e.target.value as AidProfile["housing"])}>
            <option value="unknown">{t("À préciser")}</option><option value="tenant">{t("Je paie un loyer")}</option>
            <option value="family">{t("Je suis hébergé")}</option><option value="looking">{t("Je cherche un logement")}</option></select></label>
        </div>
        <div className={styles.row}>
          {([["bursary", "Boursier"], ["difficulty", "Difficultés financières"], ["mobility", "Projet de mobilité"], ["transport", "Abonnement de transport"]] as const).map(([key, label]) =>
            <label className={styles.check} key={key}><input type="checkbox" checked={profile[key]} onChange={(e) => change(key, e.target.checked)} />{t(label)}</label>)}
        </div>
        <div className={styles.row}>
          <button className={styles.primary} type="submit">{t("Enregistrer et voir les aides")}</button>
          <a href="https://www.mesdroitssociaux.gouv.fr/accueil/" target="_blank" rel="noopener noreferrer">{t("Simuler mes droits sur le portail officiel")}</a>
        </div>
      </form>
      {message && <p role="status">{t(message)}</p>}
    </section>
    <section className={styles.panel}>
      <h2>{t("Mes aides suivies")}</h2>
      {pinned.length > 0 && <ul className={styles.stack}>{pinned.map((aid) => {
        const linked = totals(state.entries.filter((entry) => entry.aidId === aid.id));
        return <li className={styles.row} key={aid.id}>
          <strong>{t(aid.title)}</strong>
          {aid.url && <a href={aid.url} target="_blank" rel="noopener noreferrer">{t("Démarches")}</a>}
          {aid.cash && <>
            <small>{t(money(linked.income, t.locale))}{t(" reçus · ")}{t(money(linked.plannedIncome, t.locale))}{t(" prévus")}</small>
            <button type="button" onClick={() => addToBudget(aid.title, aid.id)}>{t("Ajouter un versement au budget")}</button>
          </>}
          {state.personalAids.some((item) => item.id === aid.id) && <button type="button" onClick={() => {
            if (!updateSupport((current) => ({ ...current, personalAids: current.personalAids.filter((item) => item.id !== aid.id) })))
              setMessage("Impossible de mettre à jour ta liste.");
          }}>{t("Retirer de la liste")}</button>}
        </li>;
      })}</ul>}
      <form className={styles.row} onSubmit={(event) => { event.preventDefault(); trackAid(newAid); }}>
        <label>{t("Nom de l’aide")}<input required maxLength={110} value={newAid} onChange={(event) => setNewAid(event.target.value)} /></label>
        <button type="submit">{t("Ajouter une aide à ma liste")}</button>
      </form>
    </section>
    <section className={styles.panel}>
      <h2>{t("Dispositifs à vérifier")}</h2>
      <p>{t("Les conditions complètes et le montant éventuel sont confirmés par l’organisme qui instruit la demande.")}</p>
      <div className={styles.grid}>{ordered.map((aid) => {
        const saved = state.aids.includes(aid.id);
        return <article key={aid.id} className={styles.tile}>
          <span className={styles.tag}>{t(aid.organisation)}{t(hasProfile && aid.relevant(profile) ? " · À regarder en priorité" : "")}</span>
          <h3>{t(aid.title)}</h3><p>{t(aid.description)}</p>
          <div className={styles.row}>
            <a href={aid.url} target="_blank" rel="noopener noreferrer">{t("Voir la fiche officielle")}</a>
            <button type="button" aria-pressed={saved} onClick={() => {
              if (!updateSupport((current) => ({ ...current, aids: saved ? current.aids.filter((id) => id !== aid.id) : [...new Set([...current.aids, aid.id])] }))) setMessage("Impossible de mettre à jour tes aides suivies.");
            }}>{t(saved ? "Ne plus suivre" : "Suivre cette aide")}</button>
          </div>
        </article>;
      })}</div>
    </section>
    <section className={styles.panel}>
      <h2>{t("Chercher d’autres aides officielles")}</h2>
      <p>{t("Capy peut chercher des dispositifs locaux à partir de ta commune et de ta situation. Ces indications sont envoyées pour cette recherche à Tavily et Groq.")}</p>
      <button className={styles.primary} type="button" disabled={web.busy} onClick={() => void web.run({ action: "aids", context: profileContext(profile) })}>
        {t(web.busy ? "Recherche en cours…" : "Rechercher les aides complémentaires")}
      </button>
      {web.error && <p className={styles.notice} role="alert">{t(web.error)}</p>}
      {web.result && <LegalAnswer result={web.result} trackAid={trackAid} />}
    </section>
  </div>;
}

export function RightsPanel() {
  const t = useT();
  const state = useStudentSupport();
  const [question, setQuestion] = useState("");
  const [includeProfile, setIncludeProfile] = useState(false);
  const research = useSupportResearch<LegalResult>();
  const [planningReply, setPlanningReply] = useState("");
  const [planningBusy, setPlanningBusy] = useState(false);

  async function askPlanningOrRights() {
    const text = question.trim();
    if (!text || planningBusy || research.busy) return;
    setPlanningBusy(true);
    setPlanningReply("");
    try {
      const planning = await answerPlanningChat(text, { locale: t.locale });
      if (planning) {
        setQuestion("");
        setPlanningReply(planning.text);
      } else await research.run({ action: "rights", question: text, context: includeProfile ? profileContext(state.profile) : "" });
    } catch (error) { setPlanningReply(error instanceof Error ? error.message : "Cappy n’a pas pu répondre."); }
    finally { setPlanningBusy(false); }
  }

  return <section className={styles.panel}>
    <h2>{t("Pose ta question de droit")}</h2>
    <p>{t("Décris ta situation en France. Capy recherche les conditions et les démarches publiées, avec leurs sources.")}</p>
    <form className={styles.stack} onSubmit={(e) => {
      e.preventDefault();
      void askPlanningOrRights();
    }}>
      <label>{t("Ta situation")}<textarea required rows={5} maxLength={650} value={question} onChange={(e) => setQuestion(e.target.value)}
        placeholder={t("Ex. Mon propriétaire tarde à me rendre le dépôt de garantie. Quel délai s’applique et que faire ?")} /></label>
      <label className={styles.check}><input type="checkbox" checked={includeProfile} onChange={(e) => setIncludeProfile(e.target.checked)} />{t("Joindre les informations de mon profil d’aides")}</label>
      <p>{t("La recherche transmet ta question à Tavily et Groq. Évite les noms, coordonnées et numéros de dossier.")}</p>
      <button className={styles.primary} type="submit" disabled={research.busy || planningBusy || !question.trim()}>
        {t(research.busy ? "Consultation des sources…" : planningBusy ? "Cappy lit ta demande…" : "Demander à Capy")}
      </button>
    </form>
    {research.error && <p className={styles.notice} role="alert">{t(research.error)}</p>}
    {planningReply && <div role="status"><ChatReplyText text={planningReply} /></div>}
    {!planningReply && research.result && <LegalAnswer result={research.result} />}
    <a href="https://www.justice.fr/aide-personnalisee" target="_blank" rel="noopener noreferrer">{t("Trouver un Point-justice")}</a>
  </section>;
}
