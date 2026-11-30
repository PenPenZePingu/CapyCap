"use client";

import { useT } from "../../lib/i18n/client";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { dateAfter, eventDate } from "../../lib/events/contract";
import { intervalsForDay, localToday, minuteLabel, newPlanningDraft, weekStart, type PlanningDraft, type PlanningItem } from "../../lib/planning/contract";
import { today, validDate } from "../../lib/student-support/budget";
import { updateSupport, useStudentSupport } from "../../lib/student-support/store";
import { PlanningChat } from "./planning-chat";
import { PlanningDialog } from "./planning-dialog";
import styles from "./planning.module.css";

const hours = Array.from({ length: 24 }, (_, hour) => hour);
const hourHeight = 42;

function Slot({ item, start, end, column, width, onOpen }: ReturnType<typeof intervalsForDay>[number] & { onOpen: () => void }) {
  const t = useT();
  const position = {
    top: `${start / 14.4}%`, height: `${(end - start) / 14.4}%`,
    left: `${column / width * 100}%`, width: `${100 / width}%`,
  } satisfies CSSProperties;
  return <button type="button" className={styles.slot} style={position} data-category={item.category}
    onClick={onOpen} aria-label={t(`${item.title}, ${minuteLabel(start)} à ${minuteLabel(end)}`)}
    title={item.title + " · " + minuteLabel(start) + " – " + minuteLabel(end)}>
    <strong>{item.title}</strong><small>{minuteLabel(start)} – {minuteLabel(end)}</small>
  </button>;
}

export function Planning() {
  const t = useT();
  const dayFormat = new Intl.DateTimeFormat(t.formatLocale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const { planning } = useStudentSupport();
  const [day, setDay] = useState(today);
  const [now, setNow] = useState(today);
  const [draft, setDraft] = useState<{ fields: PlanningDraft; item?: PlanningItem }>();
  const scroller = useRef<HTMLDivElement>(null);
  const days = Array.from({ length: 7 }, (_, index) => dateAfter(weekStart(day), index));
  const entries = Object.values(planning);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const current = localToday();
      function goToLinkedWeek() {
        const date = new URLSearchParams(window.location.search).get("planning");
        if (date && validDate(date)) setDay(date);
      }
      setNow(current);
      setDay(current);
      goToLinkedWeek();
      if (scroller.current) scroller.current.scrollTop = 7 * hourHeight;
      window.addEventListener("popstate", goToLinkedWeek);
      window.addEventListener("hashchange", goToLinkedWeek);
      cleanup = () => {
        window.removeEventListener("popstate", goToLinkedWeek);
        window.removeEventListener("hashchange", goToLinkedWeek);
      };
    });
    let cleanup: (() => void) | undefined;
    return () => { cancelAnimationFrame(frame); cleanup?.(); };
  }, []);

  function add(date = day, hour?: number) { setDraft({ fields: newPlanningDraft(date, hour) }); }

  function save(fields: PlanningDraft) {
    const previous = draft?.item;
    const id = previous?.id ?? crypto.randomUUID();
    const item = { ...previous, ...fields, id };
    const saved = updateSupport((state) => ({
      ...state, planning: { ...state.planning, [id]: item },
      entries: previous?.event ? state.entries.map((entry) =>
        entry.id === id && entry.planned && entry.date === previous.startDate ? { ...entry, date: item.startDate } : entry) : state.entries,
    }));
    if (saved) { setDay(fields.startDate); setDraft(undefined); }
    return saved;
  }

  function remove(item: PlanningItem) {
    const saved = updateSupport((state) => {
      const planning = { ...state.planning };
      delete planning[item.id];
      return { ...state, planning };
    });
    if (saved) setDraft(undefined);
    return saved;
  }

  const agendaTitle = t(`Semaine du ${eventDate(days[0], t.formatLocale)} au ${eventDate(days[6], t.formatLocale)}`);
  return <section id="planning" className={styles.planning} aria-labelledby="planning-title">
    <header className={styles.heading}>
      <h2 id="planning-title"><CalendarDays size={26} aria-hidden="true" /> {t("Mon planning")}</h2>
      <div className={styles.toolbar}>
        <button type="button" disabled>{t("Connexion Google Agenda (arrive bientôt)")}</button>
        <button className={styles.primary} type="button" onClick={() => add()}><Plus size={18} aria-hidden="true" /> {t("Ajouter un créneau")}</button>
      </div>
    </header>
    <PlanningChat showDate={setDay} />
    <div className={styles.controls}>
      <div className={styles.toolbar} aria-label={t("Navigation du planning")} role="group">
        <button className={styles.weekButton} type="button" onClick={() => setDay((current) => dateAfter(current, -7))}>
          <ChevronLeft size={18} aria-hidden="true" /> {t("Semaine précédente")}
        </button>
        <button className={styles.weekButton} type="button" onClick={() => setDay((current) => dateAfter(current, 7))}>
          {t("Semaine suivante")} <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setDay(localToday())}>{t("Aujourd’hui")}</button>
        <label className={styles.jump}>{t("Aller à une date")}<input type="date" value={day} onChange={(e) => { if (validDate(e.target.value)) setDay(e.target.value); }} /></label>
      </div>
      <p className={styles.week} aria-live="polite">{agendaTitle}</p>
    </div>
    <div className={styles.scroll} ref={scroller} role="region" aria-label={t("Agenda hebdomadaire")} tabIndex={0}>
      <div className={styles.grid} style={{ "--hour-height": hourHeight + "px" } as CSSProperties}>
        <div className={styles.corner} aria-hidden="true" />
        {days.map((date) => <div className={styles.day} data-today={date === now} key={date}>
          <button type="button" onClick={() => add(date)} aria-label={t(`Ajouter un créneau le ${eventDate(date, t.formatLocale)}`)}>
            <time dateTime={date}>{dayFormat.format(new Date(date))}</time><Plus size={14} aria-hidden="true" />
          </button>
        </div>)}
        <div className={styles.times} aria-hidden="true">{hours.map((hour) => <span key={hour}>{minuteLabel(hour * 60)}</span>)}</div>
        {days.map((date) => <div className={styles.dayColumn} data-date={date} key={date}>
          {hours.map((hour) => <button className={styles.hour} key={hour} type="button" tabIndex={-1}
            aria-label={t(`${eventDate(date, t.formatLocale)} à ${minuteLabel(hour * 60)}`)} onClick={() => add(date, hour)} />)}
          {intervalsForDay(entries, date).map((interval) => <Slot key={interval.item.id} {...interval}
            onOpen={() => setDraft({ fields: interval.item, item: interval.item })} />)}
        </div>)}
      </div>
    </div>
    {draft && <PlanningDialog initial={draft.fields} heading={draft.item ? t("Modifier le créneau") : t("Ajouter au planning")}
      dates={draft.item?.event?.dates} lockDetails={Boolean(draft.item?.event)} onSave={save} onCancel={() => setDraft(undefined)}
      onDelete={draft.item ? () => remove(draft.item!) : undefined} />}
  </section>;
}
