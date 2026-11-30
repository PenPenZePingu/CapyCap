"use client";
import { useT } from "../../lib/i18n/client";


import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowLeft, MessageCircle } from "lucide-react";
import { buildChecklist } from "../../lib/mobility/checklist";
import type { CountryOption } from "../../lib/mobility/countries";
import { sameProfile, type MobilityProfile } from "../../lib/mobility/profile";
import {
  getPlanSnapshot, getServerPlanSnapshot, readPlan, savePlan, subscribeToPlan,
} from "../../lib/mobility/storage";
import { CapyHero } from "../capy-hero";
import { AnimatedLink } from "../animated-link";
import { MobilityChat } from "./mobility-chat";
import { MobilityChecklist } from "./mobility-checklist";
import { MobilityForm } from "./mobility-form";
import styles from "./mobility.module.css";

export function MobilityPlanner({ countries }: { countries: CountryOption[] }) {
  const t = useT();
  const snapshot = useSyncExternalStore(subscribeToPlan, getPlanSnapshot, getServerPlanSnapshot);
  const plan = useMemo(() => readPlan(snapshot), [snapshot]);
  const countryNames = useMemo(
    () => Object.fromEntries(countries.map(({ code, label }) => [code, label])),
    [countries],
  );
  const context = plan ? { profile: plan.profile, countryNames } : null;
  const [storageWarning, setStorageWarning] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const checklistHeading = useRef<HTMLHeadingElement>(null);

  function updateProfile(profile: MobilityProfile) {
    const current = readPlan(getPlanSnapshot());
    const completed = current && sameProfile(current.profile, profile) ? current.completed : [];
    setStorageWarning(!savePlan({ profile, completed }));
    if (completed.length === 0) setCelebrate(false);
    checklistHeading.current?.focus();
  }

  function updateTask(id: string, checked: boolean) {
    const current = readPlan(getPlanSnapshot());
    if (!plan || !current || !sameProfile(plan.profile, current.profile)) return;

    const completed = new Set(current.completed);
    if (checked) completed.add(id);
    else completed.delete(id);
    setStorageWarning(!savePlan({ profile: current.profile, completed: [...completed] }));

    if (checked && context && !current.completed.includes(id)) {
      const allDone = buildChecklist(context).every((group) => group.tasks.every((task) => completed.has(task.id)));
      if (allDone) setCelebrate(true);
    } else if (!checked) {
      setCelebrate(false);
    }
  }

  return (
    <>
      <CapyHero page="mobility" scene="mobilite" accent="lavender" id="mobility-title"
        first={t("Le monde")} second={t("t’attend !")} kicker={t("Le grand départ")}
        accessibleTitle={t("Mobilité internationale — Le monde t’attend !")}
        description={t("Partir à l’étranger ? Capy t’accompagne à chaque étape de ton aventure.")}
        role="voyageur" mood={plan ? "working" : "idle"}>
        <a className="sticker-button launch-button" href="#mobility-form-title">{t("Préparer mon départ ")}<ArrowDown size={17} aria-hidden="true" /></a>
        <a className="scene-return" href="#mobilite-discussion" aria-label={t("Poser une question")} title={t("Poser une question")}><MessageCircle size={19} aria-hidden="true" /></a>
        <AnimatedLink className="scene-return" href="/" aria-label={t("Retour au tableau de bord")}><ArrowLeft size={19} aria-hidden="true" /></AnimatedLink>
      </CapyHero>
      <div className="world-content"><div className={styles.workspace}>
        <div className={styles.plan}>
          <MobilityForm countries={countries} plan={plan} onSave={updateProfile} />
          {storageWarning && (
            <p className={styles.warning} role="alert">{t("Ce navigateur bloque la sauvegarde locale. Votre dossier et votre progression seront perdus au rechargement.")}</p>
          )}
          <MobilityChecklist context={context} completedIds={plan?.completed ?? []}
            onCheck={updateTask} headingRef={checklistHeading} celebrate={celebrate} />
        </div>
        <MobilityChat context={context} />
      </div>
      </div>
    </>
  );
}
