"use client";
import { Soon } from "@/components/Soon";
import { dayOf, relativeDay } from "@/domain/dates";
import type { Task } from "@/domain/types";
import { useApp } from "@/state/app-store";

export default function Tasks() {
  const { snapshot, restore } = useApp();
  const today = dayOf(new Date());
  const list = (status: Task["status"]) => Object.values(snapshot.tasks).filter((task) => task.status === status).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const open = list("open"), archived = list("archived");
  return (
    <Soon title="Tareas">
      <p>Aquí podrás organizar tareas y proyectos, y repartir cada una en versiones mínima, intermedia y completa. De momento, esto es lo que tienes guardado.</p>
      <section><h2>Guardadas</h2>{open.length ? <ul className="rows">{open.map((task) => { const steps = task.microactions.filter((micro) => micro.doneAt).length; return <li key={task.id}><span>{task.title}{task.example && <small className="tag">Ejemplo</small>}</span><small>{[task.category, task.deadline && task.deadline >= today && relativeDay(task.deadline, today), task.time, steps > 0 && `${steps} ${steps === 1 ? "paso hecho" : "pasos hechos"}`].filter(Boolean).join(", ")}</small></li>; })}</ul> : <p className="muted">Nada pendiente.</p>}</section>
      {archived.length > 0 && <section><h2>Descartadas</h2><ul className="rows">{archived.map((task) => <li key={task.id}><span>{task.title}</span><button type="button" className="button" onClick={() => restore(task.id)}>Recuperar</button></li>)}</ul></section>}
    </Soon>
  );
}
