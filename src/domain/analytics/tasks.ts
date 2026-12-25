import { projectProgress, tasksOf, type Progress } from "../progress";
import { PROJECT_STATUS_TEXT } from "../actions";
import { shortDay } from "../dates";
import { CATEGORIES, type Category, type Energy, type Project, type Snapshot, type Task } from "../types";
import { localDay } from "../dayparts";
import { real, within, type Fact, type Span } from "./facts";
import { rowOf, type Row, type World } from "./metrics";
import { buckets, type Grain } from "./periods";
import { median, plural } from "./words";

export type Outcome = "done" | "doing" | "todo" | "archived";
export const OUTCOMES: [Outcome, string][] = [["done", "Hechas"], ["doing", "En marcha"], ["todo", "Pendientes"], ["archived", "Archivadas"]];
export const outcomeOf = (task: Task): Outcome => (task.completedAt ? "done" : task.status === "archived" ? "archived" : task.status === "doing" ? "doing" : "todo");
/** How the tasks written down in the period are now. */
export function outcomes({ snapshot, period }: World) {
  const created = real(snapshot.tasks).filter((task) => within(localDay(task.createdAt), period));
  const by = (key: Outcome) => created.filter((task) => outcomeOf(task) === key);
  return { total: created.length, parts: OUTCOMES.map(([key, name]) => ({ key, name, value: by(key).length })), rows: created.map((task): Row => ({ id: task.id, title: task.title, detail: `${OUTCOMES.find(([key]) => key === outcomeOf(task))![1]}, creada el ${shortDay(localDay(task.createdAt))}`, href: `/tareas/${task.id}` })) };
}

export type GroupBy = "area" | "proyecto" | "prioridad";
const PRIORITIES = { 3: "Alta", 2: "Media", 1: "Baja" } as const;
export function groupsBy({ snapshot, list }: World, by: GroupBy): { name: string; task: number; step: number }[] {
  const groups = new Map<string, { task: number; step: number }>();
  for (const fact of list) {
    if (fact.kind === "habit") continue;
    const priority = fact.taskId ? snapshot.tasks[fact.taskId]?.priority : null;
    const name = by === "area" ? fact.category ?? "Sin área" : by === "proyecto" ? (fact.projectId && snapshot.projects[fact.projectId]?.name) || "Sin proyecto" : priority ? PRIORITIES[priority] : "Sin prioridad";
    const group = groups.get(name) ?? { task: 0, step: 0 };
    group[fact.kind]++; groups.set(name, group);
  }
  const fixed = by === "area" ? [...CATEGORIES, "Sin área"] : by === "prioridad" ? ["Alta", "Media", "Baja", "Sin prioridad"] : [];
  return [...groups].map(([name, group]) => ({ name, ...group })).sort((a, b) => (fixed.length ? fixed.indexOf(a.name) - fixed.indexOf(b.name) : Number(a.name === "Sin proyecto") - Number(b.name === "Sin proyecto") || a.name.localeCompare(b.name, "es")));
}

export interface Put { category: Category; postponed: number; open: number; rows: Row[] }
/** Tasks put off, always against those that could have been. */
export function putOff({ snapshot, facts }: Pick<World, "snapshot" | "facts">, span: Span): Put[] {
  const off = new Map<string, string>();
  for (const item of facts.postponed) if (within(item.day, span) && !snapshot.tasks[item.taskId]?.example) off.set(item.taskId, item.day);
  const list = new Map<Category, Put>();
  for (const task of real(snapshot.tasks)) {
    const done = task.completedAt && localDay(task.completedAt), archived = task.status === "archived" && !done ? facts.archivedOn.get(task.id) ?? localDay(task.createdAt) : null;
    const open = localDay(task.createdAt) <= span.to && !(done && done < span.from) && !(archived && archived < span.from);
    if ((!open && !off.has(task.id)) || task.appointment) continue;
    const put = list.get(task.category) ?? { category: task.category, postponed: 0, open: 0, rows: [] };
    put.open++;
    if (off.has(task.id)) { put.postponed++; put.rows.push({ id: task.id, title: task.title, detail: `la dejaste para luego el ${shortDay(off.get(task.id)!)}`, href: `/tareas/${task.id}` }); }
    list.set(task.category, put);
  }
  return CATEGORIES.flatMap((category) => list.get(category) ?? []);
}

