"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Axolotl } from "@/components/Axolotl";
import { DeleteForever } from "@/components/DeleteForever";
import { DateField, TextField } from "@/components/fields";
import { NextMove } from "@/components/NextMove";
import { ProjectMark, SHAPE_NAME, TONE_NAME } from "@/components/ProjectMark";
import { QuickAdd } from "@/components/QuickAdd";
import { deadlineText, TaskList } from "@/components/TaskRow";
import { useNow } from "@/components/useNow";
import { PROJECT_STATUS_TEXT } from "@/domain/actions";
import { blocksOf } from "@/domain/calendar";
import { dayOf, relativeDay } from "@/domain/dates";
import { isOpen, progressText, projectProgress, tasksOf } from "@/domain/progress";
import { CATEGORIES, SHAPES, TONES, type Category, type EventType, type OpenTasks, type ProjectStatus, type Shape, type ShapeTone } from "@/domain/types";
import { useApp } from "@/state/app-store";

const ACTIVITY: Partial<Record<EventType, string>> = { micro_done: "Un paso de", partial: "Un rato con", task_done: "Terminada", postponed: "Para más adelante", archived: "Archivada", started: "Empezada" };

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { snapshot, editProject, changeProject, acceptProject, editTask } = useApp();
  const now = useNow();
  const closing = useRef<HTMLDialogElement>(null);
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => { if (!celebrate) return; const timer = setTimeout(() => setCelebrate(false), 4000); return () => clearTimeout(timer); }, [celebrate]);
  const project = snapshot.projects[id];
  if (!project) return <div className="page notice"><h1>Este proyecto ya no existe.</h1><p><Link href="/tareas?vista=proyectos">Volver a Proyectos</Link></p></div>;
  const today = dayOf(now);
  const tasks = tasksOf(snapshot, id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const open = tasks.filter(isOpen), done = tasks.filter((task) => task.status === "done");
  const progress = projectProgress(tasks);
  const dates = [
    ...(project.startDate ? [{ day: project.startDate, text: "Empieza" }] : []), ...(project.targetDate ? [{ day: project.targetDate, text: "Fecha que te has puesto" }] : []),
    ...open.flatMap((task) => [...(task.deadline && task.deadlineConfirmed ? [{ day: task.deadline, text: `Límite de «${task.title}»` }] : []), ...(task.appointment ? blocksOf(snapshot, task.id).slice(0, 1).map((block) => ({ day: block.day, text: task.title })) : [])]),
  ].sort((a, b) => a.day.localeCompare(b.day)).slice(0, 6);
  const ids = new Set(tasks.map((task) => task.id));
  const activity = Object.values(snapshot.events).filter((event) => event.taskId && ids.has(event.taskId) && ACTIVITY[event.type]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  const change = (status: ProjectStatus, what?: OpenTasks) => { closing.current?.close(); changeProject(id, status, what); if (status === "done") setCelebrate(true); };
  const asks = (status: string) => { if (status === "done" && open.length) closing.current?.showModal(); else change(status as ProjectStatus); };
  return (
    <div className="page sheet project">
      <nav className="crumbs" aria-label="Dónde estás"><Link href="/tareas?vista=proyectos"><ArrowLeft size={18} aria-hidden /> Proyectos</Link></nav>
      <div className="project-title"><ProjectMark project={project} size={44} /><h1><TextField aria-label="Nombre del proyecto" required maxLength={120} value={project.name} onSave={(name) => editProject(id, { name }, "Cambiaste el nombre")} /></h1></div>
      <div className="sheet-status">{project.status === "proposed" ? <><p>Es solo una propuesta.</p><button type="button" className="button primary" onClick={() => acceptProject(id)}>Crear con sus primeras tareas</button></>
        : project.status === "archived" ? <><p><strong>Archivado</strong></p><button type="button" className="button" onClick={() => change(project.statusBefore ?? "active")}>Recuperar</button><DeleteForever id={id} name={project.name} kind="project" onDone={() => router.push("/tareas?vista=proyectos")} /></>
        : <label className="select"><span className="sr-only">Estado del proyecto</span><select value={project.status} onChange={(event) => asks(event.target.value)}>{(["active", "paused", "done", "archived"] as const).map((status) => <option key={status} value={status}>{PROJECT_STATUS_TEXT[status]}</option>)}</select></label>}</div>
      <dialog ref={closing} className="dialog" aria-label="Tareas pendientes"><h2>Quedan tareas sin terminar.</h2><p>¿Qué hacemos con ellas al cerrar «{project.name}»?</p>
        <div className="choices stacked"><button type="button" className="button" onClick={() => change("done", "release")}>Sacarlas y seguir con ellas</button><button type="button" className="button" onClick={() => change("done", "archive")}>Archivarlas</button><button type="button" className="button" onClick={() => change("done", "keep")}>Dejarlas dentro, sin proponerlas</button><button type="button" className="button quiet" autoFocus onClick={() => closing.current?.close()}>No cerrarlo todavía</button></div></dialog>
      {celebrate && <div className="cheer" role="status"><Axolotl mood="celebrate" /><p>Proyecto terminado. Lo has llevado hasta el final.</p></div>}
      {project.status === "active" && <NextMove projectId={id} quiet />}
      {project.status === "paused" && <p className="item-ask">En pausa. Sus tareas siguen aquí tal cual, pero no te las propongo.</p>}
      {progress && <section><div className="section-head"><h2>Progreso</h2><p>{progressText(progress, "tareas")}</p></div><div className="bar" aria-hidden="true"><span style={{ width: `${progress.percent}%` }} /></div>
        <details className="fold"><summary>Cómo se calcula</summary><p>Cada tarea cuenta según el tiempo que lleva, y suma lo que hayas hecho de sus pasos. Las archivadas no cuentan.</p></details></section>}
      <section><h2>Tareas</h2>{(project.status === "active" || project.status === "paused") && <QuickAdd label={`Tarea nueva en ${project.name}`} projectId={id} />}
        {open.length ? <TaskList tasks={open} now={now} hide={{ project: true }} action={(task) => <button type="button" className="text-button" aria-label={`Sacar «${task.title}» del proyecto`} onClick={() => editTask(task.id, { projectId: null }, "Sacaste la tarea del proyecto")}>Sacar</button>} /> : <p className="muted">{done.length || project.status === "done" || project.status === "archived" ? "No queda nada pendiente aquí." : "Escribe la primera cosa que habría que hacer, por pequeña que sea."}</p>}
        {done.length > 0 && <details className="fold"><summary>Terminadas</summary><TaskList tasks={done} now={now} hide={{ project: true }} /></details>}</section>
      {dates.length > 0 && <section><h2>Fechas</h2><ul className="rows">{dates.map((date) => <li key={date.day + date.text}><span>{date.text}</span><small>{date.day < today ? deadlineText(date.day, today) : relativeDay(date.day, today)}</small></li>)}</ul></section>}
      {activity.length > 0 && <section><h2>Últimos movimientos</h2><ul className="rows">{activity.map((event) => <li key={event.id}><span>{ACTIVITY[event.type]}: {snapshot.tasks[event.taskId!]!.title}</span><small>{relativeDay(dayOf(new Date(event.createdAt)), today)}</small></li>)}</ul></section>}
      <section><h2>Notas</h2><TextField aria-label="Notas del proyecto" className="notes" multiline maxLength={8000} placeholder="Lo que quieras tener a mano" value={project.notes} onSave={(notes) => editProject(id, { notes }, "Cambiaste las notas")} /></section>
      <details className="fold details"><summary>Detalles</summary><div className="sheet-details">
        <div className="field"><label htmlFor="descripcion">Descripción</label><TextField id="descripcion" maxLength={500} value={project.description} onSave={(description) => editProject(id, { description }, "Cambiaste la descripción")} /></div>
        <div className="field"><label htmlFor="area">Área</label><span className="select"><select id="area" value={project.category ?? ""} onChange={(event) => editProject(id, { category: (event.target.value || null) as Category | null }, "Cambiaste el área")}><option value="">Sin indicar</option>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></span></div>
        <div className="field"><label htmlFor="empieza">Empieza</label><DateField id="empieza" value={project.startDate} onChange={(startDate) => editProject(id, { startDate }, "Cambiaste la fecha de inicio")} /></div>
        <div className="field"><label htmlFor="objetivo">Me gustaría terminar</label><DateField id="objetivo" value={project.targetDate} onChange={(targetDate) => editProject(id, { targetDate }, "Cambiaste la fecha que te habías puesto")} /></div>
        <div className="field"><label htmlFor="forma">Símbolo</label><div><span className="select"><select id="forma" value={project.shape} onChange={(event) => editProject(id, { shape: event.target.value as Shape }, "Cambiaste el símbolo")}>{SHAPES.map((shape) => <option key={shape} value={shape}>{SHAPE_NAME[shape]}</option>)}</select></span> <span className="select"><select aria-label="Tono" value={project.tone} onChange={(event) => editProject(id, { tone: event.target.value as ShapeTone }, "Cambiaste el tono")}>{TONES.map((tone) => <option key={tone} value={tone}>{TONE_NAME[tone]}</option>)}</select></span></div></div>
      </div></details>
    </div>
  );
}
