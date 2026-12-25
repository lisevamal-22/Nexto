"use client";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import Link from "next/link";
import { clock, dayOf } from "@/domain/dates";
import { isRoutineDay, logOn, PART_TEXT, routineDay, type RoutineDay } from "@/domain/habits";
import type { Routine } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { HabitRow } from "./HabitRow";

export const routineWhen = (routine: Routine) => [routine.time ? `A las ${clock(routine.time)}` : routine.part ? PART_TEXT[routine.part] : "A cualquier hora"].join("");
export const dayProgress = ({ done, total, percent }: RoutineDay) => `${done} de ${total}, ${percent} %`;

/** Today of a routine: what is done goes first in words, the list keeps its order. */
export function RoutineToday({ routine, now, editing = false }: { routine: Routine; now: Date; editing?: boolean }) {
  const { snapshot, setRoutineHabits, finishRoutine } = useApp();
  const today = dayOf(now), day = routineDay(routine, snapshot, today), active = isRoutineDay(routine, today);
  const list = editing ? routine.habitIds.flatMap((id) => snapshot.habits[id] ?? []) : day.habits;
  const partial = day.habits.filter((habit) => logOn(snapshot.habitLogs, habit.id, today)?.state === "partial").length;
  const move = (index: number, by: number) => { const ids = routine.habitIds.slice(), [id] = ids.splice(index, 1); ids.splice(index + by, 0, id!); setRoutineHabits(routine.id, ids, "Ordenaste los hábitos"); };
  return (
    <>
      {active && (day.done > 0 || partial > 0) && <><p className="routine-progress"><strong>{dayProgress(day)}</strong>{partial > 0 && <span>{partial === 1 ? "Y uno a medias" : `Y ${partial} a medias`}</span>}</p><div className="bar" aria-hidden="true"><span style={{ width: `${day.percent}%` }} /></div></>}
      <ul className="habit-list">{list.map((habit, index) => (
        <HabitRow key={habit.id} habit={habit} now={now} actions={!editing && habit.status === "active"} note={!editing && active && !day.counted.includes(habit) && !logOn(snapshot.habitLogs, habit.id, today) ? "Hoy no toca" : habit.status === "archived" ? "Archivado" : undefined}>
          {editing && <span className="step-tools"><button type="button" className="button quiet icon-only" aria-label={`Subir «${habit.name}»`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={18} aria-hidden /></button><button type="button" className="button quiet icon-only" aria-label={`Bajar «${habit.name}»`} disabled={index === list.length - 1} onClick={() => move(index, 1)}><ArrowDown size={18} aria-hidden /></button><button type="button" className="button quiet icon-only" aria-label={`Sacar «${habit.name}» de la rutina`} onClick={() => setRoutineHabits(routine.id, routine.habitIds.filter((id) => id !== habit.id), `Sacaste «${habit.name}»`)}><X size={18} aria-hidden /></button></span>}
        </HabitRow>))}</ul>
      {!editing && active && list.length > 0 && (day.closed
        ? <p className="item-ask" role="status">{day.done ? `Rutina terminada por hoy: ${day.done === 1 ? "has hecho una cosa" : `has hecho ${day.done} cosas`}.` : "Rutina terminada por hoy."}</p>
        : day.done === day.total && day.total > 0 ? <p className="item-ask" role="status">Rutina completa.</p>
        : <div className="choices">{day.pending.length > 0 && <Link className="button primary" href={`/empezar/rutina/${routine.id}`}>Paso a paso</Link>}<button type="button" className="button" onClick={() => finishRoutine(routine.id)}>Terminar por hoy</button></div>)}
    </>
  );
}
