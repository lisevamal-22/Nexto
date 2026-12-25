"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DeleteForever } from "@/components/DeleteForever";
import { usePreferences } from "@/components/settings/parts";
import { NextMove, useRanking } from "@/components/NextMove";
import { ProjectMark } from "@/components/ProjectMark";
import { TaskList } from "@/components/TaskRow";
import { entriesBetween } from "@/domain/calendar";
import { addDays, dayOf, relativeDay } from "@/domain/dates";
import { datePassed, isPostponed, waitsFor } from "@/domain/next-move";
import { isOpen, isResting, progressText, projectProgress, tasksOf } from "@/domain/progress";
import { capitalize, plain } from "@/domain/text";
import { CATEGORIES, type Preferences, type Project, type Snapshot, type Task } from "@/domain/types";
import { useApp } from "@/state/app-store";

const all = (snapshot: Snapshot) => Object.values(snapshot.tasks);
const newest = (a: Task, b: Task) => b.createdAt.localeCompare(a.createdAt);

export function TodayView({ now }: { now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const today = dayOf(now);
  const tasks = useMemo(() => {
    const doing = all(snapshot).filter((task) => task.status === "doing" && !isPostponed(task, now) && !isResting(task, snapshot.projects)).sort(newest);
    const planned = entriesBetween(snapshot, today, today, today).flatMap((entry) => entry.task ?? []).filter((task) => isOpen(task) && !isResting(task, snapshot.projects));
    return [...new Map([...planned, ...doing].map((task) => [task.id, task])).values()];
  }, [snapshot, today, now]);
  const passed = datePassed(snapshot.tasks, now, snapshot.projects).length > 0;
  return (
    <>
      <NextMove quiet />
      <section><h2>Para hoy</h2>
        {tasks.length ? <TaskList tasks={tasks} now={now} hide={{ day: today }} /> : <p className="muted">No has puesto nada para hoy. Así también está bien.</p>}
        {passed && <p className="discreet"><Link href="/rescate?fechas">Repasar lo que tenía fecha</Link></p>}</section>
    </>
  );
}

export function UpcomingView({ now }: { now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const [weeks, setWeeks] = useState(2);
  const today = dayOf(now);
  const days = useMemo(() => {
    const byDay = new Map<string, Map<string, Task>>();
    for (const entry of entriesBetween(snapshot, addDays(today, 1), addDays(today, 365), today)) {
      if (!entry.task || entry.kind === "forecast" || !isOpen(entry.task) || isResting(entry.task, snapshot.projects)) continue;
      byDay.set(entry.day, (byDay.get(entry.day) ?? new Map()).set(entry.task.id, entry.task));
    }
    return [...byDay].map(([day, tasks]) => ({ day, tasks: [...tasks.values()] }));
  }, [snapshot, today]);
  const shown = days.filter(({ day }) => day <= addDays(today, weeks * 7));
  if (!days.length) return <p className="empty">Nada con fecha por delante. Si quieres, escribe algo como «llamar al banco el martes».</p>;
  return <>{shown.map(({ day, tasks }) => <section key={day}><h2>{capitalize(relativeDay(day, today))}</h2><TaskList tasks={tasks} now={now} hide={{ day }} /></section>)}
    {shown.length < days.length && <button type="button" className="button quiet more" onClick={() => setWeeks(weeks + 6)}>Ver más</button>}</>;
}

export function InboxView({ now }: { now: Date }) {
  const { snapshot, schedule, setStatus, archive } = useApp();
  const [passed, setPassed] = useState<string[] | null>(null);
  const tasks = all(snapshot).filter((task) => task.status === "inbox").sort(newest);
  const current = passed && tasks.find((task) => !passed.includes(task.id));
  const today = dayOf(now);
  const plan = (task: Task, day: string) => schedule(task.id, { day, start: null, minutes: Math.min(120, task.estimateMin) });
  if (!tasks.length) return <p className="empty">La Bandeja está vacía. Aquí caen las cosas que aún no tienen forma.</p>;
  return (
    <>
      {current ? <section className="organize" aria-live="polite"><p className="focus-task">¿Cuándo te viene bien?</p><h2>{current.title}</h2>
        <div className="choices"><button type="button" className="button" onClick={() => plan(current, today)}>Hoy</button><button type="button" className="button" onClick={() => plan(current, addDays(today, 1))}>Mañana</button><button type="button" className="button" onClick={() => setStatus(current.id, "todo")}>Cuando sea</button><button type="button" className="button" onClick={() => archive(current.id)}>Ya no hace falta</button><button type="button" className="button quiet" onClick={() => setPassed([...passed!, current.id])}>Saltar</button></div></section>
        : <p className="organize-start"><button type="button" className="button" onClick={() => setPassed([])}>Organizar de una en una</button> <span className="muted">Es opcional. También puedes usarlas así.</span></p>}
      <TaskList tasks={tasks} now={now} />
    </>
  );
}

const PROJECT_GROUPS: [Project["status"], string][] = [["active", ""], ["proposed", "Propuestos"], ["paused", "En pausa"], ["done", "Terminados"]];
export function ProjectsView() {
  const { snapshot, addProject } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const projects = Object.values(snapshot.projects).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visible = projects.filter((project) => project.status !== "archived");
  return (
    <>
      <form className="quick" onSubmit={(event) => { event.preventDefault(); const id = addProject(name); if (id) router.push(`/tareas/proyecto/${id}`); }}><div className="quick-row"><input aria-label="Proyecto nuevo" placeholder="Proyecto nuevo" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} /><button type="submit" className="button" disabled={!name.trim()}>Crear</button></div></form>
      {!visible.length && <p className="empty">Todavía no hay proyectos. Un proyecto es algo que necesita varias tareas, como un viaje o una mudanza.</p>}
      {PROJECT_GROUPS.map(([status, title]) => { const group = visible.filter((project) => project.status === status); return group.length > 0 && <section key={status}>{title && <h2>{title}</h2>}<ul className="projects">{group.map((project) => <ProjectLine key={project.id} project={project} />)}</ul></section>; })}
    </>
  );
}
function ProjectLine({ project }: { project: Project }) {
  const { snapshot, acceptProject, removeItem } = useApp();
  const progress = projectProgress(tasksOf(snapshot, project.id));
  return <li><ProjectMark project={project} size={34} /><div><Link href={`/tareas/proyecto/${project.id}`}>{project.name}</Link>{project.example && <small className="tag">Ejemplo</small>}
    <p className="facts">{project.status === "proposed" ? `Podría empezar por: ${project.firstSteps.slice(0, 2).join(", ").toLowerCase()}` : progress ? progressText(progress, "tareas") : "Sin tareas todavía"}</p>
    {project.status === "proposed" && <div className="inline-actions"><button type="button" className="text-button" onClick={() => acceptProject(project.id)}>Crear con sus primeras tareas</button><button type="button" className="text-button" onClick={() => removeItem(project.id)}>No, gracias</button></div>}</div></li>;
}

function sorted(tasks: Task[], sort: Preferences["taskSort"], ranked: string[]): Task[] {
  if (sort === "date") return tasks.sort((a, b) => (a.deadline ?? "9").localeCompare(b.deadline ?? "9") || newest(a, b));
  const place = new Map(sort === "smart" ? ranked.map((id, index) => [id, index]) : []);
  const at = (task: Task) => place.get(task.id) ?? ranked.length;
  return tasks.sort((a, b) => at(a) - at(b) || newest(a, b));
}
/** In the order of their first task, with the ones that belong nowhere at the end. */
function groupsOf(tasks: Task[], by: "project" | "category", snapshot: Snapshot): [string, Task[]][] {
  const groups = new Map<string, Task[]>(), none = "Sin proyecto";
  for (const task of tasks) { const name = by === "category" ? task.category : snapshot.projects[task.projectId ?? ""]?.name ?? none; groups.set(name, [...(groups.get(name) ?? []), task]); }
  return [...groups].sort(([a], [b]) => Number(a === none) - Number(b === none));
}
const NO_FILTERS = { project: "", category: "", tag: "", priority: "", status: "", date: "" };
export function AllView({ now }: { now: Date }) {
  const snapshot = useApp((state) => state.snapshot);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [open, setOpen] = useState(false);
  const { taskSort, taskGroup, searchArchived } = usePreferences(), ranking = useRanking({ includeLater: true });
  const tasks = useMemo(() => sorted(all(snapshot).filter(isOpen), taskSort, ranking.map(({ task }) => task.id)), [snapshot, taskSort, ranking]);
  const tags = [...new Set(tasks.flatMap((task) => task.tags))].sort();
  const projects = Object.values(snapshot.projects).filter((project) => project.status !== "archived" && project.status !== "proposed");
  const found = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    const dated = new Set(filters.date ? Object.values(snapshot.blocks).map((block) => block.taskId) : []);
    const kept = searchArchived && words.length ? all(snapshot).filter((task) => task.status === "archived").sort(newest) : [];
    return [...tasks, ...kept].filter((task) => {
      const text = plain([task.title, task.notes, ...task.tags].join(" "));
      const hasDate = !!task.deadline || dated.has(task.id);
      return words.every((word) => text.includes(word))
        && (!filters.project || (filters.project === "none" ? !task.projectId : task.projectId === filters.project)) && (!filters.category || task.category === filters.category) && (!filters.tag || task.tags.includes(filters.tag))
        && (!filters.priority || String(task.priority ?? 0) === filters.priority) && (!filters.date || (filters.date === "with") === hasDate)
        && (!filters.status || (filters.status === "later" ? isPostponed(task, now) : filters.status === "waiting" ? waitsFor(task, snapshot.tasks).length > 0 : task.status === filters.status));
    });
  }, [tasks, query, filters, snapshot, now, searchArchived]);
  const groups = taskGroup === "none" ? null : groupsOf(found, taskGroup, snapshot);
  const active = Object.values(filters).some(Boolean);
  const select = (name: keyof typeof NO_FILTERS, label: string, options: [string, string][]) => <label>{label} <span className="select"><select value={filters[name]} onChange={(event) => setFilters({ ...filters, [name]: event.target.value })}><option value="">Da igual</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></span></label>;
  if (!tasks.length) return <p className="empty">No hay nada pendiente. Puedes descansar, o escribir arriba lo primero que se te ocurra.</p>;
  return (
    <>
      <div className="find"><label className="find-box"><Search size={18} aria-hidden /><span className="sr-only">Buscar</span><input type="search" placeholder="Buscar" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <button type="button" className="button quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Filtrar</button>{active && <button type="button" className="text-button" onClick={() => setFilters(NO_FILTERS)}>Quitar filtros</button>}</div>
      {open && <div className="filters">{select("project", "Proyecto", [["none", "Sin proyecto"], ...projects.map((project): [string, string] => [project.id, project.name])])}{select("category", "Área", CATEGORIES.map((name) => [name, name]))}{tags.length > 0 && select("tag", "Etiqueta", tags.map((tag) => [tag, tag]))}{select("priority", "Prioridad", [["3", "Alta"], ["2", "Media"], ["1", "Baja"], ["0", "Sin poner"]])}{select("status", "Estado", [["todo", "Pendiente"], ["doing", "En marcha"], ["inbox", "Bandeja"], ["later", "Más adelante"], ["waiting", "Esperando a otra"]])}{select("date", "Fecha", [["with", "Con fecha"], ["without", "Sin fecha"]])}</div>}
      {active && !open && <p className="muted">Ves solo una parte, porque hay filtros puestos.</p>}
      {found.length ? groups ? groups.map(([name, own]) => <section key={name}><h2>{name}</h2><TaskList key={JSON.stringify([query, filters])} tasks={own} now={now} hide={{ project: taskGroup === "project" }} /></section>) : <TaskList key={JSON.stringify([query, filters])} tasks={found} now={now} /> : <p className="empty">No encuentro nada así. Prueba con otra palabra{active ? " o quita los filtros" : ""}.</p>}
    </>
  );
}

