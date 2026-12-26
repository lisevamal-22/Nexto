"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DeleteForever } from "@/components/DeleteForever";
import { CalendarLegend, HabitCalendar } from "@/components/habits/HabitCalendar";
import { HabitList, HabitRow } from "@/components/habits/HabitRow";
import { DaysPicker } from "@/components/habits/RuleEditor";
import { dayProgress, RoutineToday, routineWhen } from "@/components/habits/RoutineCard";
import { ProjectMark } from "@/components/ProjectMark";
import { dayOf } from "@/domain/dates";
import { PART_LABEL } from "@/domain/dayparts";
import { byMoment, habitsToday, historyOf, isMoment, isRoutineDay, number, partIn, pausedOn, planAt, rhythmOf, routineDay, ruleOf, ruleText } from "@/domain/habits";
import type { DayPart, Habit } from "@/domain/types";
import { useApp } from "@/state/app-store";

type View = { now: Date };
const newest = (a: Habit, b: Habit) => b.createdAt.localeCompare(a.createdAt);

export function TodayHabits({ now }: View) {
  const snapshot = useApp((state) => state.snapshot);
  const today = dayOf(now);
  const { routines, open, settled } = useMemo(() => habitsToday(snapshot, now), [snapshot, now]);
  const finished = (id: string) => { const day = routineDay(snapshot.routines[id]!, snapshot, today); return day.closed || (day.total > 0 && day.done === day.total); };
  const current = routines.find((routine) => isMoment(routine, now) && !finished(routine.id));
  const others = routines.filter((routine) => routine !== current);
  const fixed = open.filter((habit) => ["weekdays", "every"].includes(planAt(habit, today).rule.kind)), free = open.filter((habit) => !fixed.includes(habit));
  if (!Object.values(snapshot.habits).some((habit) => habit.status === "active") && !routines.length) return <p className="empty">Todavía no hay hábitos. Escribe algo que te gustaría practicar y cada cuánto, por ejemplo «caminar 2 veces por semana».</p>;
  const loose = [...fixed, ...free];
  return (
    <>
      {current && <section className="routine-now" aria-labelledby="rutina-ahora"><div className="section-head"><h2 id="rutina-ahora"><Link href={`/habitos/rutina/${current.id}`}>{current.name}</Link></h2><p>{routineWhen(current)}</p></div><RoutineToday routine={current} now={now} /></section>}
      <section><h2>{current ? "Aparte de la rutina" : "Si te apetece hoy"}</h2>{loose.length ? <HabitList habits={loose} now={now} drops /> : <p className="muted">{settled.length ? "Nada más por hoy." : "Hoy no toca nada suelto."}</p>}</section>
      {others.length > 0 && <section><h2>{current ? "Otras rutinas de hoy" : "Rutinas de hoy"}</h2>{others.map((routine) => <details key={routine.id} className="fold routine-fold"><summary>{routine.name}<small>{[routineWhen(routine), finished(routine.id) ? "Terminada por hoy" : routineDay(routine, snapshot, today).done > 0 && dayProgress(routineDay(routine, snapshot, today))].filter(Boolean).join(". ")}</small></summary><RoutineToday routine={routine} now={now} /></details>)}</section>}
      {settled.length > 0 && <details className="fold"><summary>Ya apuntado hoy ({settled.length})</summary><HabitList habits={settled} now={now} first={20} /></details>}
    </>
  );
}

export function AllHabits({ now }: View) {
  const { snapshot, resumeHabit, restoreHabit } = useApp();
  const today = dayOf(now), all = Object.values(snapshot.habits).sort(newest);
  const archived = all.filter((habit) => habit.status === "archived"), live = all.filter((habit) => habit.status === "active");
  const resting = live.filter((habit) => pausedOn(habit, today)), active = live.filter((habit) => !resting.includes(habit));
  return (
    <>
      <section><h2>Activos</h2>{active.length ? <HabitList habits={active} now={now} first={20} more /> : <p className="muted">Ninguno ahora mismo.</p>}</section>
      {resting.length > 0 && <section><h2>En pausa</h2><ul className="habit-list">{resting.map((habit) => <HabitRow key={habit.id} habit={habit} now={now} actions={false}><button type="button" className="button" onClick={() => resumeHabit(habit.id)}>Retomar</button></HabitRow>)}</ul></section>}
      {archived.length > 0 && <details className="fold"><summary>Archivados ({archived.length})</summary><ul className="habit-list">{archived.map((habit) => <HabitRow key={habit.id} habit={habit} now={now} actions={false}><button type="button" className="text-button" onClick={() => restoreHabit(habit.id)}>Recuperar</button><DeleteForever id={habit.id} name={habit.name} kind="habit" /></HabitRow>)}</ul></details>}
    </>
  );
}

