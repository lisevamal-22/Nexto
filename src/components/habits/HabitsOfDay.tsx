"use client";
import Link from "next/link";
import { useMemo } from "react";
import { clock, dayOf } from "@/domain/dates";
import { byMoment, habitsToday, historyOf, isDue, isLive, isRoutineDay, logOn, nextDay, planAt, routineDay } from "@/domain/habits";
import type { Habit } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";
import { dayText } from "./HabitActions";
import { HabitList } from "./HabitRow";
import { dayProgress, RoutineToday, routineWhen } from "./RoutineCard";

/** One folded line in the day. Habits never take up time here unless a slot was reserved. */
export function HabitsOfDay({ day, now }: { day: string; now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const today = dayOf(now);
  const { routines, habits } = useMemo(() => {
    if (day === today) { const { routines: own, open } = habitsToday(snapshot, now); return { routines: own, habits: open }; }
    const all = Object.values(snapshot.habits);
    if (day < today) return { routines: [], habits: all.filter((habit) => logOn(snapshot.habitLogs, habit.id, day)) };
    const own = Object.values(snapshot.routines).filter((routine) => isRoutineDay(routine, day)).sort(byMoment);
    const inside = new Set(own.flatMap((routine) => routine.habitIds));
    // Only what has a day of its own. "Three times a week" can be any day, so it says nothing about this one.
    const falls = (habit: Habit) => { const history = historyOf(snapshot.habitLogs, habit.id); return planAt(habit, day).rule.kind === "weekdays" ? isDue(habit, history, day) : planAt(habit, day).rule.kind === "every" && nextDay(habit, history, today) === day; };
    return { routines: own, habits: all.filter((habit) => !inside.has(habit.id) && isLive(habit, day) && falls(habit)) };
  }, [snapshot, day, today, now]);
  if (!routines.length && !habits.length) return null;
  return (
    <details className="fold habits-of-day"><summary>Hábitos y rutinas</summary>
      {day === today ? <>{routines.map((routine) => <section key={routine.id}><h3>{routine.name}</h3><p className="muted">{routineWhen(routine)}</p><RoutineToday routine={routine} now={now} /></section>)}{habits.length > 0 && <HabitList habits={habits} now={now} />}</>
        : <ul className="rows">{routines.map((routine) => <li key={routine.id}><Link href={`/habitos/rutina/${routine.id}`}>{routine.name}</Link><small>{routineWhen(routine)}</small></li>)}{habits.map((habit) => <li key={habit.id}><Link href={`/habitos/${habit.id}`}>{habit.name}</Link><small>{day < today ? dayText(habit, logOn(snapshot.habitLogs, habit.id, day)) : ""}</small></li>)}</ul>}
    </details>
  );
}
/** The week only shows routines with a time. They do not count for how full a day is. */
export function WeekRoutines({ day, today }: { day: string; today: string }) {
  const snapshot = useApp((state) => state.snapshot);
  if (!preferencesOf(snapshot).habitsInCalendar) return null;
  const routines = Object.values(snapshot.routines).filter((routine) => routine.time && isRoutineDay(routine, day)).sort(byMoment);
  return <>{routines.map((routine) => { const progress = routineDay(routine, snapshot, day); return <Link key={routine.id} href={`/habitos/rutina/${routine.id}`} className="entry entry-routine"><small>Rutina {clock(routine.time!)}{day <= today && progress.done > 0 ? `, ${dayProgress(progress)}` : ""}</small><span>{routine.name}</span></Link>; })}</>;
}
