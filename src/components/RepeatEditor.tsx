"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { blocksOf, repeatText } from "@/domain/calendar";
import { dayOf, weekday } from "@/domain/dates";
import type { Repeat, Task } from "@/domain/types";
import { useApp } from "@/state/app-store";
import { DaysPicker } from "./habits/RuleEditor";

export function RepeatEditor({ task }: { task: Task }) {
  const { snapshot, setRepeat, skipOccurrence, taskToHabit } = useApp();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const from = blocksOf(snapshot, task.id)[0]?.day ?? dayOf(new Date());
  const [draft, setDraft] = useState<Repeat>(task.repeat ?? { kind: "weekdays", days: [weekday(from)], every: 2, monthDay: Number(from.slice(8)) });
  const each = (one: string, many: string) => <label>Cada <input type="number" className="number" min={1} max={26} value={draft.each ?? 1} onChange={(event) => { const next = Math.min(26, Math.max(1, Number(event.target.value) || 1)), { each: _, ...rest } = draft; setDraft(next > 1 ? { ...rest, each: next } : rest); }} /> {(draft.each ?? 1) === 1 ? one : many}</label>;
  if (!editing) return (
    <div className="inline-actions"><span>{task.repeat ? repeatText(task.repeat) : "No se repite"}</span>
      <button type="button" className="text-button" onClick={() => setEditing(true)}>{task.repeat ? "Cambiar" : "Repetir"}</button>
      {task.repeat && <><button type="button" className="text-button" onClick={() => skipOccurrence(task.id)}>Saltar solo esta</button><button type="button" className="text-button" onClick={() => setRepeat(task.id, null)}>No repetirla más</button>{!task.appointment && <button type="button" className="text-button" onClick={() => { const id = taskToHabit(task.id); if (id) router.push(`/habitos/${id}`); }}>Convertirla en hábito</button>}</>}</div>
  );
  return (
    <form className="repeat" onSubmit={(event) => { event.preventDefault(); const { each: many, ...rest } = draft; setRepeat(task.id, many && many > 1 && draft.kind !== "every" ? { ...rest, each: many } : rest); setEditing(false); }}>
      <label className="select"><span className="sr-only">Cómo se repite</span><select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as Repeat["kind"], each: undefined })}><option value="weekdays">Ciertos días de la semana</option><option value="every">Cada varios días</option><option value="monthly">Cada mes o cada varios meses</option></select></label>
      {draft.kind === "weekdays" && <><DaysPicker days={draft.days} onChange={(days) => setDraft({ ...draft, days })} />{each("semana", "semanas")}</>}
      {draft.kind === "every" && <label>Cada <input type="number" className="number" min={1} max={365} value={draft.every} onChange={(event) => setDraft({ ...draft, every: Math.min(365, Math.max(1, Number(event.target.value) || 1)) })} /> días desde que la termines</label>}
      {draft.kind === "monthly" && <label>El día <input type="number" className="number" min={1} max={31} value={draft.monthDay} onChange={(event) => setDraft({ ...draft, monthDay: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })} /> del mes{draft.monthDay > 28 ? ", o el último si no llega" : ""}</label>}
      {draft.kind === "monthly" && each("mes", "meses")}
      <button type="submit" className="button">Guardar</button><button type="button" className="button quiet" onClick={() => setEditing(false)}>Cancelar</button>
    </form>
  );
}
