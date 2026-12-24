"use client";
import { useState } from "react";
import { blocksOf, repeatText } from "@/domain/calendar";
import { dayOf, weekday } from "@/domain/dates";
import type { Repeat, Task } from "@/domain/types";
import { useApp } from "@/state/app-store";

const DAYS: [number, string, string][] = [[1, "L", "Lunes"], [2, "M", "Martes"], [3, "X", "Miércoles"], [4, "J", "Jueves"], [5, "V", "Viernes"], [6, "S", "Sábado"], [0, "D", "Domingo"]];

export function RepeatEditor({ task }: { task: Task }) {
  const { snapshot, setRepeat, skipOccurrence } = useApp();
  const [editing, setEditing] = useState(false);
  const from = blocksOf(snapshot, task.id)[0]?.day ?? dayOf(new Date());
  const [draft, setDraft] = useState<Repeat>(task.repeat ?? { kind: "weekdays", days: [weekday(from)], every: 2, monthDay: Number(from.slice(8)) });
  if (!editing) return (
    <div className="inline-actions"><span>{task.repeat ? repeatText(task.repeat) : "No se repite"}</span>
      <button type="button" className="text-button" onClick={() => setEditing(true)}>{task.repeat ? "Cambiar" : "Repetir"}</button>
      {task.repeat && <><button type="button" className="text-button" onClick={() => skipOccurrence(task.id)}>Saltar solo esta</button><button type="button" className="text-button" onClick={() => setRepeat(task.id, null)}>No repetirla más</button></>}</div>
  );
  return (
    <form className="repeat" onSubmit={(event) => { event.preventDefault(); setRepeat(task.id, draft); setEditing(false); }}>
      <label className="select"><span className="sr-only">Cómo se repite</span><select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as Repeat["kind"] })}><option value="weekdays">Ciertos días de la semana</option><option value="every">Cada varios días</option><option value="monthly">Una vez al mes</option></select></label>
      {draft.kind === "weekdays" && <fieldset className="week-picker"><legend className="sr-only">Días</legend>{DAYS.map(([day, letter, name]) => <label key={day}><input type="checkbox" checked={draft.days.includes(day)} onChange={(event) => setDraft({ ...draft, days: event.target.checked ? [...draft.days, day] : draft.days.filter((item) => item !== day) })} /><span aria-hidden="true">{letter}</span><span className="sr-only">{name}</span></label>)}</fieldset>}
      {draft.kind === "every" && <label>Cada <input type="number" className="number" min={1} max={365} value={draft.every} onChange={(event) => setDraft({ ...draft, every: Math.min(365, Math.max(1, Number(event.target.value) || 1)) })} /> días desde que la termines</label>}
      {draft.kind === "monthly" && <label>El día <input type="number" className="number" min={1} max={31} value={draft.monthDay} onChange={(event) => setDraft({ ...draft, monthDay: Math.min(31, Math.max(1, Number(event.target.value) || 1)) })} /> de cada mes{draft.monthDay > 28 ? ", o el último si no llega" : ""}</label>}
      <button type="submit" className="button">Guardar</button><button type="button" className="button quiet" onClick={() => setEditing(false)}>Cancelar</button>
    </form>
  );
}
