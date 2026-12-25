"use client";
import { ArrowLeft, Check } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DateField, NumberField, TextField } from "@/components/fields";
import { DeleteForever } from "@/components/DeleteForever";
import { ProjectMark } from "@/components/ProjectMark";
import { RepeatEditor } from "@/components/RepeatEditor";
import { StepsEditor } from "@/components/StepsEditor";
import { deadlineText, factsOf } from "@/components/TaskRow";
import { useNow } from "@/components/useNow";
import { TaskReminderEditor } from "@/components/TaskReminderEditor";
import { usePreferences } from "@/components/settings/parts";
import { ToCalendar } from "@/components/ToCalendar";
import { WhenEditor } from "@/components/WhenEditor";
import { blocksOf, currentDay } from "@/domain/calendar";
import { clock, addDays, dayOf, duration, relativeDay } from "@/domain/dates";
import { isPostponed, waitsFor } from "@/domain/next-move";
import { allStepsDone, isOpen, progressText, taskProgress } from "@/domain/progress";
import { wouldLoop } from "@/domain/relations";
import { CATEGORIES, type Category, type Energy, type Level, type Task } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const app = useApp();
  const now = useNow(), { stepsOpen } = usePreferences();
  const task = app.snapshot.tasks[id];
  if (!task) return <div className="page notice"><h1>Esta tarea ya no existe.</h1><p><Link href="/tareas">Volver a Tareas</Link></p></div>;
  const project = task.projectId ? app.snapshot.projects[task.projectId] : null;
  const open = isOpen(task);
  const progress = taskProgress(task);
  const waiting = waitsFor(task, app.snapshot.tasks);
  const facts = factsOf(task, app.snapshot, now, { project: true }).filter((fact) => fact !== "En marcha" && fact !== "En la Bandeja" && !(typeof fact === "string" && (fact.startsWith("Después de") || fact.includes(" pasos, "))));
  return (
    <div className="page sheet" key={id}>
      <nav className="crumbs" aria-label="Dónde estás"><Link href={project ? `/tareas/proyecto/${project.id}` : "/tareas"}><ArrowLeft size={18} aria-hidden /> {project ? <><ProjectMark project={project} size={16} /> {project.name}</> : "Tareas"}</Link></nav>
      <h1><TextField aria-label="Título" required maxLength={200} value={task.title} onSave={(title) => app.rename(id, title)} /></h1>
      {open ? <div className="sheet-status">
        <label className="select"><span className="sr-only">Estado</span><select value={task.status} onChange={(event) => app.setStatus(id, event.target.value as "inbox" | "todo" | "doing")}><option value="inbox">Bandeja</option><option value="todo">Pendiente</option><option value="doing">En marcha</option></select></label>
        {facts.length > 0 && <p className="facts">{facts.map((fact, index) => <span key={index}>{fact}</span>)}</p>}</div>
        : <div className="sheet-status"><p><strong>{task.status === "done" ? "Terminada" : "Archivada"}</strong></p><button type="button" className="button" onClick={() => app.restore(id)}>{task.status === "done" ? "No está terminada" : "Recuperar"}</button>{task.status === "archived" && <DeleteForever id={id} name={task.title} onDone={() => router.push("/tareas?vista=terminadas")} />}</div>}
      {waiting.length > 0 && <p className="item-ask">Después de {waiting.map((other, index) => <span key={other.id}>{index > 0 && " y "}<Link href={`/tareas/${other.id}`}>«{other.title}»</Link></span>)}</p>}
      {open && !task.appointment && <div className="sheet-actions">
        <button type="button" className="button primary large" onClick={() => { app.begin(id); router.push(`/empezar/${id}`); }}>Empezar</button>
        <button type="button" className="button large" onClick={() => app.finish(id)}><Check size={18} aria-hidden /> Terminada</button></div>}
      {!task.appointment && <section><div className="section-head"><h2>Pasos</h2>{progress && <p>{progressText(progress)}</p>}</div>
        {progress && <div className="bar" aria-hidden="true"><span style={{ width: `${progress.percent}%` }} /></div>}
        {open && allStepsDone(task) && <p className="item-ask">Has hecho todos los pasos. ¿La damos por terminada? <button type="button" className="text-button" onClick={() => app.finish(id)}>Sí, terminada</button></p>}
        <StepsEditor taskId={id} summary={stepsOpen || !task.microactions.length ? undefined : "Ver los pasos"} />
        {open && <button type="button" className="button quiet" disabled={app.thinking} onClick={() => void app.split(id)}>{app.thinking ? "Dividiendo…" : "Dividir por mí"}</button>}</section>}
      <details className="fold details" open={task.appointment || undefined}><summary>Detalles</summary><Details task={task} now={now} /></details>
      {open && <button type="button" className="button quiet" onClick={() => app.archive(id)}>Ya no hace falta</button>}
    </div>
  );
}

