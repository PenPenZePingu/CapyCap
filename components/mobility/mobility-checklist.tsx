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
  const groups = context ? buildChecklist(context) : [];
  const completed = new Set(completedIds);
  const tasks = groups.flatMap(({ tasks }) => tasks);
  const done = tasks.filter(({ id }) => completed.has(id)).length;
  const sources = context ? getOfficialResources(context.profile) : [];

  return (
    <section className={"module-card " + styles.panel} aria-labelledby="mobility-checklist-title">
      <div className={styles.sectionHeading}>
        <span className="section-icon" data-tone="green"><ClipboardList size={22} aria-hidden="true" /></span>
        <h2 id="mobility-checklist-title" tabIndex={-1} ref={headingRef}>Ma checklist</h2>
      </div>
      {context ? (
        <>
          <p className={styles.description}>
            {context.countryNames[context.profile.destination]} · {mobilityTypes[context.profile.type]} · {formatDuration(context.profile)} · Départ le {formatDeparture(context.profile.departure)}
          </p>
          <div className={styles.progress}>
            <p role="status">
              <strong>{done} / {tasks.length} tâches cochées</strong>
              <span>{Math.round(100 * done / tasks.length)} %</span>
            </p>
            <progress max={tasks.length} value={done} aria-label="Progression de la checklist" />
          </div>
          <p className={styles.notice}>
            Confirmez les formalités auprès de l’autorité de destination, les aides auprès de chaque financeur et les documents auprès de l’organisme d’accueil.
          </p>
          <a className="sticker-button mt-3" href="#mobilite-discussion">Consulter les démarches officielles avec Cappy</a>
          {sources.length > 0 && (
            <details className={styles.sources}>
              <summary>Ressources officielles à consulter</summary>
              <ul>
                {sources.map(({ title, url }) => (
                  <li key={url}><a href={url} target="_blank" rel="noopener noreferrer">{title}</a></li>
                ))}
              </ul>
            </details>
          )}
          <div className={styles.taskGroups}>
            {groups.map((group) => (
              <div key={group.id} className={styles.taskGroup}>
                <h3>{group.title}</h3>
                <ul>
                  {group.tasks.map((task) => (
                    <li key={task.id}>
                      <label className={styles.task} data-completed={completed.has(task.id)}>
                        <input type="checkbox" name={task.id} checked={completed.has(task.id)}
                          onChange={(event) => onCheck(task.id, event.target.checked)} />
                        <span>
                          <strong>{task.title}</strong>
                          <span className={styles.taskDetail}>{task.detail}</span>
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
              <strong>Toutes les tâches de ta checklist sont cochées !</strong>
            </div>
          )}
        </>
      ) : (
        <p className={styles.description}>Générez votre checklist à partir du dossier pour afficher les tâches et suivre leur progression.</p>
      )}
    </section>
  );
}
