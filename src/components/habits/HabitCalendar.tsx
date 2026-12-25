"use client";
import { addDays, longDay, weekStart, shortDay } from "@/domain/dates";
import { logOn, pausedOn } from "@/domain/habits";
import type { Habit, Snapshot } from "@/domain/types";
import { dayText } from "./HabitActions";

const SIZE = 15, GAP = 4, STEP = SIZE + GAP;
/** Twelve weeks at a glance: full, half and rest have different shapes, and a day without records is just paper. */
export function HabitCalendar({ habit, logs, today, weeks = 12 }: { habit: Habit; logs: Snapshot["habitLogs"]; today: string; weeks?: number }) {
  const from = addDays(weekStart(today), -7 * (weeks - 1));
  const days = Array.from({ length: weeks * 7 }, (_, index) => addDays(from, index)).filter((day) => day <= today);
  const noted = days.flatMap((day) => { const log = logOn(logs, habit.id, day); return log ? [{ day, log }] : []; });
  const done = noted.filter(({ log }) => log.state === "done").length, half = noted.filter(({ log }) => log.state === "partial").length;
  const text = `Últimas ${weeks} semanas: ${done === 1 ? "1 día hecho" : `${done} días hechos`}${half ? ` y ${half} a medias` : ""}`;
  return (
    <figure className="habit-calendar">
      <svg viewBox={`-1 -1 ${weeks * STEP - GAP + 2} ${7 * STEP - GAP + 2}`} role="img" aria-label={text}>
        {days.map((day, index) => {
          const x = Math.floor(index / 7) * STEP, y = (index % 7) * STEP, state = logOn(logs, habit.id, day)?.state;
          return (
            <g key={day} transform={`translate(${x} ${y})`} className={`day-${state ?? (pausedOn(habit, day) ? "rest" : "none")}`} data-today={day === today || undefined}>
              <rect width={SIZE} height={SIZE} rx={4} />
              {state === "partial" && <path d={`M0 ${SIZE}V8L${SIZE} 8V${SIZE - 4}a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z`} />}
              {state === "done" && <path className="tickmark" d="M4 8l2.6 2.8L11 5" />}
              {state === "skipped" && <path className="dash" d="M5 7.5h5" />}
              {!state && pausedOn(habit, day) && <path className="dash" d="M2 13L13 2" />}
            </g>);
        })}
      </svg>
      <figcaption><span>{shortDay(from)}</span><span>Hoy</span></figcaption>
      <details className="fold"><summary>Verlo como texto</summary><p>{text}.</p>{noted.length > 0 && <ul>{noted.toReversed().map(({ day, log }) => <li key={day}>{longDay(day)}: {dayText(habit, log).toLowerCase()}</li>)}</ul>}</details>
    </figure>
  );
}
export function CalendarLegend() {
  return <p className="legend habit-legend">{([["done", "Hecho"], ["partial", "A medias"], ["skipped", "Ese día no"], ["rest", "En pausa"]] as const).map(([state, label]) => <span key={state}><svg width="16" height="16" viewBox="-.5 -.5 16 16" aria-hidden="true"><g className={`day-${state}`}><rect width="15" height="15" rx="4" />{state === "partial" && <path d="M0 15V8L15 8V11a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z" />}{state === "done" && <path className="tickmark" d="M4 8l2.6 2.8L11 5" />}{state === "skipped" && <path className="dash" d="M5 7.5h5" />}{state === "rest" && <path className="dash" d="M2 13L13 2" />}</g></svg>{label}</span>)}</p>;
}