const ADVANCED = new Set(["micro_done", "partial"]);
export function DoneView({ now }: { now: Date }) {
  const { snapshot, restore, changeProject } = useApp();
  const today = dayOf(now);
  const done = all(snapshot).filter((task) => task.status === "done").sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const archived = all(snapshot).filter((task) => task.status === "archived").sort(newest);
  const projects = Object.values(snapshot.projects).filter((project) => project.status === "archived");
  const since = addDays(today, -6);
  const moved = [...new Map(Object.values(snapshot.events).filter((event) => ADVANCED.has(event.type) && dayOf(new Date(event.createdAt)) >= since && event.taskId && snapshot.tasks[event.taskId] && isOpen(snapshot.tasks[event.taskId]!)).map((event) => [event.taskId!, snapshot.tasks[event.taskId!]!])).values()];
  return (
    <>
      {moved.length > 0 && <section><h2>Has avanzado esta semana en</h2><TaskList tasks={moved} now={now} /></section>}
      <section><h2>Terminadas</h2>{done.length ? <TaskList tasks={done} now={now} action={(task) => <button type="button" className="text-button" onClick={() => restore(task.id)}>No está terminada</button>} /> : <p className="muted">Aquí irá quedando lo que termines.</p>}</section>
      {(archived.length > 0 || projects.length > 0) && <section><h2>Archivadas</h2><p className="muted">Ya no hacían falta. Siguen aquí por si cambias de idea.</p>
        {projects.length > 0 && <ul className="task-list">{projects.map((project) => <li key={project.id} className="task-row"><ProjectMark project={project} /><div className="task-text"><Link href={`/tareas/proyecto/${project.id}`}>{project.name}</Link></div><button type="button" className="text-button" onClick={() => changeProject(project.id, project.statusBefore ?? "active")}>Recuperar</button><DeleteForever id={project.id} name={project.name} kind="project" /></li>)}</ul>}
        {archived.length > 0 && <TaskList tasks={archived} now={now} action={(task) => <><button type="button" className="text-button" onClick={() => restore(task.id)}>Recuperar</button><DeleteForever id={task.id} name={task.title} /></>} />}</section>}
    </>
  );
}
