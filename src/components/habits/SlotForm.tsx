"use client";
import { useState } from "react";

export interface Slot { day: string; start: string | null; minutes: number }
/** Day, optional time and length of a slot for a habit. */
export function SlotForm({ slot, today, label, onSave, onCancel }: { slot: Slot; today: string; label: string; onSave: (slot: Slot) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState({ day: slot.day, start: slot.start ?? "", minutes: String(slot.minutes) });
  return (
    <form className="when" onSubmit={(event) => { event.preventDefault(); onSave({ day: draft.day, start: draft.start || null, minutes: Number(draft.minutes) }); }}>
      <label>Día <input type="date" required min={today} value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value })} /></label>
      <label>Hora, si quieres <input type="time" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
      <label>Minutos <input type="number" className="number" required min={5} max={720} value={draft.minutes} onChange={(event) => setDraft({ ...draft, minutes: event.target.value })} /></label>
      <div className="when-actions"><button type="submit" className="button primary">{label}</button><button type="button" className="button quiet" onClick={onCancel}>Cancelar</button></div>
    </form>
  );
}
