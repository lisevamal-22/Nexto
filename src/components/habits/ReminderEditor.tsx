"use client";
import { useState } from "react";
import { isTime } from "@/domain/dates";
import type { Reminder } from "@/domain/types";
import { DaysPicker } from "./RuleEditor";

const ALL = [0, 1, 2, 3, 4, 5, 6];
/** Off by default. It says what it can and cannot do before turning it on. */
export function ReminderEditor({ reminder, suggested = "20:00", onSave }: { reminder: Reminder | null; suggested?: string; onSave: (reminder: Reminder | null) => void }) {
  const [draft, setDraft] = useState<Reminder | null>(null);
  if (!draft) return <div className="inline-actions"><span>{reminder ? `A las ${reminder.time}${reminder.days ? ", solo algunos días" : ", cuando toque"}` : "Sin aviso"}</span><button type="button" className="text-button" onClick={() => setDraft(reminder ?? { time: suggested, days: null })}>{reminder ? "Cambiar el aviso" : "Poner un aviso"}</button>{reminder && <button type="button" className="text-button" onClick={() => onSave(null)}>Quitarlo</button>}</div>;
  return (
    <form className="repeat" onSubmit={(event) => { event.preventDefault(); if (!isTime(draft.time)) return; onSave({ ...draft, days: draft.days && draft.days.length && draft.days.length < 7 ? draft.days : null }); setDraft(null); }}>
      <label>A las <input type="time" required value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} /></label>
      <DaysPicker label="Días del aviso" days={draft.days ?? ALL} onChange={(days) => setDraft({ ...draft, days })} />
      <button type="submit" className="button">Guardar el aviso</button><button type="button" className="button quiet" onClick={() => setDraft(null)}>Cancelar</button>
      <p className="hint">Solo puedo avisarte mientras tengas Nexto abierto en alguna pestaña. Si está cerrado, no llega nada, ni después.</p>
    </form>
  );
}
