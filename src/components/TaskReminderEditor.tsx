"use client";
import { useState } from "react";
import { addDays, clock, dayOf, instantOf, isDay, isTime, relativeDay, timeOf } from "@/domain/dates";
import { isQuietTime } from "@/domain/notices";
import type { Task, TaskReminder } from "@/domain/types";
import { preferencesOf, useApp } from "@/state/app-store";

/** One notice for one task, at a day and time the user chooses. */
export function TaskReminderEditor({ task }: { task: Task }) {
  const { setReminder, snapshot } = useApp(), preferences = preferencesOf(snapshot), now = new Date(), today = dayOf(now);
  const [draft, setDraft] = useState<TaskReminder | null>(null), [asking, setAsking] = useState(false);
  const { reminder } = task;
  if (!draft) return <div className="inline-actions"><span>{reminder ? `${relativeDay(reminder.day, today)} a las ${clock(reminder.time)}`.replace(/^./, (letter) => letter.toUpperCase()) : "Sin aviso"}</span><button type="button" className="text-button" onClick={() => setDraft(reminder && reminder.day >= today ? reminder : { day: addDays(today, 1), time: "09:00" })}>{reminder ? "Cambiar el aviso" : "Poner un aviso"}</button>{reminder && <button type="button" className="text-button" onClick={() => setReminder(task.id, null)}>Quitarlo</button>}</div>;
  const ready = isDay(draft.day) && isTime(draft.time), past = ready && instantOf(draft.day, draft.time) <= now.toISOString();
  const save = (at: TaskReminder) => { setReminder(task.id, at); setDraft(null); setAsking(false); };
  const { wait: _, ...plain } = draft;
  return (
    <form className="when" onSubmit={(event) => { event.preventDefault(); if (!ready || past) return; if (isQuietTime(preferences, draft.time)) setAsking(true); else save(plain); }}>
      <label>Día <input type="date" required min={today} value={draft.day} onChange={(event) => { setAsking(false); setDraft({ ...draft, day: event.target.value }); }} /></label>
      <label>Hora <input type="time" required value={draft.time} onChange={(event) => { setAsking(false); setDraft({ ...draft, time: event.target.value }); }} /></label>
      {past && <p className="hint" role="status">Ese momento ya ha pasado. Ahora son las {clock(timeOf(now))}.</p>}
      {asking ? <div className="when-actions" role="status"><p>Eso cae en tu horario tranquilo. ¿Te aviso igual?</p><button type="button" className="button" onClick={() => save(plain)}>Sí, a esa hora</button><button type="button" className="button" onClick={() => save({ ...plain, wait: true })}>Cuando acabe, a las {clock(preferences.quietEnd)}</button></div>
        : <div className="when-actions"><button type="submit" className="button">Guardar el aviso</button><button type="button" className="button quiet" onClick={() => setDraft(null)}>Cancelar</button></div>}
      <p className="hint">Solo puedo avisarte mientras tengas Nexto abierto en alguna pestaña.</p>
    </form>
  );
}
