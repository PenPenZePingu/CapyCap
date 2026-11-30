"use client";
import { useT } from "../../lib/i18n/client";


import { eventAnchor, eventsPath } from "../../lib/events/contract";
import { planningHref } from "../../lib/planning/contract";
import { useStudentSupport } from "../../lib/student-support/store";
import { CalendarDays, BriefcaseBusiness, Heart, House, ListChecks } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { describeDeadline, dueGroup, dueGroups, type Deadline } from "../../lib/career/dates";
import { useWorkspace } from "../../lib/personal/use-workspace";
import { dossierHref, favoriteKey, homeAnchor, setFavorite, workspaceErrorEvent } from "../../lib/personal/workspace";
import { AnimatedLink } from "../animated-link";
import { ChapterScenery } from "../botanical-artwork";
import { TaskRow } from "./applications";
import styles from "./career.module.css";

function Section({ title, icon, items, empty }: { title: string; icon: ReactNode; items: ReactNode[]; empty: string }) {
  const t = useT();
  return <section className={styles.reminderPanel + " world-note"}>
    <h3 className={styles.row}>{t(icon)}{t(title)}</h3>
    {items.length ? <div className={styles.stack}>{t(items.slice(0, 3))}{items.length > 3 &&
      <details><summary>{t("Tout voir (")}{t(items.length)})</summary><div className={styles.stack}>{t(items.slice(3))}</div></details>}</div> : <p>{t(empty)}</p>}
  </section>;
}