export type By = "user" | "assistant" | "unknown";
export interface Measured { id: string; title: string; category: Category; energy: Energy; estimate: number; actual: number; ratio: number; by: By; day: string }
/** Finished tasks with both times. The rest are left out, never counted as zero. */
export function measured({ snapshot, facts }: Pick<World, "snapshot" | "facts">, span: Span): { list: Measured[]; finished: number } {
  const done = real(snapshot.tasks).filter((task) => task.completedAt && !task.appointment && within(localDay(task.completedAt), span));
  return { finished: done.length, list: done.flatMap((task): Measured[] => {
    const estimate = facts.finished.get(task.id)?.estimate ?? { minutes: task.estimateMin, by: task.estimateBy ?? null };
    return task.actualMin && estimate.minutes > 0 ? [{ id: task.id, title: task.title, category: task.category, energy: task.energy, estimate: estimate.minutes, actual: task.actualMin, ratio: task.actualMin / estimate.minutes, by: estimate.by ?? "unknown", day: localDay(task.completedAt!) }] : [];
  }) };
}
export const MIN_MEASURED = 5;
export interface Precision { name: string; list: Measured[]; estimate: number; actual: number; ratio: number; gap: number }
export function precisionOf(name: string, list: Measured[]): Precision {
  return { name, list, estimate: median(list.map((item) => item.estimate)) ?? 0, actual: median(list.map((item) => item.actual)) ?? 0, ratio: median(list.map((item) => item.ratio)) ?? 1, gap: median(list.map((item) => item.actual - item.estimate)) ?? 0 };
}
/** "un 40 % más de lo previsto". */
export const ratioText = (ratio: number) => { const off = Math.round(Math.abs(ratio - 1) * 100); return off < 10 ? "más o menos lo previsto" : ratio >= 1.95 ? `unas ${new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 }).format(ratio)} veces lo previsto` : `un ${off} % ${ratio > 1 ? "más" : "menos"} de lo previsto`; };

export interface ProjectView { project: Project; status: string; done: number; pending: number; progress: Progress | null; steps: number; created: string; last: string | null; line: { day: string; percent: number }[]; inPeriod: number }
/** The project as it was at the end of a day, with the tasks and marks it had then. */
export function progressAt(tasks: Task[], day: string, today: string): Progress | null {
  if (day >= today) return projectProgress(tasks);
  return projectProgress(tasks.filter((task) => localDay(task.createdAt) <= day).map((task) => ({
    ...task, status: task.completedAt && localDay(task.completedAt) <= day ? "done" as const : task.status === "archived" && !task.completedAt ? "archived" as const : "doing" as const,
    microactions: task.microactions.map((step) => (step.doneAt && localDay(step.doneAt) <= day ? step : { ...step, doneAt: null, half: false })),
  })));
}
export function projectsView({ snapshot, facts, period, list, today }: World, grain: Grain): ProjectView[] {
  const last = new Map<string, string>(), now = new Map<string, number>(), steps = new Map<string, number>();
  for (const fact of facts.list) if (fact.projectId) { last.set(fact.projectId, fact.day); if (fact.kind === "step" && !fact.half) steps.set(fact.projectId, (steps.get(fact.projectId) ?? 0) + 1); }
  for (const fact of list) if (fact.projectId) now.set(fact.projectId, (now.get(fact.projectId) ?? 0) + 1);
  return Object.values(snapshot.projects).filter((project) => !project.example && project.status !== "archived" && (project.status !== "done" || (project.completedAt && localDay(project.completedAt) >= period.from))).map((project) => {
    const tasks = tasksOf(snapshot, project.id).filter((task) => !task.example), counted = tasks.filter((task) => task.status !== "archived"), created = localDay(project.createdAt);
    const line = buckets(period, grain).filter(({ to }) => to >= created).flatMap(({ to }) => { const progress = progressAt(tasks, to, today); return progress ? [{ day: to, percent: progress.percent }] : []; });
    const done = counted.filter((task) => task.status === "done").length;
    return { project, status: PROJECT_STATUS_TEXT[project.status], done, pending: counted.length - done, progress: projectProgress(tasks), steps: steps.get(project.id) ?? 0, created, last: last.get(project.id) ?? null, line, inPeriod: now.get(project.id) ?? 0 };
  }).sort((a, b) => (b.last ?? b.created).localeCompare(a.last ?? a.created) || a.project.name.localeCompare(b.project.name));
}
export const taskRows = (list: Fact[]) => list.filter((fact) => fact.kind !== "habit").map(rowOf);
/** Days from writing it down to finishing it. */
export function leadTime(snapshot: Snapshot, span: Span): { days: number; count: number } | null {
  const days = real(snapshot.tasks).filter((task) => task.completedAt && !task.appointment && within(localDay(task.completedAt), span)).map((task) => Math.max(0, Math.round((Date.parse(localDay(task.completedAt!)) - Date.parse(localDay(task.createdAt))) / 86_400_000)));
  return days.length >= MIN_MEASURED ? { days: median(days)!, count: days.length } : null;
}
export const leadText = ({ days, count }: { days: number; count: number }) => `Desde que apuntas una tarea hasta que la terminas suele pasar ${days < 1 ? "menos de un día" : plural(Math.round(days), "día", "días")}. Es el valor central de ${count} tareas.`;
