"use client";

import { useT } from "../../lib/i18n/client";
import { ClipboardList } from "lucide-react";
import type { Ref } from "react";
import { buildChecklist } from "../../lib/mobility/checklist";
import { formatDeparture, formatDuration, mobilityTypes, type MobilityContext } from "../../lib/mobility/profile";
import { getOfficialResources } from "../../lib/mobility/resources";
import { CapyMascot } from "../capy-mascot";
import styles from "./mobility.module.css";

type ChecklistProps = {
  context: MobilityContext | null;
  completedIds: string[];
  onCheck: (id: string, checked: boolean) => void;
  headingRef: Ref<HTMLHeadingElement>;
  celebrate: boolean;
};

export function MobilityChecklist({ context, completedIds, onCheck, headingRef, celebrate }: ChecklistProps) {
  const t = useT();
  const groups = context ? buildChecklist(context) : [];
  const completed = new Set(completedIds);
  const tasks = groups.flatMap(({ tasks }) => tasks);
  const done = tasks.filter(({ id }) => completed.has(id)).length;
  const sources = context ? getOfficialResources(context.profile) : [];

  return (
    <section className={"module-card " + styles.panel} aria-labelledby="mobility-checklist-title">
      <div className={styles.sectionHeading}>
        <span className="section-icon" data-tone="green"><ClipboardList size={22} aria-hidden="true" /></span>
        <h2 id="mobility-checklist-title" tabIndex={-1} ref={headingRef}>{t("Ma checklist")}</h2>
      </div>
      {context ? (
        <>
          <p className={styles.description}>
            {t(context.countryNames[context.profile.destination])} · {t(mobilityTypes[context.profile.type])} · {t(formatDuration(context.profile, t.locale))}{t(" · Départ le ")}{t(formatDeparture(context.profile.departure, t.formatLocale))}
          </p>
          <div className={styles.progress}>
            <p role="status">
              <strong>{t(done)} / {t(tasks.length)}{t(" tâches cochées")}</strong>
              <span>{t(Math.round(100 * done / tasks.length))} %</span>
            </p>
            <progress max={tasks.length} value={done} aria-label={t("Progression de la checklist")} />
          </div>
          <p className={styles.notice}>{t("Confirmez les formalités auprès de l’autorité de destination, les aides auprès de chaque financeur et les documents auprès de l’organisme d’accueil.")}</p>
          <a className="sticker-button mt-3" href="#mobilite-discussion">{t("Consulter les démarches officielles avec Cappy")}</a>
          {sources.length > 0 && (
            <details className={styles.sources}>
              <summary>{t("Ressources officielles à consulter")}</summary>
              <ul>
                {sources.map(({ title, url }) => (
                  <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{t(title)}</a></li>
                ))}
              </ul>
            </details>
          )}
          <div className={styles.taskGroups}>
            {groups.map((group) => (
              <div key={group.id} className={styles.taskGroup}>
                <h3>{t(group.title)}</h3>
                <ul>
                  {group.tasks.map((task) => (
                    <li key={task.id}>
                      <label className={styles.task} data-completed={completed.has(task.id)}>
                        <input type="checkbox" name={task.id} checked={completed.has(task.id)}
                          onChange={(event) => onCheck(task.id, event.target.checked)} />
                        <span>
                          <strong>{t(task.title)}</strong>
                          <span className={styles.taskDetail}>{t(task.detail)}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {done === tasks.length && (
            <div className={styles.completion} role="status">
              <CapyMascot size="sm" mood={celebrate ? "celebrating" : "idle"} />
              <strong>{t("Toutes les tâches de ta checklist sont cochées !")}</strong>
            </div>
          )}
        </>
      ) : (
        <p className={styles.description}>{t("Générez votre checklist à partir du dossier pour afficher les tâches et suivre leur progression.")}</p>
      )}
    </section>
  );
}