export function PersonalReminders() {
  const t = useT();
  const state = useWorkspace();
  const { events, planning } = useStudentSupport();
  const [error, setError] = useState(false);
  useEffect(() => {
    const listener = () => setError(true);
    window.addEventListener(workspaceErrorEvent, listener);
    return () => window.removeEventListener(workspaceErrorEvent, listener);
  }, []);
  const favorites = Object.values(state.favorites);
  const apps = favorites.flatMap(({ kind, id }) => kind === "career" && state.applications[id] ? [state.applications[id]] : [])
    .sort((a, b) => dueGroup(a.due) - dueGroup(b.due) || (a.due?.date ?? "~").localeCompare(b.due?.date ?? "~"));
  const tasks = favorites.flatMap(({ kind, id }) => kind === "task" && state.tasks[id] ? [state.tasks[id]] : [])
    .sort((a, b) => dueGroup(a.due) - dueGroup(b.due) || (a.due?.date ?? "~").localeCompare(b.due?.date ?? "~") ||
      Number(b.priority === "Haute") - Number(a.priority === "Haute"));
  const activeTasks = tasks.filter(({ done }) => !done);
  const doneTasks = tasks.filter(({ done }) => done);
  const applying = apps.filter(({ status }) => ["Offre enregistrée", "Candidature en préparation", "Prête à envoyer"].includes(status));
  const appDue = applying.filter((app) => app.due?.date && !activeTasks.some((task) =>
    task.applicationId === app.id && task.role === "send" && task.due?.date === app.due?.date && task.due?.time === app.due?.time));
  const deadlines: { id: string; label: string; link: string; due: Deadline }[] = [
    ...appDue.map((app) => ({ id: app.id, label: app.offer.title, link: dossierHref(app.id, "#dossier"), due: app.due! })),
    ...apps.filter((app) => app.interview?.date).map((app) => ({ id: "interview:" + app.id,
      label: "Entretien · " + app.offer.employer, link: dossierHref(app.id, "#dossier"), due: app.interview! })),
    ...Object.values(state.tasks).filter((task) => !task.done && !!task.due?.date && !state.favorites[favoriteKey("task", task.id)] &&
      applying.some((app) => app.id === task.applicationId) &&
      (task.role !== "send" || !appDue.some((app) => app.id === task.applicationId && app.due?.date === task.due?.date)))
      .map((task) => ({ id: task.id, label: task.title, link: dossierHref(task.applicationId, "#" + encodeURIComponent(task.id)), due: task.due! })),
  ];
  for (const { listing } of Object.values(events)) {
    if (listing.deadline?.date) deadlines.push({
      id: "event:" + listing.id, label: t("Inscription") + " · " + listing.title,
      link: eventsPath + "#" + eventAnchor(listing.id), due: listing.deadline,
    });
  }
  deadlines.sort((a, b) => dueGroup(a.due) - dueGroup(b.due) || (a.due.date ?? "").localeCompare(b.due.date ?? "") ||
    (a.due.time ?? "23:59").localeCompare(b.due.time ?? "23:59"));
  const homes = favorites.flatMap(({ kind, id }) => kind === "housing" && state.homes[id] ?
    [{ id, ...state.homes[id] }] : []);
  return <section id="rappels" className={styles.reminders + " painted-chapter"} aria-labelledby="cappy-reminder-title">
    <ChapterScenery scene="rappels" />
    <header className={styles.reminderHeader + " chapter-heading"}>
      <div><h2 id="cappy-reminder-title">{t("Cappy te rappelle !")}</h2><p>{t("Retrouve tes favoris, tes tâches et les prochaines échéances.")}</p></div>
    </header>
    {error && <p role="alert" className={styles.alert}>{t("Le navigateur n’a pas pu enregistrer cette modification.")}</p>}
    <div className={styles.reminderGrid}>
      <Section title={t("Mes tâches prioritaires")} icon={<ListChecks size={23} aria-hidden="true" />} empty="Les tâches mises en favori apparaîtront ici."
        items={activeTasks.map((task) => <div className={styles.stack} key={task.id}><TaskRow task={task} compact favorite />
          <AnimatedLink href={dossierHref(task.applicationId, "#" + encodeURIComponent(task.id))}>{t("Ouvrir la candidature")}</AnimatedLink></div>)} />
      <Section title={t("Mes échéances")} icon={<CalendarDays size={23} aria-hidden="true" />} empty="Aucune autre échéance enregistrée."
        items={deadlines.map((item) => <article className={styles.smallTile} key={item.id}>
          <span className={styles.tag} data-urgent={dueGroup(item.due) <= 2}>{t(dueGroups[dueGroup(item.due)])}</span>
          <AnimatedLink href={item.link}>{t(item.label)}</AnimatedLink><p>{t(describeDeadline(item.due, t.formatLocale))}</p></article>)} />
      <Section title={t("Rappels du planning")} icon={<CalendarDays size={23} aria-hidden="true" />} empty={t("Coche le rappel sur un créneau de ton planning.")}
        items={Object.values(planning).filter((item) => item.remind)
          .sort((a, b) => (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime))
          .map((item) => <article className={styles.smallTile} key={item.id}>
            <a href={planningHref(item.startDate)}><strong>{item.title}</strong></a>
            <p>{describeDeadline({ date: item.startDate, time: item.startTime, origin: "manual" }, t.formatLocale)}</p>
          </article>)} />
      <Section title={t("Mes opportunités")} icon={<BriefcaseBusiness size={23} aria-hidden="true" />} empty="Enregistre une offre dans Emploi et stages."
        items={apps.map((app) => <article className={styles.smallTile} key={app.id}>
          <AnimatedLink href={dossierHref(app.id, "#dossier")}><strong>{t(app.offer.title)}</strong></AnimatedLink>
          <p>{t(app.offer.employer)} · {t(app.status)}</p>
          <div className={styles.row}><a href={app.offer.url} target="_blank" rel="noopener noreferrer">{t("Annonce")}</a>
            <AnimatedLink href={dossierHref(app.id, "&onglet=documents#career-documents")}>{t("Documents")}</AnimatedLink>
            <button type="button" aria-label={t("Retirer cette offre des favoris")} onClick={() => setFavorite("career", app.id, false)}><Heart size={16} /></button></div>
        </article>)} />
      <Section title={t("Mes logements")} icon={<House size={23} aria-hidden="true" />} empty="Enregistre une annonce dans Logement."
        items={homes.map(({ id, listing }) => <article className={styles.smallTile} key={id}>
          <AnimatedLink href={"/rubriques/logement#" + encodeURIComponent(homeAnchor(listing))}><strong>{listing.title}</strong></AnimatedLink>
          <p>{t([listing.location, listing.price === undefined ? undefined : listing.price + " € / mois",
            listing.surface === undefined ? undefined : listing.surface + " m²"].filter(Boolean).join(" · "))}</p>
          <div className={styles.row}><a href={listing.url} target="_blank" rel="noopener noreferrer">{t("Annonce")}</a>
            <button type="button" aria-label={t("Retirer ce logement des favoris")} onClick={() => setFavorite("housing", id, false)}><Heart size={16} /></button></div>
        </article>)} />
    </div>
    {doneTasks.length > 0 && <details className={styles.reminderPanel + " world-note"}><summary>{t("Terminées (")}{t(doneTasks.length)})</summary>
      <div className={styles.stack}>{doneTasks.map((task) => <TaskRow key={task.id} task={task} compact favorite />)}</div>
    </details>}
  </section>;
}