function Details({ task, now }: { task: Task; now: Date }) {
  const app = useApp();
  const { snapshot, editTask } = app;
  const { id } = task;
  const today = dayOf(now);
  const [editing, setEditing] = useState<string | null>(null);
  const blocks = blocksOf(snapshot, id);
  const edit = (patch: Partial<Task>, what: string) => editTask(id, patch, what);
  const projects = Object.values(snapshot.projects).filter((project) => project.id === task.projectId || project.status === "active" || project.status === "paused");
  const candidates = Object.values(snapshot.tasks).filter((other) => isOpen(other) && other.id !== id && !task.dependsOn.some((link) => link.taskId === other.id) && !wouldLoop(snapshot.tasks, id, other.id)).sort((a, b) => Number(b.projectId === task.projectId) - Number(a.projectId === task.projectId) || a.title.localeCompare(b.title));
  return (
    <div className="sheet-details">
      <section><h3>Cuándo lo haré</h3>
        {blocks.length > 0 && <ul className="sessions">{blocks.map((block) => { const day = currentDay(task.repeat, block.day, today); return <li key={block.id}><div className="inline-actions"><span>{day < today ? `Era ${relativeDay(day, today)}` : relativeDay(day, today)}{block.start ? ` a las ${clock(block.start)}` : ""}, {duration(block.minutes)}</span><button type="button" className="text-button" aria-expanded={editing === block.id} onClick={() => setEditing(editing === block.id ? null : block.id)}>Cambiar</button>
          {!task.repeat && !task.appointment && block.minutes >= 20 && <button type="button" className="text-button" onClick={() => app.splitBlock(block.id, { day: addDays(day < today ? today : day, 1), start: block.start })}>Repartir en dos días</button>}
          {block.start && day >= today && <ToCalendar event={{ id: block.id, title: task.title, day, start: block.start, minutes: block.minutes, alarm: task.appointment ? preferencesOf(snapshot).appointmentLead : 0 }} />}
          <button type="button" className="text-button" onClick={() => app.unschedule(block.id)}>Quitar</button></div>{editing === block.id && <WhenEditor task={task} block={block} onDone={() => setEditing(null)} />}</li>; })}</ul>}
        {editing === "new" ? <WhenEditor task={task} onDone={() => setEditing(null)} /> : (!task.repeat || !blocks.length) && <button type="button" className="text-button" onClick={() => setEditing("new")}>{blocks.length ? "Añadir otro rato" : "Elegir un rato"}</button>}
        {blocks.length > 0 && <label className="check"><input type="checkbox" checked={task.appointment} onChange={(event) => app.setAppointment(id, event.target.checked)} /> Ocurre a una hora fija, como una cita</label>}
      </section>
      {isOpen(task) && <section><h3>Aviso</h3><TaskReminderEditor task={task} />{task.reminder && task.reminder.day >= today && <ToCalendar event={{ id: `${id}-aviso`, title: task.title, day: task.reminder.day, start: task.reminder.time, minutes: 15, alarm: 0 }} />}</section>}
      <section><h3>Repetición</h3><RepeatEditor task={task} /></section>
      {!task.appointment && <div className="field"><label htmlFor="limite">Fecha límite</label><div><DateField id="limite" value={task.deadline} onChange={(deadline) => edit({ deadline, deadlineConfirmed: !!deadline }, "Cambiaste la fecha límite")} />{task.deadline && task.deadlineConfirmed && <small>{deadlineText(task.deadline, today)}</small>}{task.deadline && !task.deadlineConfirmed && <small>La he supuesto yo. <button type="button" className="text-button" onClick={() => edit({ deadlineConfirmed: true }, "Confirmaste la fecha")}>Es correcta</button></small>}</div></div>}
      <div className="field"><label htmlFor="luego">Más adelante</label><div><DateField id="luego" min={addDays(today, 1)} value={isPostponed(task, now) ? dayOf(new Date(task.postponedUntil!)) : null} onChange={(day) => app.postponeUntil(id, day)} /><small>No te la propongo hasta ese día.</small></div></div>
      <div className="field"><label htmlFor="espera">Espera a</label><div>
        {task.dependsOn.map((link) => { const other = snapshot.tasks[link.taskId]; return other && <p key={link.taskId} className="inline-actions">{link.confirmed ? <Link href={`/tareas/${other.id}`}>{other.title}</Link> : <span>¿Necesitas antes «{other.title}»?</span>}{!link.confirmed && <button type="button" className="text-button" onClick={() => app.addDependency(id, other.id)}>Sí</button>}<button type="button" className="text-button" aria-label={`Dejar de esperar a «${other.title}»`} onClick={() => app.removeDependency(id, other.id)}>{link.confirmed ? "Quitar" : "No"}</button></p>; })}
        <span className="select"><select id="espera" value="" onChange={(event) => event.target.value && app.addDependency(id, event.target.value)}><option value="">{task.dependsOn.length ? "Añadir otra tarea" : "Ninguna"}</option>{candidates.map((other) => <option key={other.id} value={other.id}>{other.title}</option>)}</select></span></div></div>
      <div className="field"><label htmlFor="proyecto">Proyecto</label><span className="select"><select id="proyecto" value={task.projectId ?? ""} onChange={(event) => edit({ projectId: event.target.value || null }, "Cambiaste el proyecto")}><option value="">Sin proyecto</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></span></div>
      <div className="field"><label htmlFor="area">Área</label><span className="select"><select id="area" value={task.category} onChange={(event) => edit({ category: event.target.value as Category }, "Cambiaste el área")}>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></span></div>
      <div className="field"><label htmlFor="prioridad">Prioridad</label><div><span className="select"><select id="prioridad" value={task.priority ?? ""} onChange={(event) => edit({ priority: event.target.value ? (Number(event.target.value) as Level) : null, prioritySource: event.target.value ? "user" : null }, "Cambiaste la prioridad")}><option value="">Sin poner</option><option value="3">Alta</option><option value="2">Media</option><option value="1">Baja</option></select></span>{task.priority && task.prioritySource === "assistant" && <small><span className="tag">Sugerida</span> <button type="button" className="text-button" onClick={() => edit({ prioritySource: "user" }, "Aceptaste la prioridad")}>Me parece bien</button></small>}</div></div>
      <div className="field"><label htmlFor="etiquetas">Etiquetas</label><TextField id="etiquetas" placeholder="Separadas por comas" maxLength={200} value={task.tags.join(", ")} onSave={(text) => edit({ tags: [...new Set(text.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 10) }, "Cambiaste las etiquetas")} /></div>
      <div className="field"><label htmlFor="energia-tarea">Esfuerzo</label><span className="select"><select id="energia-tarea" value={task.energy} onChange={(event) => edit({ energy: event.target.value as Energy }, "Cambiaste el esfuerzo")}><option value="low">Poco</option><option value="medium">Medio</option><option value="high">Mucho</option></select></span></div>
      <div className="field"><label htmlFor="calculo">Tiempo estimado</label><div><NumberField id="calculo" value={task.estimateMin} onSave={(estimateMin) => estimateMin && edit({ estimateMin, estimateBy: "user" }, "Cambiaste el tiempo estimado")} /> <small>minutos</small></div></div>
      <div className="field"><label htmlFor="real">Tiempo usado</label><div><NumberField id="real" min={0} value={task.actualMin} onSave={(actualMin) => edit({ actualMin }, "Corregiste el tiempo usado")} /> <small>minutos{task.actualMin ? `. Calculabas ${duration(task.estimateMin)}.` : ", si lo sabes"}</small></div></div>
      <div className="field"><label htmlFor="notas">Notas</label><TextField id="notas" multiline maxLength={4000} value={task.notes} onSave={(notes) => edit({ notes }, "Cambiaste las notas")} /></div>
    </div>
  );
}