const PARTS: [DayPart | "", string][] = [["morning", "Por la mañana"], ["afternoon", "Por la tarde"], ["evening", "Por la noche"], ["", "A cualquier hora"]];
export function RoutinesView({ now }: View) {
  const { snapshot, addRoutine, editRoutine } = useApp();
  const router = useRouter();
  const [name, setName] = useState(""), [chosen, setPart] = useState<DayPart | "" | null>(null), part = chosen ?? partIn(name) ?? "", [days, setDays] = useState([0, 1, 2, 3, 4, 5, 6]);
  const today = dayOf(now), all = Object.values(snapshot.routines).sort(byMoment);
  const live = all.filter((routine) => routine.status !== "archived"), archived = all.filter((routine) => routine.status === "archived");
  return (
    <>
      <form className="quick" onSubmit={(event) => { event.preventDefault(); const id = addRoutine({ name, part: part || null, days }); if (id) router.push(`/habitos/rutina/${id}`); }}>
        <div className="quick-row"><input aria-label="Rutina nueva" placeholder="Rutina nueva" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} /><button type="submit" className="button" disabled={!name.trim() || !days.length}>Crear</button></div>
        {name.trim() && <div className="rule-fields habit-read"><label className="select"><span className="sr-only">Momento del día</span><select value={part} onChange={(event) => setPart(event.target.value as DayPart | "")}>{PARTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><DaysPicker label="Días de la rutina" days={days} onChange={setDays} /></div>}
      </form>
      {!live.length && <p className="empty">Una rutina son varios hábitos seguidos, como los de antes de dormir. Con hacer algunos ya cuenta.</p>}
      {live.length > 0 && <ul className="projects">{live.map((routine) => { const day = routineDay(routine, snapshot, today); const habits = routine.habitIds.flatMap((id) => snapshot.habits[id] ?? []).filter((habit) => habit.status === "active"); return (
        <li key={routine.id}><div><Link href={`/habitos/rutina/${routine.id}`}>{routine.name}</Link>{routine.example && <small className="tag">Ejemplo</small>}
          <p className="facts">{routine.status === "paused" ? <span>En pausa</span> : <><span>{routineWhen(routine)}</span><span>{ruleText(ruleOf({ kind: "weekdays", days: routine.days }))}</span>{isRoutineDay(routine, today) && day.done > 0 && <span>Hoy: {dayProgress(day)}</span>}</>}</p>
          <p className="routine-steps">{habits.length ? habits.map((habit) => <span key={habit.id}><ProjectMark project={habit} size={14} /> {habit.name}</span>) : "Sin hábitos todavía"}</p></div></li>); })}</ul>}
      {archived.length > 0 && <details className="fold"><summary>Archivadas ({archived.length})</summary><ul className="rows">{archived.map((routine) => <li key={routine.id}><span>{routine.name}</span><span className="row-tools"><button type="button" className="text-button" onClick={() => editRoutine(routine.id, { status: "active" }, "Recuperaste la rutina", "Recuperada.")}>Recuperar</button><DeleteForever id={routine.id} name={routine.name} kind="routine" /></span></li>)}</ul></details>}
    </>
  );
}

const plural = (count: number, one: string, many: string) => `${number(count)} ${count === 1 ? one : many}`;
export function RhythmFacts({ habit, now }: { habit: Habit; now: Date }) {
  const { snapshot, setHabitPlan } = useApp();
  const today = dayOf(now), history = historyOf(snapshot.habitLogs, habit.id), { rule } = planAt(habit, today);
  const rhythm = useMemo(() => rhythmOf(habit, history, today), [habit, history, today]);
  const real = rule.kind === "weekly" || rule.kind === "weekdays" ? rhythm.perWeek !== null && `${plural(Math.round(rhythm.perWeek * 10) / 10, "vez", "veces")} por semana` : rhythm.interval !== null && (rhythm.interval === 1 ? "Cada día" : `Cada ${rhythm.interval} días`);
  return (
    <>
      <dl className="rhythm"><div><dt>En total</dt><dd>{plural(rhythm.total, "vez", "veces")}</dd></div><div><dt>Elegiste</dt><dd>{ruleText(rule)}</dd></div>{real && <div><dt>Te sale</dt><dd>{real}</dd></div>}<div><dt>Con avances</dt><dd>{plural(rhythm.weeks, "semana", "semanas")}</dd></div></dl>
      {rhythm.ready && (rhythm.part || rhythm.offer) && <div className="item-ask">{rhythm.part && <p>Lo sueles hacer más {PART_LABEL[rhythm.part]}.</p>}
        {rhythm.offer && <p>Esto te sale {rhythm.offer.kind === "every" ? `cada ${rhythm.offer.every} días` : plural(rhythm.offer.times, "vez por semana", "veces por semana")} más o menos. ¿Ajusto la frecuencia a eso? <button type="button" className="text-button" onClick={() => setHabitPlan(habit.id, { rule: rhythm.offer! })}>Sí, ajustarla</button></p>}</div>}
    </>
  );
}
export function RhythmView({ now }: View) {
  const snapshot = useApp((state) => state.snapshot);
  const [limit, setLimit] = useState(5);
  const today = dayOf(now);
  const habits = useMemo(() => Object.values(snapshot.habits).filter((habit) => habit.status === "active" && historyOf(snapshot.habitLogs, habit.id).length > 0).map((habit) => ({ habit, last: historyOf(snapshot.habitLogs, habit.id).at(-1)!.day })).sort((a, b) => b.last.localeCompare(a.last) || newest(a.habit, b.habit)).map(({ habit }) => habit), [snapshot]);
  if (!habits.length) return <p className="empty">Aquí verás cómo te sale cada hábito de verdad, para entenderte mejor. Aparece en cuanto apuntes el primero.</p>;
  return (
    <>
      <p className="muted rhythm-lead">Lo que has hecho, sin notas ni rachas. Las observaciones llegan con dos semanas y diez registros reales.</p>
      <CalendarLegend />
      {habits.slice(0, limit).map((habit) => <section key={habit.id} className="rhythm-habit"><h2><ProjectMark project={habit} size={20} /> <Link href={`/habitos/${habit.id}`}>{habit.name}</Link>{habit.example && <small className="tag">Ejemplo</small>}</h2><div className="rhythm-body"><HabitCalendar habit={habit} logs={snapshot.habitLogs} today={today} /><div><RhythmFacts habit={habit} now={now} /></div></div></section>)}
      {habits.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 10)}>Ver más</button>}
    </>
  );
}
