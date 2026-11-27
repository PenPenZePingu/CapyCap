"use client";

import { AnimatedLink as Link } from "./animated-link";
import { BrowserDataTransfer } from "./browser-data-transfer";
import { BotanicalArtwork } from "./botanical-artwork";
import { ClipboardList, Compass, Ticket } from "lucide-react";
import { useSyncExternalStore } from "react";
import { getMobilityProgress } from "../lib/mobility/progress";
import { formatDeparture, mobilityTypes } from "../lib/mobility/profile";
import { getPlanSnapshot, getServerPlanSnapshot, readPlan, subscribeToPlan } from "../lib/mobility/storage";

const mobilityHref = "/rubriques/mobilite";

export function DashboardProjects() {
  const snapshot = useSyncExternalStore(subscribeToPlan, getPlanSnapshot, getServerPlanSnapshot);
  const plan = readPlan(snapshot);
  const { destination, total, done, pending } = plan ? getMobilityProgress(plan)
    : { destination: null, total: 0, done: 0, pending: [] };

  return (
    <section id="projets" className="dashboard-projects" aria-labelledby="projects-title">
      <div className="editorial-heading painted-heading" data-scene="projets" data-accent="lavender">
        <div className="painted-heading-art"><BotanicalArtwork scene="projets" sizes="(max-width: 720px) 80vw, 460px" /></div>
        <h2 id="projects-title">Mes projets.</h2>
      </div>
      <div className="activity-grid">
        <article className="capy-panel project-panel" data-accent="lavender">
          <span className="panel-icon"><Compass size={23} aria-hidden="true" /></span>
          <h3>{plan ? destination : "Ton prochain départ"}</h3>
          {plan ? (
            <>
              <p>{mobilityTypes[plan.profile.type]} · {formatDeparture(plan.profile.departure)}</p>
              <label className="project-progress">
                <span>{done} sur {total} tâches cochées</span>
                <progress max={total} value={done} />
              </label>
              <Link href={mobilityHref}>Reprendre mon projet</Link>
            </>
          ) : (
            <>
              <p>Aucun projet enregistré sur ce navigateur.</p>
              <Link href={mobilityHref}>Préparer une mobilité</Link>
            </>
          )}
        </article>

        <article className="capy-panel tasks-panel">
          <span className="panel-icon" data-accent="lime"><ClipboardList size={23} aria-hidden="true" /></span>
          <h3>Démarches à faire</h3>
          {pending.length > 0 ? (
            <>
              <ul>{pending.slice(0, 3).map((task) => <li key={task.id}>{task.title}</li>)}</ul>
              <Link href={mobilityHref + "#mobility-checklist-title"}>Ouvrir ma checklist</Link>
            </>
          ) : (
            <p>{plan ? "Toutes les tâches de ta checklist sont cochées." : "Les prochaines tâches s’afficheront ici après la création d’une checklist."}</p>
          )}
        </article>

        <article id="opportunites" className="capy-panel opportunities-panel">
          <span className="panel-icon" data-accent="pink"><Ticket size={23} aria-hidden="true" /></span>
          <h3>Opportunités</h3>
          <p>Retrouve les recherches liées à ton parcours.</p>
          {pending.some((task) => task.id === "housing-options") ? (
            <Link href="/rubriques/logement">Logement</Link>
          ) : (
            <Link href="/rubriques/emploi">Stages et emplois</Link>
          )}
        </article>
      </div>
      <BrowserDataTransfer />
    </section>
  );
}
