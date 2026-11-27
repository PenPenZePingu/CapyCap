"use client";

import { ArrowUpRight, CalendarDays, CircleCheck, ClipboardList, Compass, FileText, Heart, X } from "lucide-react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useRef, useState, useSyncExternalStore } from "react";
import { describeDeadline, dueGroup } from "../lib/career/dates";
import { ongoingCareerStatuses } from "../lib/career/contract";
import { getMobilityProgress } from "../lib/mobility/progress";
import { getPlanSnapshot, getServerPlanSnapshot, readPlan, subscribeToPlan } from "../lib/mobility/storage";
import { useWorkspace } from "../lib/personal/use-workspace";
import { dossierHref, favoriteKey } from "../lib/personal/workspace";
import { AnimatedLink } from "./animated-link";
import { PaintedAvatar } from "./botanical-artwork";

function CappySummary() {
  const workspace = useWorkspace();
  const plan = readPlan(useSyncExternalStore(subscribeToPlan, getPlanSnapshot, getServerPlanSnapshot));
  const progress = plan ? getMobilityProgress(plan) : undefined;
  const applications = Object.values(workspace.applications);
  const activeApplications = applications.filter(({ status }) => status === "Offre enregistrée" || ongoingCareerStatuses.has(status));
  const activeIds = new Set(activeApplications.map(({ id }) => id));
  const recordedTasks = Object.values(workspace.tasks);
  const tasks = recordedTasks.filter(({ done, applicationId }) => !done && activeIds.has(applicationId));
  const lastCompleted = recordedTasks.filter(({ done }) => done).sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const deadlines = [
    ...tasks.filter(({ due }) => due?.date).map(({ title, due, applicationId, id }) =>
      ({ title, due, href: dossierHref(applicationId, "#" + encodeURIComponent(id)) })),
    ...applications.filter((app) => app.due?.date && ["Offre enregistrée", "Candidature en préparation", "Prête à envoyer"].includes(app.status))
      .map((app) => ({ title: app.offer.title, due: app.due, href: dossierHref(app.id, "#dossier") })),
    ...activeApplications.filter((app) => app.interview?.date)
      .map((app) => ({ title: "Entretien · " + app.offer.employer, due: app.interview, href: dossierHref(app.id, "#dossier") })),
  ];
  const upcoming = deadlines.filter(({ due }) => dueGroup(due) > 0).sort((a, b) =>
    (a.due?.date ?? "").localeCompare(b.due?.date ?? "") || (a.due?.time ?? "23:59").localeCompare(b.due?.time ?? "23:59"))[0];
  const overdue = deadlines.find(({ due }) => dueGroup(due) === 0);
  const priority = tasks.find((task) => task.priority === "Haute" || workspace.favorites[favoriteKey("task", task.id)]) ?? tasks[0];
  const recentApplication = activeApplications.sort((a, b) => b.created.localeCompare(a.created))[0];
  const recentDocument = Object.values(workspace.documents).sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const favoritesCount = Object.keys(workspace.favorites).length;

  if (!tasks.length && !lastCompleted && !progress && !upcoming && !overdue && !recentApplication && !recentDocument && !favoritesCount) {
    return <p className="cappy-summary-bubble">Bienvenue ! Enregistre une offre, un logement ou un projet pour que je puisse te montrer tes prochaines étapes.</p>;
  }

  return <ul className="cappy-summary-list">
    {overdue && <li><CalendarDays aria-hidden="true" /><div><strong>Échéance en retard</strong>
      <AnimatedLink href={overdue.href}>{overdue.title}</AnimatedLink></div></li>}
    {upcoming && <li><CalendarDays aria-hidden="true" /><div><strong>{describeDeadline(upcoming.due)}</strong>
      <AnimatedLink href={upcoming.href}>{upcoming.title}</AnimatedLink></div></li>}
    {priority && <li><ClipboardList aria-hidden="true" /><div><strong>{tasks.length} {tasks.length === 1 ? "tâche à faire" : "tâches à faire"}</strong>
      <AnimatedLink href={dossierHref(priority.applicationId, "#" + encodeURIComponent(priority.id))}>{priority.title}</AnimatedLink></div></li>}
    {lastCompleted && <li><CircleCheck aria-hidden="true" /><div><strong>Dernière tâche terminée</strong>
      <AnimatedLink href={dossierHref(lastCompleted.applicationId, "#" + encodeURIComponent(lastCompleted.id))}>{lastCompleted.title}</AnimatedLink></div></li>}
    {recentApplication && <li><Heart aria-hidden="true" /><div><strong>{recentApplication.status}</strong>
      <AnimatedLink href={dossierHref(recentApplication.id, "#dossier")}>{recentApplication.offer.title}</AnimatedLink></div></li>}
    {recentDocument && <li><FileText aria-hidden="true" /><div><strong>Dernier document mis à jour</strong>
      <AnimatedLink href={dossierHref(recentDocument.applicationId, "&onglet=documents#career-documents")}>
        {recentDocument.draft.title || "Voir mes documents"}
      </AnimatedLink></div></li>}
    {favoritesCount > 0 && <li><Heart aria-hidden="true" /><AnimatedLink href="#rappels">{favoritesCount} {favoritesCount === 1 ? "favori enregistré" : "favoris enregistrés"}</AnimatedLink></li>}
    {progress && <li><Compass aria-hidden="true" /><div><strong>Mobilité · {progress.destination}</strong>
      <AnimatedLink href="/rubriques/mobilite#mobility-checklist-title">{progress.done} sur {progress.total} tâches cochées</AnimatedLink></div></li>}
  </ul>;
}

export function HomeCappy() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const visible = useInView(trigger, { amount: .15 });
  const reduced = useReducedMotion();

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div className="home-cappy" data-visible={visible} onKeyDown={(event) => {
    if (open && event.key === "Escape") { event.stopPropagation(); close(); }
  }}>
    <button ref={trigger} type="button" className="home-cappy-trigger" aria-expanded={open}
      aria-controls={open ? "home-cappy-summary" : undefined} onClick={() => setOpen((current) => !current)}>
      <span><PaintedAvatar /> Parler à Cappy</span>
    </button>
    <AnimatePresence initial={false}>
      {open && <motion.section className="cappy-summary" id="home-cappy-summary" aria-labelledby="home-cappy-title"
        initial={reduced ? false : { opacity: 0, y: 10, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={reduced ? undefined : { opacity: 0, y: 6 }} transition={{ duration: reduced ? 0 : .2 }}>
        <header><PaintedAvatar />
          <h2 id="home-cappy-title">Ton point avec Cappy</h2>
          <button type="button" aria-label="Fermer le point Cappy" onClick={close}><X size={19} aria-hidden="true" /></button>
        </header>
        <CappySummary />
        <AnimatedLink className="cappy-summary-link" href="#assistant" onClick={() => setOpen(false)}>
          Ouvrir le chat <ArrowUpRight size={15} aria-hidden="true" />
        </AnimatedLink>
      </motion.section>}
    </AnimatePresence>
  </div>;
}
