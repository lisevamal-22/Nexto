"use client";
import { ArrowDown, ArrowUp, Check, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { ownSteps } from "@/domain/steps";
import type { Energy, Microaction } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { NumberField, TextField } from "./fields";

const LEVEL = { min: "Mínimo", mid: "Intermedio", full: "Completo" };

/** Steps of a task: rename, reorder, remove, add, shorten. With a summary, it starts folded. */
export function StepsEditor({ taskId, summary }: { taskId: string; summary?: string }) {
  const { snapshot, toggleStep, editSteps, shortenStep, split, thinking } = useApp();
  const [fresh, setFresh] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const task = snapshot.tasks[taskId];
  if (!task) return <p className="muted">Esta tarea ya no existe.</p>;
  const steps = task.microactions;
  const save = (next: Microaction[], what: string) => editSteps(taskId, next, what);
  const pending = steps.filter((step) => !step.doneAt);
  const move = (step: Microaction, by: number) => {
    const other = pending[pending.indexOf(step) + by]!;
    save(steps.map((item) => (item === step ? other : item === other ? step : item)), "Ordenaste los pasos");
  };
  const body = (
    <div className="steps">
      <ol>{steps.map((step) => {
        const at = pending.indexOf(step);
        return (
          <li key={step.id} data-done={!!step.doneAt || undefined} data-piece={!!step.pieceOf || undefined}>
            <button type="button" className="tick-button" aria-label={step.doneAt ? `«${step.title}» no está hecho` : `Marcar «${step.title}» como hecho`} onClick={() => toggleStep(taskId, step.id)}><span className="tick tick-round" data-done={!!step.doneAt || undefined} data-half={(!step.doneAt && step.half) || undefined} aria-hidden="true">{step.doneAt && <Check size={14} />}</span></button>
            {step.level && <span className="tag">{LEVEL[step.level]}</span>}
            {step.doneAt ? <span className="step-done"><span className="sr-only">Hecho: </span>{step.title}</span> : <>
              <textarea rows={1} key={step.title} aria-label={`Paso ${at + 1}`} defaultValue={step.title} maxLength={200} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } }}
                onBlur={(event) => { const title = event.target.value.replace(/\s+/g, " ").trim(); if (title && title !== step.title) save(steps.map((item) => (item === step ? { ...step, title, auto: false } : item)), "Cambiaste un paso"); else event.target.value = step.title; }} />
              <span className="step-min">{step.half ? "A medias, " : ""}{step.minutes} min</span>
              <span className="step-tools">
                <button type="button" className="text-button" disabled={step.minutes < 2} onClick={() => shortenStep(taskId, step.id)}>Más pequeño</button>
                <button type="button" className="button quiet icon-only" aria-label={`Subir «${step.title}»`} disabled={at === 0} onClick={() => move(step, -1)}><ArrowUp size={18} aria-hidden /></button>
                <button type="button" className="button quiet icon-only" aria-label={`Bajar «${step.title}»`} disabled={at === pending.length - 1} onClick={() => move(step, 1)}><ArrowDown size={18} aria-hidden /></button>
                <button type="button" className="button quiet icon-only" aria-label={`Opciones de «${step.title}»`} aria-expanded={open === step.id} onClick={() => setOpen(open === step.id ? null : step.id)}><SlidersHorizontal size={18} aria-hidden /></button>
                <button type="button" className="button quiet icon-only" aria-label={`Quitar «${step.title}»`} onClick={() => save(steps.filter((item) => item !== step), "Quitaste un paso")}><Trash2 size={18} aria-hidden /></button>
              </span>
              {open === step.id && <StepOptions taskId={taskId} step={step} save={(patch, what) => save(steps.map((item) => (item === step ? { ...item, ...patch, auto: false } : item)), what)} />}</>}
          </li>);
      })}</ol>
      <form onSubmit={(event) => { event.preventDefault(); if (!fresh.trim()) return; save([...ownSteps(steps), { id: crypto.randomUUID(), title: fresh.trim(), minutes: 10, doneAt: null }], "Añadiste un paso"); setFresh(""); }}>
        <input aria-label="Paso nuevo" placeholder="Añadir un paso" value={fresh} maxLength={200} onChange={(event) => setFresh(event.target.value)} /><button type="submit" className="button">Añadir</button>
        {summary && <button type="button" className="button quiet" disabled={thinking} onClick={() => void split(taskId)}>{thinking ? "Dividiendo…" : "Dividir por mí"}</button>}
      </form>
    </div>
  );
  return summary ? <details className="fold"><summary>{summary}</summary>{body}</details> : body;
}

function StepOptions({ taskId, step, save }: { taskId: string; step: Microaction; save: (patch: Partial<Microaction>, what: string) => void }) {
  const { toggleHalf, stepToTask } = useApp();
  return (
    <div className="step-options">
      <label className="check"><input type="checkbox" checked={!!step.half} onChange={() => toggleHalf(taskId, step.id)} /> A medias</label>
      <label>Minutos <NumberField value={step.minutes} max={480} onSave={(minutes) => minutes && save({ minutes }, "Cambiaste el tiempo de un paso")} /></label>
      <label>Esfuerzo <span className="select"><select value={step.effort ?? ""} onChange={(event) => save({ effort: (event.target.value || null) as Energy | null }, "Cambiaste el esfuerzo de un paso")}><option value="">Sin indicar</option><option value="low">Poco</option><option value="medium">Medio</option><option value="high">Mucho</option></select></span></label>
      <button type="button" className="text-button" onClick={() => stepToTask(taskId, step.id)}>Convertir en tarea aparte</button>
      <label className="wide">Nota <TextField value={step.note ?? ""} maxLength={500} onSave={(note) => save({ note }, "Anotaste algo en un paso")} /></label>
    </div>
  );
}
