"use client";
import { useT } from "../lib/i18n/client";


import { CalendarDays, CircleCheck, ClipboardList, Compass, FileText, Heart } from "lucide-react";
import { useInView } from "motion/react";
import { createContext, useContext, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { describeDeadline, dueGroup } from "../lib/career/dates";
import { ongoingCareerStatuses } from "../lib/career/contract";
import { getMobilityProgress } from "../lib/mobility/progress";
import { getPlanSnapshot, getServerPlanSnapshot, readPlan, subscribeToPlan } from "../lib/mobility/storage";
import { useWorkspace } from "../lib/personal/use-workspace";
import { dossierHref, favoriteKey } from "../lib/personal/workspace";
import { AnimatedLink } from "./animated-link";
import { PaintedAvatar } from "./botanical-artwork";

export function CappySummary() {
  const t = useT();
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
    return <p className="cappy-summary-bubble">{t("Bienvenue ! Enregistre une offre, un logement ou un projet pour que je puisse te montrer tes prochaines étapes.")}</p>;
  }

  return <ul className="cappy-summary-list">
    {overdue && <li><CalendarDays aria-hidden="true" /><div><strong>{t("Échéance en retard")}</strong>
      <AnimatedLink href={overdue.href}>{t(overdue.title)}</AnimatedLink></div></li>}
    {upcoming && <li><CalendarDays aria-hidden="true" /><div><strong>{t(describeDeadline(upcoming.due))}</strong>
      <AnimatedLink href={upcoming.href}>{t(upcoming.title)}</AnimatedLink></div></li>}
    {priority && <li><ClipboardList aria-hidden="true" /><div><strong>{t(tasks.length)} {t(tasks.length === 1 ? "tâche à faire" : "tâches à faire")}</strong>
      <AnimatedLink href={dossierHref(priority.applicationId, "#" + encodeURIComponent(priority.id))}>{t(priority.title)}</AnimatedLink></div></li>}
    {lastCompleted && <li><CircleCheck aria-hidden="true" /><div><strong>{t("Dernière tâche terminée")}</strong>
      <AnimatedLink href={dossierHref(lastCompleted.applicationId, "#" + encodeURIComponent(lastCompleted.id))}>{t(lastCompleted.title)}</AnimatedLink></div></li>}
    {recentApplication && <li><Heart aria-hidden="true" /><div><strong>{t(recentApplication.status)}</strong>
      <AnimatedLink href={dossierHref(recentApplication.id, "#dossier")}>{t(recentApplication.offer.title)}</AnimatedLink></div></li>}
    {recentDocument && <li><FileText aria-hidden="true" /><div><strong>{t("Dernier document mis à jour")}</strong>
      <AnimatedLink href={dossierHref(recentDocument.applicationId, "&onglet=documents#career-documents")}>
        {t(recentDocument.draft.title || "Voir mes documents")}
      </AnimatedLink></div></li>}
    {favoritesCount > 0 && <li><Heart aria-hidden="true" /><AnimatedLink href="#rappels">{t(favoritesCount)} {t(favoritesCount === 1 ? "favori enregistré" : "favoris enregistrés")}</AnimatedLink></li>}
    {progress && <li><Compass aria-hidden="true" /><div><strong>{t("Mobilité · ")}{t(progress.destination)}</strong>
      <AnimatedLink href="/rubriques/mobilite#mobility-checklist-title">{t(progress.done)}{t(" sur ")}{t(progress.total)}{t(" tâches cochées")}</AnimatedLink></div></li>}
  </ul>;
}

type HomeCappyPanel = {
  open: boolean;
  show: () => void;
  close: (returnFocus?: boolean) => void;
};

const HomeCappyContext = createContext<HomeCappyPanel | null>(null);
const triggerId = "home-cappy-trigger";

export function HomeCappyProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) requestAnimationFrame(() => document.getElementById(triggerId)?.focus({ preventScroll: true }));
  }

  return <HomeCappyContext.Provider value={{ open, show: () => setOpen(true), close }}>
    {t(children)}
  </HomeCappyContext.Provider>;
}

export function useHomeCappyPanel() {
  const panel = useContext(HomeCappyContext);
  if (!panel) throw new Error("HomeCappyProvider is required.");
  return panel;
}

export function HomeCappy() {
  const t = useT();
  const panel = useHomeCappyPanel();
  const scene = useRef<HTMLDivElement>(null);
  const visible = useInView(scene, { amount: .15 });

  return <div className="home-cappy" ref={scene} data-visible={visible}>
    <button id={triggerId} type="button" className="home-cappy-trigger" aria-haspopup="dialog" aria-expanded={panel.open}
      aria-controls={panel.open ? "cappy-inline-chat" : undefined} onClick={panel.show}>
      <span><PaintedAvatar />{t(" Parler à Cappy")}</span>
    </button>
  </div>;
}
