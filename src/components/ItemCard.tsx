"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { dayOf, relativeDay } from "@/domain/dates";
import { currentStep } from "@/domain/steps";
import { CATEGORIES, type Category, type ItemType, type Task } from "@/domain/types";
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
        : <p className="item-note">Proyecto creado.</p>)}
    </li>
  );
}

function TaskDetails({ task }: { task: Task }) {
  const { editTask, removeItem, snapshot } = useApp();
  const twin = duplicateOf(snapshot, task);
  const step = currentStep(task);
  const dependency = task.dependsOn && !task.dependsOn.confirmed ? snapshot.tasks[task.dependsOn.taskId] : null;
  return (
    <>
      <div className="item-fields">
        <label>Área <span className="select"><select value={task.category} onChange={(event) => editTask(task.id, { category: event.target.value as Category }, "Cambiaste el área")}>{CATEGORIES.map((name) => <option key={name}>{name}</option>)}</select></span></label>
        <label>Fecha <input type="date" value={task.deadline ?? ""} onChange={(event) => editTask(task.id, { deadline: event.target.value || null, deadlineConfirmed: !!event.target.value, ...(event.target.value ? {} : { time: null }) }, "Cambiaste la fecha")} /></label>
        <span>{task.time ? `A las ${task.time}` : `Unos ${task.estimateMin} min`}</span>
      </div>
      <StepsEditor taskId={task.id} summary={step.microId ? `Primer paso: ${step.title}, ${step.minutes} min` : "Sin pasos todavía"} />
      {task.deadline && !task.deadlineConfirmed && <p className="item-ask">He entendido que es para {relativeDay(task.deadline, dayOf(new Date()))}. ¿Es así? <button type="button" className="text-button" onClick={() => editTask(task.id, { deadlineConfirmed: true }, "Confirmaste la fecha")}>Sí</button> <button type="button" className="text-button" onClick={() => editTask(task.id, { deadline: null }, "Quitaste la fecha")}>No tiene fecha</button></p>}
      {dependency && <p className="item-ask">¿Necesitas antes «{dependency.title}»? <button type="button" className="text-button" onClick={() => editTask(task.id, { dependsOn: { ...task.dependsOn!, confirmed: true } }, "Confirmaste una dependencia")}>Sí</button> <button type="button" className="text-button" onClick={() => editTask(task.id, { dependsOn: null }, "Descartaste una dependencia")}>No</button></p>}
      {twin && <p className="item-ask">Se parece a «{twin.title}», que ya tenías. <button type="button" className="text-button" onClick={() => removeItem(task.id)}>Quitar esta</button></p>}
    </>
  );
}
