import { CalendarDays, Heart, MapPin } from "lucide-react";
import { describeDeadline } from "../../lib/career/dates";
import { eventAnchor, eventDate, type EventListing, type SavedEvent } from "../../lib/events/contract";
import { eventDates, planningHref, type PlanningItem } from "../../lib/planning/contract";
import { money } from "../../lib/student-support/budget";
import styles from "../career/career.module.css";
import eventStyles from "./events.module.css";

export function EventCard({ item, saved, slot, anchor = false, onChange, onPlan }: {
  item: EventListing; saved?: SavedEvent; slot?: PlanningItem; anchor?: boolean;
  onPlan: (item: EventListing) => void;
  onChange: (item: EventListing, flag: "favorite" | "attending", value: boolean) => void;
}) {
  const price = item.cents === undefined ? "Tarif non confirmé" : item.cents === 0 ? "Gratuit" :
    (item.fromPrice ? "À partir de " : "") + money(item.cents);
  const dates = eventDates(item);
  return <article className={styles.offer + " " + eventStyles.card} id={anchor ? eventAnchor(item.id) : undefined}>
    <div className={styles.offerArt + " " + eventStyles.art}>
      <CalendarDays size={45} aria-hidden="true" />
      <button className={styles.heart} type="button" aria-pressed={Boolean(saved?.favorite)}
        aria-label={saved?.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
        onClick={() => onChange(item, "favorite", !saved?.favorite)}><Heart size={20} fill={saved?.favorite ? "currentColor" : "none"} aria-hidden="true" /></button>
    </div>
    <div className={styles.offerCopy + " " + eventStyles.copy}>
      <p className={styles.muted}>{item.source}</p>
      <h3>{item.title}</h3>
      <p className={styles.place}><MapPin size={15} aria-hidden="true" /> {item.city}{item.venue ? " · " + item.venue : ""}</p>
      <p><time dateTime={dates.from}>{eventDate(dates.from)}</time>{dates.to !== dates.from &&
        <> – <time dateTime={dates.to}>{eventDate(dates.to)}</time></>}</p>
      <div className={styles.pills}><span>{item.type}</span><span>{price}</span></div>
      {item.deadline && <p><strong>Inscription jusqu’au {describeDeadline(item.deadline)}</strong></p>}
      {item.description && <details><summary>En savoir plus</summary><p>{item.description}</p></details>}
      <label className={styles.check}><input type="checkbox" checked={Boolean(saved?.attending)}
        onChange={(e) => onChange(item, "attending", e.target.checked)} /> J’y vais</label>
      {saved?.attending && <div className={styles.row}>
        <button type="button" onClick={() => onPlan(item)}>{slot ? "Modifier mon créneau" : "Ajouter au planning"}</button>
        {slot && <a href={planningHref(slot.startDate)}>Voir dans mon planning</a>}
      </div>}
      <a className={styles.action} href={item.url} target="_blank" rel="noopener noreferrer">Voir l’événement ↗</a>
    </div>
  </article>;
}
