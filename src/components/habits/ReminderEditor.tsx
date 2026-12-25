"use client";
import { useState } from "react";
import { clock, isTime } from "@/domain/dates";
import { isQuietTime } from "@/domain/notices";
import type { Reminder } from "@/domain/types";
import { usePreferences } from "../settings/parts";
import { DaysPicker } from "./RuleEditor";

const ALL = [0, 1, 2, 3, 4, 5, 6];
/** Off by default. It says what it can and cannot do before turning it on. */
export function ReminderEditor({ reminder, suggested = "20:00", onSave }: { reminder: Reminder | null; suggested?: string; onSave: (reminder: Reminder | null) => void }) {
  const [draft, setDraft] = useState<Reminder | null>(null), [asking, setAsking] = useState(false), preferences = usePreferences();
  if (!draft) return <div className="inline-actions"><span>{reminder ? `A las ${clock(reminder.time)}${reminder.days ? ", solo algunos días" : ", cuando toque"}` : "Sin aviso"}</span><button type="button" className="text-button" onClick={() => setDraft(reminder ?? { time: suggested, days: null })}>{reminder ? "Cambiar el aviso" : "Poner un aviso"}</button>{reminder && <button type="button" className="text-button" onClick={() => onSave(null)}>Quitarlo</button>}</div>;
  const save = (wait?: true) => { const { wait: _, ...plain } = draft; onSave({ ...plain, days: draft.days && draft.days.length && draft.days.length < 7 ? draft.days : null, ...(wait && { wait }) }); setDraft(null); setAsking(false); };
  return (
    <form className="repeat" onSubmit={(event) => { event.preventDefault(); if (!isTime(draft.time)) return; if (isQuietTime(preferences, draft.time)) setAsking(true); else save(); }}>
      <label>A las <input type="time" required value={draft.time} onChange={(event) => { setAsking(false); setDraft({ ...draft, time: event.target.value }); }} /></label>
      <DaysPicker label="Días del aviso" days={draft.days ?? ALL} onChange={(days) => setDraft({ ...draft, days })} />
      {asking ? <div className="when-actions" role="status"><p>Eso cae en tu horario tranquilo. ¿Te aviso igual?</p><button type="button" className="button" onClick={() => save()}>Sí, a esa hora</button>{draft.time < preferences.quietEnd && preferences.quietStart > preferences.quietEnd ? <button type="button" className="button" onClick={() => save(true)}>Cuando acabe, a las {clock(preferences.quietEnd)}</button> : <button type="button" className="button" onClick={() => setAsking(false)}>Elegir otra hora</button>}</div>
        : <><button type="submit" className="button">Guardar el aviso</button><button type="button" className="button quiet" onClick={() => setDraft(null)}>Cancelar</button></>}
      <p className="hint">Solo puedo avisarte mientras tengas Nexto abierto en alguna pestaña. Si está cerrado, no llega nada, ni después.</p>
    </form>
  );
}
