"use client";
import { useState } from "react";
import { currentDay, proposeTimes } from "@/domain/calendar";
import { clock, dayOf, duration, relativeDay } from "@/domain/dates";
import { capitalize } from "@/domain/text";
import type { ScheduledBlock, Task } from "@/domain/types";
import { useApp } from "@/state/app-store";

const LENGTHS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240];

/** Day, optional time and length of one session. In a series it asks what else it should change. */
export function WhenEditor({ task, block = null, day = null, onDone }: { task: Task; block?: ScheduledBlock | null; day?: string | null; onDone?: () => void }) {
  const schedule = useApp((state) => state.schedule);
  const today = dayOf(new Date());
  const [when, setWhen] = useState({ day: block ? currentDay(task.repeat, block.day, today) : day ?? today, start: block?.start ?? "", minutes: block?.minutes ?? Math.min(120, Math.max(10, task.estimateMin)) });
  const save = (scope: "one" | "all") => { schedule(task.id, { ...when, start: when.start || null }, block?.id ?? null, scope); onDone?.(); };
  const series = !!task.repeat && !!block;
  const [offers] = useState(() => (block || task.appointment ? [] : proposeTimes(useApp.getState().snapshot, { minutes: when.minutes, work: task.category === "Trabajo", now: new Date() })));
  const lengths = LENGTHS.includes(when.minutes) ? LENGTHS : [...LENGTHS, when.minutes].sort((a, b) => a - b);
  return (
    <form className="when" onSubmit={(event) => { event.preventDefault(); if (!series) save("one"); }}>
      {offers.length > 0 && <div className="offers"><p>{offers[0]!.start ? "Huecos libres:" : "Podría ser:"}</p>{offers.map((offer) => <button key={offer.day + offer.start} type="button" className="button" aria-pressed={when.day === offer.day && when.start === (offer.start ?? "")} onClick={() => setWhen({ ...when, day: offer.day, start: offer.start ?? "" })}>{capitalize(relativeDay(offer.day, today))}{offer.start && `, ${clock(offer.start)}`}</button>)}</div>}
      <label>Día <input type="date" required value={when.day} onChange={(event) => setWhen({ ...when, day: event.target.value })} /></label>
      <label>{task.appointment ? "Hora" : "Hora, si quieres"} <input type="time" required={task.appointment} value={when.start} onChange={(event) => setWhen({ ...when, start: event.target.value })} /></label>
      <label>Duración <span className="select"><select value={when.minutes} onChange={(event) => setWhen({ ...when, minutes: Number(event.target.value) })}>{lengths.map((minutes) => <option key={minutes} value={minutes}>{duration(minutes)}</option>)}</select></span></label>
      {series ? <div className="when-actions"><p>Se repite. ¿Qué cambio?</p><button type="button" className="button primary" onClick={() => save("one")}>Solo esta vez</button><button type="button" className="button" onClick={() => save("all")}>Esta y las siguientes</button></div>
        : <div className="when-actions"><button type="submit" className="button primary">{block ? "Guardar cambios" : "Ponerla en el calendario"}</button></div>}
    </form>
  );
}
