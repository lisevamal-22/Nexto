"use client";
import { CalendarDays, Check } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { upcomingBlock } from "@/domain/calendar";
import { clock, dayOf, relativeDay, shortDay } from "@/domain/dates";
import { isPostponed, waitsFor } from "@/domain/next-move";
import { isOpen, levelReached, progressText, taskProgress } from "@/domain/progress";
import type { Snapshot, Task } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { ProjectMark } from "./ProjectMark";

const LEVEL = { min: "Versión mínima hecha", mid: "Versión intermedia hecha", full: "Versión completa hecha" };

/** A date that went by is just information. */
export function deadlineText(day: string, today: string): string {
  return day < today ? `Era para el ${shortDay(day)}` : `Límite: ${relativeDay(day, today)}`;
}
/** What is worth knowing about a task at a glance, in order of use. */
export function factsOf(task: Task, snapshot: Snapshot, now: Date, hide: { day?: string; project?: boolean } = {}): ReactNode[] {
  const today = dayOf(now);
  if (task.status === "done") return [task.completedAt && `Terminada: ${relativeDay(dayOf(new Date(task.completedAt)), today)}`].filter(Boolean);
  if (task.status === "archived") return [];
  const block = upcomingBlock(snapshot, task, today), progress = taskProgress(task), level = levelReached(task);
  const waiting = waitsFor(task, snapshot.tasks), project = !hide.project && task.projectId ? snapshot.projects[task.projectId] : null;
  return [
    block && (block.day === hide.day ? block.start && `A las ${clock(block.start)}` : `${task.appointment ? "Cita" : "Plan"}: ${relativeDay(block.day, today)}${block.start ? ` a las ${clock(block.start)}` : ""}`),
    isPostponed(task, now) && `Más adelante: ${relativeDay(dayOf(new Date(task.postponedUntil!)), today)}`,
    task.deadline && task.deadlineConfirmed && deadlineText(task.deadline, today),
    task.status === "doing" && "En marcha", task.status === "inbox" && "En la Bandeja",
    progress ? progressText(progress) : level && LEVEL[level],
    waiting.length > 0 && `Después de «${waiting[0]!.title}»${waiting.length > 1 ? " y otra más" : ""}`,
    task.reminder && `Aviso: ${relativeDay(task.reminder.day, today)} a las ${clock(task.reminder.time)}`,
    project && <span className="project-name"><ProjectMark project={project} size={14} /> {project.name}{project.status === "paused" ? ", en pausa" : ""}</span>,
  ].filter(Boolean);
}

export function TaskRow({ task, now, hide, children }: { task: Task; now: Date; hide?: { day?: string; project?: boolean }; children?: ReactNode }) {
  const snapshot = useApp((state) => state.snapshot);
  const finish = useApp((state) => state.finish);
  const facts = factsOf(task, snapshot, now, hide);
  return (
    <li className="task-row">
      {!isOpen(task) ? <span className="tick" data-done={task.status === "done" || undefined} aria-hidden="true">{task.status === "done" && <Check size={16} />}</span>
        : task.appointment ? <span className="tick tick-date" aria-hidden="true"><CalendarDays size={18} /></span>
        : <button type="button" className="tick-button" aria-label={`Terminar «${task.title}»`} onClick={() => finish(task.id)}><span className="tick" aria-hidden="true"><Check size={16} /></span></button>}
      <div className="task-text"><Link href={`/tareas/${task.id}`}>{task.title}</Link>{task.example && <small className="tag">Ejemplo</small>}
        {facts.length > 0 && <p className="facts">{facts.map((fact, index) => <span key={index}>{fact}</span>)}</p>}</div>
      {children}
    </li>
  );
}

const FIRST = 20;
export function TaskList({ tasks, now, hide, action }: { tasks: Task[]; now: Date; hide?: { day?: string; project?: boolean }; action?: (task: Task) => ReactNode }) {
  const [limit, setLimit] = useState(FIRST);
  return (
    <>
      <ul className="task-list">{tasks.slice(0, limit).map((task) => <TaskRow key={task.id} task={task} now={now} hide={hide}>{action?.(task)}</TaskRow>)}</ul>
      {tasks.length > limit && <button type="button" className="button quiet more" onClick={() => setLimit(limit + 40)}>Ver más</button>}
    </>
  );
}
