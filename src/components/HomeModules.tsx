"use client";
import Link from "next/link";
import { useMemo, type ReactNode } from "react";
import { insightsOf } from "@/domain/analytics/insights";
import { entriesBetween } from "@/domain/calendar";
import { clock, dayOf } from "@/domain/dates";
import { habitsToday, isMoment } from "@/domain/habits";
import { progressText, projectProgress, tasksOf } from "@/domain/progress";
import { advancesOn, tasksOn } from "@/domain/review";
import type { HomeModule, Snapshot } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { Drop } from "./habits/HabitRow";
import { ProjectMark } from "./ProjectMark";
import { MODULE_TEXT } from "./settings/Appearance";

const ROWS = 3;
interface Body { rows: ReactNode[]; empty: string; more: [string, string]; /** Shown whole, as it always was. */ all?: boolean }
const BODY: Record<HomeModule, (snapshot: Snapshot, now: Date) => Body> = {
  today(snapshot, now) {
    const today = dayOf(now), entries = entriesBetween(snapshot, today, today, today).filter((entry) => entry.start && entry.open);
    return { rows: entries.map((entry) => <li key={entry.key}><time>{clock(entry.start!)}</time><span>{entry.title}{entry.kind === "plan" && <small>Lo planeaste tú</small>}</span></li>), empty: "Nada con hora fija.", more: ["Ver el día", "/calendario?vista=dia"] };
  },
  advances: (snapshot, now) => ({ rows: advancesOn(snapshot, dayOf(now)).reverse().map((item) => <li key={item.id}><span className="mark" aria-hidden="true" /><span>{item.title}<small>{item.note}</small></span></li>), empty: "Aquí aparecerá cada paso, por pequeño que sea.", more: ["Ver todo", "/analisis"] }),
  tasks: (snapshot, now) => ({ rows: tasksOn(snapshot, dayOf(now), now).map((task) => <li key={task.id}><Link href={`/tareas/${task.id}`}>{task.title}</Link></li>), empty: "No has puesto nada para hoy.", more: ["Ver las de hoy", "/tareas?vista=hoy"] }),
  habits: (snapshot, now) => ({ rows: habitsToday(snapshot, now).open.map((habit) => <li key={habit.id}><Link href={`/habitos/${habit.id}`}><Drop habit={habit} snapshot={snapshot} now={now} size={26} />{habit.name}</Link></li>), empty: "Hoy no toca ninguno más.", more: ["Ver los de hoy", "/habitos?vista=hoy"] }),
  routine: (snapshot, now) => ({ rows: habitsToday(snapshot, now).routines.filter((routine) => isMoment(routine, now)).map((routine) => <li key={routine.id}><Link href={`/empezar/rutina/${routine.id}`}>{routine.name}</Link></li>), empty: "Ahora no toca ninguna.", more: ["Ver las rutinas", "/habitos?vista=rutinas"] }),
  projects: (snapshot) => ({ rows: Object.values(snapshot.projects).filter((project) => project.status === "active").map((project) => { const progress = projectProgress(tasksOf(snapshot, project.id)); return <li key={project.id}><ProjectMark project={project} size={20} /><span><Link href={`/tareas/proyecto/${project.id}`}>{project.name}</Link>{progress && <><small>{progressText(progress, "tareas")}</small><span className="bar" aria-hidden="true"><span style={{ width: `${progress.percent}%` }} /></span></>}</span></li>; }), empty: "No tienes proyectos activos.", more: ["Ver los proyectos", "/tareas?vista=proyectos"] }),
  insight: (snapshot, now) => ({ rows: insightsOf(snapshot, dayOf(now)).slice(0, 1).map((item) => <li key={item.key}><span>{item.title}<small>{item.text}</small></span></li>), empty: "Todavía no hay nada claro que contarte.", more: ["Ver las observaciones", "/analisis?vista=observaciones"] }),
};

export function HomeModules({ modules, now, folded }: { modules: HomeModule[]; now: Date; folded: boolean }) {
  if (!modules.length) return null;
  const grid = <div className="day">{modules.map((module) => <Module key={module} module={module} now={now} />)}</div>;
  return folded ? <details className="fold home-fold"><summary>Lo demás de hoy</summary>{grid}</details> : grid;
}
function Module({ module, now }: { module: HomeModule; now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const { rows, empty, more: [text, href] } = useMemo(() => BODY[module](snapshot, now), [module, snapshot, now]);
  return <section data-module={module} aria-labelledby={`m-${module}`}><h2 id={`m-${module}`}>{MODULE_TEXT[module]}</h2>
    {rows.length ? <ul>{rows.slice(0, ROWS)}</ul> : <p className="muted">{empty}</p>}{rows.length > ROWS && <p className="module-more"><Link href={href}>{text}</Link></p>}</section>;
}
