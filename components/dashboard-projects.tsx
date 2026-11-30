"use client";
import { useT } from "../lib/i18n/client";


import { AnimatedLink as Link } from "./animated-link";
import { BrowserDataTransfer } from "./browser-data-transfer";
import { ChapterScenery } from "./botanical-artwork";
import { ClipboardList, Compass, Ticket } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getMobilityProgress } from "../lib/mobility/progress";
import { formatDeparture, mobilityTypes } from "../lib/mobility/profile";
import { getPlanSnapshot, getServerPlanSnapshot, readPlan, subscribeToPlan } from "../lib/mobility/storage";

const mobilityHref = "/rubriques/mobilite";

export function DashboardProjects() {
  const t = useT();
  const snapshot = useSyncExternalStore(subscribeToPlan, getPlanSnapshot, getServerPlanSnapshot);
  const plan = readPlan(snapshot);
  const { destination, total, done, pending } = plan ? getMobilityProgress(plan)
    : { destination: null, total: 0, done: 0, pending: [] };

  return (
    <section id="projets" className="dashboard-projects painted-chapter" aria-labelledby="projects-title">
      <ChapterScenery scene="projets" />
      <div className="editorial-heading chapter-heading">
        <h2 id="projects-title">{t("Mes projets")}</h2>
      </div>
      <div className="activity-grid">
        <article className="capy-panel project-panel" data-accent="lavender">
          <span className="panel-icon"><Compass size={23} aria-hidden="true" /></span>
          <h3>{t(plan ? destination : "Ton prochain départ")}</h3>
          {plan ? (
            <>
              <p>{t(mobilityTypes[plan.profile.type])} · {t(formatDeparture(plan.profile.departure))}</p>
              <label className="project-progress">
                <span>{t(done)}{t(" sur ")}{t(total)}{t(" tâches cochées")}</span>
                <progress max={total} value={done} />
              </label>
              <Link href={mobilityHref}>{t("Reprendre mon projet")}</Link>
            </>
          ) : (
            <>
              <p>{t("Aucun projet enregistré sur ce navigateur.")}</p>
              <Link href={mobilityHref}>{t("Préparer une mobilité")}</Link>
            </>
          )}
        </article>

        <article className="capy-panel tasks-panel">
          <span className="panel-icon" data-accent="lime"><ClipboardList size={23} aria-hidden="true" /></span>
          <h3>{t("Démarches à faire")}</h3>
          {pending.length > 0 ? (
            <>
              <ul>{pending.slice(0, 3).map((task) => <li key={task.id}>{t(task.title)}</li>)}</ul>
              <Link href={mobilityHref + "#mobility-checklist-title"}>{t("Ouvrir ma checklist")}</Link>
            </>
          ) : (
            <p>{t(plan ? "Toutes les tâches de ta checklist sont cochées." : "Les prochaines tâches s’afficheront ici après la création d’une checklist.")}</p>
          )}
        </article>

        <article id="opportunites" className="capy-panel opportunities-panel">
          <span className="panel-icon" data-accent="pink"><Ticket size={23} aria-hidden="true" /></span>
          <h3>{t("Opportunités")}</h3>
          <p>{t("Retrouve les recherches liées à ton parcours.")}</p>
          {pending.some((task) => task.id === "housing-options") ? (
            <Link href="/rubriques/logement">{t("Logement")}</Link>
          ) : (
            <Link href="/rubriques/emploi">{t("Stages et emplois")}</Link>
          )}
        </article>
      </div>
      <BrowserDataTransfer />
    </section>
  );
}
