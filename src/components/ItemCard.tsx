"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { upcomingBlock } from "@/domain/calendar";
import { clock, dayOf, relativeDay } from "@/domain/dates";
import { currentStep } from "@/domain/steps";
import { CATEGORIES, type Category, type ItemType, type Task } from "@/domain/types";
import { DateField } from "./fields";
import { StepsEditor } from "./StepsEditor";
import { duplicateOf, useApp, type Item } from "@/state/app-store";

export const TYPE_LABEL: Record<ItemType, string> = { task: "Tarea", project: "Proyecto", intention: "Intención", concern: "Preocupación", info: "Información" };

export function ItemCard({ item }: { item: Item }) {
  const { rename, reclassify, removeItem, acceptProject } = useApp();
  const { id } = item.record;
  const title = item.type === "task" ? item.record.title : item.type === "project" ? item.record.name : item.record.text;
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => { if (draft !== null) rename(id, draft); setDraft(null); };
  return (
    <li className={`item item-${item.type}`}>
      <div className="item-head">
        <input aria-label="Texto" value={draft ?? title} maxLength={200} onChange={(event) => setDraft(event.target.value)} onBlur={save} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") setDraft(null); }} />
        <label className="select"><span className="sr-only">Tipo de «{title}»</span><select value={item.type} onChange={(event) => reclassify(id, event.target.value as ItemType)}>{Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <button type="button" className="button quiet icon-only" aria-label={`Quitar «${title}»`} onClick={() => removeItem(id)}><Trash2 size={18} aria-hidden /></button>
      </div>
      {item.type === "task" && <TaskDetails task={item.record} />}
      {item.type === "intention" && item.record.firstStep && <p className="item-note">Si te apetece: {item.record.firstStep.charAt(0).toLowerCase() + item.record.firstStep.slice(1)}. <button type="button" className="text-button" onClick={() => reclassify(id, "task")}>Convertir en tarea</button></p>}
      {item.type === "concern" && <p className="item-note">Anotado. No tienes que hacer nada con esto ahora.</p>}
      {item.type === "project" && (item.record.status === "proposed"
        ? <div className="item-note"><p>Podría empezar así:</p><ul>{item.record.firstSteps.map((step) => <li key={step}>{step}</li>)}</ul><button type="button" className="button" onClick={() => acceptProject(id)}>Crear proyecto con estas tareas</button></div>
        : <p className="item-note"><Link href={`/tareas/proyecto/${id}`}>Abrir el proyecto</Link></p>)}
    </li>
  );
}

function TaskDetails({ task }: { task: Task }) {
  const { editTask, removeItem, snapshot } = useApp();
  const twin = duplicateOf(snapshot, task);
  const step = currentStep(task);
  const doubt = task.dependsOn.find((link) => !link.confirmed);
  const dependency = doubt ? snapshot.tasks[doubt.taskId] : null;
  const today = dayOf(new Date());
  const block = upcomingBlock(snapshot, task, today);
  const others = task.dependsOn.filter((link) => link !== doubt);
  return (
    <>
      <div className="item-fields">
        <label>Área <span className="select"><select value={task.category} onChange={(event) => editTask(task.id, { category: event.target.value as Category }, "Cambiaste el área")}>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></span></label>
        {!task.appointment && <label>Fecha límite <DateField value={task.deadline} onChange={(deadline) => editTask(task.id, { deadline, deadlineConfirmed: !!deadline }, "Cambiaste la fecha límite")} /></label>}
        <span>{block ? `${task.appointment ? "Cita" : "En el calendario"}: ${relativeDay(block.day, today)}${block.start ? ` a las ${clock(block.start)}` : ""}` : `Unos ${task.estimateMin} min`}</span>
        <Link href={`/tareas/${task.id}`}>Abrir</Link>
      </div>
      {!task.appointment && <StepsEditor taskId={task.id} summary={step.microId ? `Primer paso: ${step.title}, ${step.minutes} min` : "Sin pasos todavía"} />}
      {task.deadline && !task.deadlineConfirmed && <p className="item-ask">He entendido que es para {relativeDay(task.deadline, dayOf(new Date()))}. ¿Es así? <button type="button" className="text-button" onClick={() => editTask(task.id, { deadlineConfirmed: true }, "Confirmaste la fecha")}>Sí</button> <button type="button" className="text-button" onClick={() => editTask(task.id, { deadline: null }, "Quitaste la fecha")}>No tiene fecha</button></p>}
      {dependency && <p className="item-ask">¿Necesitas antes «{dependency.title}»? <button type="button" className="text-button" onClick={() => editTask(task.id, { dependsOn: [...others, { ...doubt!, confirmed: true }] }, "Confirmaste una dependencia")}>Sí</button> <button type="button" className="text-button" onClick={() => editTask(task.id, { dependsOn: others }, "Descartaste una dependencia")}>No</button></p>}
      {twin && <p className="item-ask">Se parece a «{twin.title}», que ya tenías. <button type="button" className="text-button" onClick={() => removeItem(task.id)}>Quitar esta</button></p>}
    </>
  );
}
